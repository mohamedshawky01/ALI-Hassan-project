async (page) => {
  const assert = (cond, msg) => {
    if (!cond) {
      throw new Error(`Orders & Manufacturing E2E assertion failed: ${msg}`);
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

  // =========================================================================
  // 1. Flow A (WORKSHOP MTS Restock MO -> Complete + Transfer -> Cash Sale)
  // =========================================================================
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("محمود حسن")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });

  // WORKSHOP navigating directly to /orders is cleanly denied
  await page.evaluate(() => {
    window.history.pushState({}, '', '/orders');
    window.dispatchEvent(new window.PopStateEvent('popstate'));
  });
  await page
    .locator('h1:has-text("ليس لديك صلاحية المبيعات وعروض الأسعار")')
    .waitFor({ state: 'visible' });

  // Open Manufacturing via sidebar
  await page.locator('aside a[href="/manufacturing"]').click();
  await page.locator('h1:has-text("أوامر التصنيع والتجميع")').waitFor({ state: 'visible' });

  // WORKSHOP must NOT see Cancel MO button (mo.cancel permission gated)
  assert(
    (await page.locator('button:has-text("إلغاء أمر التصنيع")').count()) === 0,
    'WORKSHOP must not see Cancel MO button',
  );

  // Create internal restock MO for Showroom (150CM)
  await page.locator('button:has-text("أمر تصنيع للمعرض")').click();
  await page.locator('#create-mo-product').selectOption('prod-df-150');
  await page.locator('#create-mo-note').fill('تجهيز وحدة عرض 150 سم للمعرض');
  await page.locator('button:has-text("إصدار أمر التصنيع")').click();
  await page.locator('#create-mo-title').waitFor({ state: 'hidden' });

  // Advance step 1
  await page.locator('button:has-text("تمت الخطوة")').first().click();
  await page.locator('text=قيد التجميع بالورشة').first().waitFor({ state: 'visible' });

  // Complete MO with serial DF-150-2026-0991 + lots + direct transfer to showroom
  await page.locator('button:has-text("إتمام التصنيع وتعيين السيريال")').click();
  await page.locator('#mo-complete-serial-input').fill('DF-150-2026-0991');
  const transferBox = page.locator('#mo-complete-transfer-checkbox');
  assert(await transferBox.isChecked(), 'Expected direct showroom transfer checked for MTS MO');
  await page.locator('button:has-text("متابعة لتأكيد الإتمام")').click();
  await page.locator('button:has-text("تأكيد الإتمام النهائي")').click();
  await page.locator('[data-testid="mo-assigned-serial-box"] :text("DF-150-2026-0991")').waitFor({
    state: 'visible',
  });

  // Switch to OWNER & verify DF-150-2026-0991 is selectable in Showroom Cash Sale
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("أحمد المنشاوي")').click();
  await page.locator('aside a[href="/cash-sale"]').click();
  await page.locator('#cash-sale-scanner-input').fill('DF-150-2026-0991');
  await page.locator('#cash-sale-scanner-input').press('Enter');
  await page.locator('#line-disc-DF-150-2026-0991').waitFor({ state: 'visible' });
  await page
    .locator('aside[aria-label="ملخص الدفع وإصدار المستند"]')
    .locator('text=36,480')
    .first()
    .waitFor({ state: 'visible' });

  // =========================================================================
  // 2. Flow B (SALES creates & confirms MTO order with zero margin leakage ->
  //    Deposit -> WORKSHOP completes MTO MO -> OWNER sees margin, pays balance & delivers)
  // =========================================================================
  await page.evaluate(() => {
    window.__ERP_MOCK__?.resetData();
  });
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("سارة محمود")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });

  // SALES navigating directly to /manufacturing is cleanly denied
  await page.evaluate(() => {
    window.history.pushState({}, '', '/manufacturing');
    window.dispatchEvent(new window.PopStateEvent('popstate'));
  });
  await page
    .locator('h1:has-text("ليس لديك صلاحية أوامر التصنيع والتجميع")')
    .waitFor({ state: 'visible' });

  await page.locator('aside a[href="/orders"]').click();
  await page.locator('h1:has-text("المبيعات وعروض الأسعار")').waitFor({ state: 'visible' });

  // SALES must NOT see margin or Cancel Order button
  assert(
    (await page.locator('[data-testid="order-list-margin"]').count()) === 0,
    'SALES must not see margin in orders list',
  );
  assert(
    (await page.locator('[data-testid="order-detail-total-margin"]').count()) === 0,
    'SALES must not see AVCO total margin in order detail',
  );
  assert(
    (await page.locator('button:has-text("إلغاء الطلب")').count()) === 0,
    'SALES must not see Cancel Order button',
  );

  // Create new MTO Order with Customer Quick-Add
  await page.locator('button:has-text("طلب بيع جديد")').click();
  await page.locator('button:has-text("عميل جديد سريع")').click();
  await page.locator('#quick-customer-name').fill('أسواق الفتح التجارية');
  await page.locator('#quick-customer-phone').fill('01099112233');
  await page.locator('button:has-text("حفظ واختيار العميل")').click();
  await page.locator('button:has-text("عميل جديد سريع")').waitFor({ state: 'visible' });

  await page.locator('select[id^="order-line-product-"]').first().selectOption('prod-df-120');
  await page
    .locator('[role="dialog"] button:has-text("تصنيع حسب الطلب (MTO)")')
    .first()
    .click();
  await page.locator('input[id^="order-line-specs-"]').first().fill('تشطيب ستانلس مضاد للبصمة');

  // Wait for server preview & confirm zero margin elements in builder for SALES
  await page.locator('dt:has-text("الإجمالي النهائي شامل الضريبة")').waitFor({ state: 'visible' });
  assert(
    (await page.locator('[data-testid="order-builder-line-margin"]').count()) === 0,
    'SALES must not see line margin in OrderBuilderDrawer',
  );
  assert(
    (await page.locator('[data-testid="order-builder-total-margin"]').count()) === 0,
    'SALES must not see total margin in OrderBuilderDrawer',
  );

  await page.locator('button:has-text("حفظ كمسودة طلب")').click();
  await page.locator('#order-builder-title').waitFor({ state: 'hidden' });
  await page.locator('h2:has-text("SO-2026-")').waitFor({ state: 'visible' });

  // Confirm Order -> MTO creates linked MO & sets IN_ASSEMBLY
  await page.locator('button:has-text("تأكيد أمر البيع")').click();
  await page.locator('text=سيتم إنشاء أوامر تصنيع مرتبطة تلقائياً').waitFor({ state: 'visible' });
  await page.locator('[role="dialog"] button:has-text("تأكيد أمر البيع")').click();
  await page.locator('text=قيد التصنيع بالورشة').first().waitFor({ state: 'visible' });

  // Record Deposit 10,000 EGP
  await page.locator('button:has-text("تسجيل عربون / دفعة")').click();
  await page.locator('#order-payment-amount').fill('10000');
  await page.locator('button:has-text("تسجيل الدفعة")').click();
  await page.locator('#record-payment-title').waitFor({ state: 'hidden' });
  await page.locator('text=مدفوع عربون / جزئي').first().waitFor({ state: 'visible' });

  // Switch to WORKSHOP to assemble and complete the new MTO MO
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("محمود حسن")').click();
  await page.locator('aside a[href="/manufacturing"]').click();
  await page.locator('button:has-text("أسواق الفتح التجارية")').waitFor({ state: 'visible' });
  await page.locator('button:has-text("أسواق الفتح التجارية")').click();

  await page.locator('button:has-text("إتمام التصنيع وتعيين السيريال")').click();
  await page.locator('#mo-complete-serial-input').fill('DF-120-2026-0881');
  await page.locator('button:has-text("متابعة لتأكيد الإتمام")').click();
  await page.locator('button:has-text("تأكيد الإتمام النهائي")').click();
  await page.locator('[data-testid="mo-assigned-serial-box"] :text("DF-120-2026-0881")').waitFor({
    state: 'visible',
  });

  // Switch to OWNER -> open order -> verify READY + assignedSerial + AVCO margin -> Balance + Deliver
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("أحمد المنشاوي")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });
  await page.locator('aside a[href="/orders"]').click();
  await page.locator('button:has-text("أسواق الفتح التجارية")').click();
  const detailPanel = page.locator('section[aria-label^="تفاصيل أمر البيع"]');
  await detailPanel.locator('text=جاهز للتسليم').first().waitFor({ state: 'visible' });
  await detailPanel.locator('text=DF-120-2026-0881').first().waitFor({ state: 'visible' });
  await detailPanel.locator('[data-testid="order-detail-total-margin"]').waitFor({ state: 'visible' });

  // Collect remaining balance
  await page.locator('button:has-text("تحصيل باقي المستحق")').click();
  await page.locator('button:has-text("تعبئة كامل المتبقي")').click();
  await page.locator('button:has-text("تسجيل الدفعة")').click();
  await page.locator('#record-payment-title').waitFor({ state: 'hidden' });
  await page.locator('text=مسدد بالكامل').first().waitFor({ state: 'visible' });

  // Deliver order
  await page.locator('button:has-text("تسليم وتعيين السيريال")').click();
  await page.locator('button:has-text("متابعة لتأكيد التسليم")').click();
  await page.locator('button:has-text("تأكيد التسليم النهائي")').click();
  await page.locator('text=تم التسليم').first().waitFor({ state: 'visible' });

  // =========================================================================
  // 3. Resilience (401 draft preservation + timeout-after-success recovery) + Mobile 390x844
  // =========================================================================
  await page.locator('button:has-text("طلب بيع جديد")').click();
  await page.locator('input[id^="order-line-specs-"]').first().fill('مسودة محفوظة قبل 401');
  // Let the server preview triggered by the edit settle before arming the 401 fault,
  // otherwise the preview request (not the save) consumes the one-shot fault.
  await page.locator('[role="dialog"] button[type="submit"]:enabled').waitFor({ state: 'visible' });
  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ simulateUnauthorizedOnce: true });
  });
  await page.locator('button:has-text("حفظ كمسودة طلب")').click();
  await page.locator('#reauth-dialog-title').waitFor({ state: 'visible' });
  assert(
    (await page.locator('input[id^="order-line-specs-"]').first().inputValue()) ===
      'مسودة محفوظة قبل 401',
    'OrderBuilder draft input lost during 401 reauth',
  );
  await page.locator('#reauth-password').fill('123');
  await page.locator('[role="dialog"] button:has-text("متابعة العمل")').click();
  await page.locator('#reauth-dialog-title').waitFor({ state: 'hidden' });
  assert(
    (await page.locator('input[id^="order-line-specs-"]').first().inputValue()) ===
      'مسودة محفوظة قبل 401',
    'OrderBuilder draft input lost after 401 reauth',
  );

  // Timeout after success inside OrderBuilder -> OperationRecoveryBanner -> recover
  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ simulateTimeoutAfterSuccess: true });
  });
  await page.locator('button:has-text("حفظ كمسودة طلب")').click();
  await page.locator('text=نتيجة العملية غير مؤكدة').waitFor({ state: 'visible' });
  await page.locator('button:has-text("تحقق من حالة العملية")').click();
  await page.locator('text=نتيجة العملية غير مؤكدة').waitFor({ state: 'hidden' });

  // Mobile 390x844 verification across /orders and /manufacturing
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#orders-search-input').focus();
  assert(
    (await page.locator('nav[aria-label="التنقل السريع"]').count()) === 0,
    'Bottom tab bar should hide when mobile Orders search is focused',
  );
  const ordersMobile = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    hasArabicIndicDigits: /[\u0660-\u0669]/.test(document.body.innerText),
  }));
  assert(
    ordersMobile.scrollWidth <= ordersMobile.innerWidth,
    `Orders mobile overflow: ${ordersMobile.scrollWidth} > ${ordersMobile.innerWidth}`,
  );
  assert(!ordersMobile.hasArabicIndicDigits, 'Found Arabic-Indic digits on Orders mobile');

  await page.goto('http://127.0.0.1:3000/manufacturing', { waitUntil: 'networkidle' });
  await page.locator('h1:has-text("أوامر التصنيع والتجميع")').waitFor({ state: 'visible' });
  const mfgMobile = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    hasArabicIndicDigits: /[\u0660-\u0669]/.test(document.body.innerText),
  }));
  assert(
    mfgMobile.scrollWidth <= mfgMobile.innerWidth,
    `Manufacturing mobile overflow: ${mfgMobile.scrollWidth} > ${mfgMobile.innerWidth}`,
  );
  assert(!mfgMobile.hasArabicIndicDigits, 'Found Arabic-Indic digits on Manufacturing mobile');

  assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join(' | ')}`);
  assert(pageErrors.length === 0, `Page errors: ${pageErrors.join(' | ')}`);

  return 'E2E_ORDERS_MANUFACTURING_PASS';
}
