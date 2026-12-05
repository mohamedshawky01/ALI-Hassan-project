async (page) => {
  const assert = (cond, msg) => {
    if (!cond) {
      throw new Error(`Cash Sale E2E assertion failed: ${msg}`);
    }
  };

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('favicon.ico') && !text.includes('WebSocket')) {
        consoleErrors.push(text);
      }
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.__ERP_MOCK__?.resetData();
  });

  // 1. Flow C Happy Path + Arabic Keyboard Guard + Discount Approval Flow (as SALES)
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("سارة محمود")').click();
  await page.locator('aside a[href="/cash-sale"]').click();
  await page.locator('h1:has-text("البيع النقدي بالمعرض")').waitFor({ state: 'visible' });

  // Arabic keyboard layout guard triggers immediately without submitting
  const scannerInput = page.locator('#cash-sale-scanner-input');
  await scannerInput.fill('شسي');
  await page
    .locator('text=غيّر لغة الكيبورد إلى English لقراءة السيريال بشكل صحيح.')
    .waitFor({ state: 'visible' });

  // Scan DF-150-2026-0412 + Enter
  const summaryAside = page.locator('aside[aria-label="ملخص الدفع وإصدار المستند"]');
  await scannerInput.fill('DF-150-2026-0412');
  await scannerInput.press('Enter');
  await page.locator('#line-disc-DF-150-2026-0412').waitFor({ state: 'visible' });
  await summaryAside.locator('text=36,480').first().waitFor({ state: 'visible' });

  // Apply 10% discount (> 5% SALES limit) -> NEEDS_APPROVAL
  await page.locator('#line-disc-DF-150-2026-0412').fill('10');
  await page.locator('#cash-sale-approval-token').waitFor({ state: 'visible' });
  await page.locator('#cash-sale-approval-token').fill('MGR-123');

  // One-tap finalize (no ConfirmActionDialog)
  await page.locator('button:has-text("إتمام البيع وإصدار المستند")').click();
  await page
    .locator('#print-document-modal-title:has-text("معاينة وطباعة المستند الضريبي")')
    .waitFor({ state: 'visible' });

  // Verify watermark + QR SVG + 80MM / A4 tabs
  const printDialog = page.locator('[role="dialog"][aria-labelledby="print-document-modal-title"]');
  await printDialog.locator('[data-testid="print-watermark-banner"]').waitFor({ state: 'visible' });
  const svgCount = await printDialog.locator('[data-print-format="80MM"] svg').count();
  assert(svgCount >= 1, 'Expected SVG QR code on 80mm receipt');

  await printDialog.locator('button[role="tab"]:has-text("فاتورة ضريبية A4")').click();
  await printDialog.locator('[data-print-format="A4"]').waitFor({ state: 'visible' });
  await printDialog.locator('button[aria-label="إغلاق نافذة الطباعة"]').click();

  // 2. High-Value (>= 150,000 EGP) requires buyer data + Timeout-After-Success recovery
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("أحمد المنشاوي")').click();
  await page.evaluate(() => {
    window.__ERP_MOCK__?.resetData();
  });
  await page.locator('aside a[href="/cash-sale"]').click();
  await page.locator('h1:has-text("البيع النقدي بالمعرض")').waitFor({ state: 'visible' });

  // Add 3 units totaling >= 150,000 EGP (163,020 EGP incl VAT)
  for (const serial of ['DF-200-2026-0118', 'DF-200-2026-0119', 'DF-250-2026-0041']) {
    await page.locator('#cash-sale-scanner-input').fill(serial);
    await page.locator('#cash-sale-scanner-input').press('Tab');
    await page.locator(`#line-disc-${serial}`).waitFor({ state: 'visible' });
  }

  await page.locator('text=بيانات المشتري إلزامية لهذه الفاتورة *').waitFor({ state: 'visible' });
  const finalizeBtn = page.locator('button:has-text("إتمام البيع وإصدار المستند")');
  assert(await finalizeBtn.isDisabled(), 'Finalize must stay disabled until required buyer ID entered');

  await page.locator('#cash-sale-buyer-name').fill('شركة الرواد للتجهيزات الغذائية');
  await page.locator('#cash-sale-buyer-tax-id').fill('529-118-044');
  assert(!(await finalizeBtn.isDisabled()), 'Finalize must enable once required buyer info is filled');

  // Timeout after success -> OperationRecoveryBanner -> recover without duplicate
  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ simulateTimeoutAfterSuccess: true });
  });
  await finalizeBtn.click();
  await page.locator('text=نتيجة العملية غير مؤكدة').waitFor({ state: 'visible' });

  await page.locator('button:has-text("تحقق من حالة العملية")').click();
  await page
    .locator('#print-document-modal-title:has-text("معاينة وطباعة المستند الضريبي")')
    .waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('text=فاتورة إلكترونية (E-Invoice)').first().waitFor({ state: 'visible' });
  await page.locator('button[aria-label="إغلاق نافذة الطباعة"]').click();

  // 3. NOT_PRINTABLE document disables print button cleanly
  await page.locator('button:has-text("عرض سبب المنع")').first().click();
  await page.locator('text=الطباعة غير مسموحة لهذا المستند').waitFor({ state: 'visible' });
  const printBtn = page.locator('button:has-text("طباعة المستند")');
  assert(await printBtn.isDisabled(), 'Print button must be disabled for NOT_PRINTABLE receipt');
  await page.locator('button[aria-label="إغلاق نافذة الطباعة"]').click();

  // 4. 401 Mid-Cart preserves draft + Serial Conflict Dialog + Tab terminator
  await page.evaluate(() => {
    window.__ERP_MOCK__?.resetData();
  });
  await page.locator('button:has-text("تحديث المتاح")').click();
  await page.locator('#cash-sale-scanner-input').fill('DF-150-2026-0412');
  await page.locator('#cash-sale-scanner-input').press('Tab');
  await page.locator('#line-disc-DF-150-2026-0412').waitFor({ state: 'visible' });
  await summaryAside.locator('text=36,480').first().waitFor({ state: 'visible' });

  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ simulateUnauthorizedOnce: true });
  });
  await page.locator('button:has-text("إتمام البيع وإصدار المستند")').click();
  await page.locator('#reauth-dialog-title:has-text("انتهت الجلسة — إعادة التحقق")').waitFor({
    state: 'visible',
  });
  // Verify cart draft still intact during 401
  assert((await page.locator('#line-disc-DF-150-2026-0412').count()) === 1, 'Cart draft lost during 401');
  await page.locator('#reauth-password').fill('123');
  await page.locator('button:has-text("متابعة العمل")').click();
  await page.locator('#reauth-dialog-title').waitFor({ state: 'hidden' });
  assert((await page.locator('#line-disc-DF-150-2026-0412').count()) === 1, 'Cart draft lost after 401');

  // Serial conflict simulation
  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ simulateSerialConflict: true });
  });
  await page.locator('button:has-text("إتمام البيع وإصدار المستند")').click();
  await page.locator('#serial-conflict-title:has-text("تعارض في توفر السيريال بالمعرض")').waitFor({
    state: 'visible',
  });
  await page.locator('button:has-text("تحديث المتاح بالمعرض")').click();
  await page.locator('#serial-conflict-title').waitFor({ state: 'hidden' });
  // 5. WORKSHOP direct navigation to /cash-sale is cleanly denied (client-side SPA route preserves active WORKSHOP session)
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("محمود حسن")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });
  await page.evaluate(() => {
    window.history.pushState({}, '', '/cash-sale');
    window.dispatchEvent(new window.PopStateEvent('popstate'));
  });
  await page.locator('h1:has-text("ليس لديك صلاحية البيع النقدي")').waitFor({ state: 'visible' });

  // 6. Mobile 390x844 layout & keyboard-open bottom bar hide check
  await page.locator('a:has-text("العودة للوحة المتابعة")').click();
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("أحمد المنشاوي")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('nav[aria-label="التنقل السريع"] a[href="/cash-sale"]').click();
  await page.locator('h1:has-text("البيع النقدي بالمعرض")').waitFor({ state: 'visible' });

  await page.locator('#cash-sale-scanner-input').focus();
  assert(
    (await page.locator('nav[aria-label="التنقل السريع"]').count()) === 0,
    'Bottom tab bar should hide when mobile scanner input is focused',
  );

  await page.locator('#cash-sale-scanner-input').fill('DF-150-2026-0412');
  await page.locator('#cash-sale-scanner-input').press('Enter');
  await page.locator('#mobile-line-disc-DF-150-2026-0412').waitFor({ state: 'visible' });

  const mobileMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    hasArabicIndicDigits: /[\u0660-\u0669]/.test(document.body.innerText),
  }));
  assert(
    mobileMetrics.scrollWidth <= mobileMetrics.innerWidth,
    `Mobile Cash Sale overflow: ${mobileMetrics.scrollWidth} > ${mobileMetrics.innerWidth}`,
  );
  assert(!mobileMetrics.hasArabicIndicDigits, 'Found Arabic-Indic digits on Cash Sale mobile');

  assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join(' | ')}`);
  assert(pageErrors.length === 0, `Page errors: ${pageErrors.join(' | ')}`);

  return 'E2E_CASH_SALE_PASS';
}
