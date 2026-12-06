async (page) => {
  const assert = (cond, msg) => {
    if (!cond) {
      throw new Error(`Milestone 5 gaps E2E assertion failed: ${msg}`);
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

  // Login as OWNER
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("أحمد المنشاوي")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });

  // 1. Cash sale return entry (return drawer for a CASH_SALE document)
  await page.locator('aside a[href="/cash-sale"]').click();
  await page.locator('section[aria-label="أحدث فواتير البيع النقدي"]').waitFor({ state: 'visible', timeout: 10000 });
  const cashReturnButtons = page.locator('button:has-text("إلغاء / مرتجع")');
  await cashReturnButtons.first().waitFor({ state: 'visible', timeout: 10000 });
  await cashReturnButtons.first().click();
  await page.locator('text=إلغاء / مرتجع —').first().waitFor({ state: 'visible', timeout: 10000 });
  assert((await page.locator('button:has-text("إرجاع وعمل إشعار دائن")').count()) > 0, 'cash sale return must offer RETURN_AND_CREDIT_NOTE');
  await page.locator('button[aria-label="إغلاق نافذة الإرجاع"]').click();

  // 2. Repair detail page via the warranty page "تفاصيل" link
  await page.locator('aside a[href="/warranty"]').click();
  await page.locator('h1:has-text("الضمان والصيانة")').waitFor({ state: 'visible', timeout: 10000 });
  const detailLinks = page.locator('a:has-text("تفاصيل")');
  await detailLinks.first().waitFor({ state: 'visible', timeout: 10000 });
  await detailLinks.first().click();
  await page.locator('h1:has-text("أمر صيانة")').waitFor({ state: 'visible', timeout: 10000 });
  assert((await page.locator('text=مفتوحة').count()) > 0, 'repair detail must show open status');
  assert((await page.locator('button:has-text("إلغاء / مرتجع")').count()) > 0, 'repair detail must offer the return action');

  // 3. Return drawer from the repair detail (WARRANTY_REPLACEMENT must be offered for an in-warranty repair serial)
  await page.locator('button:has-text("إلغاء / مرتجع")').first().click();
  await page.locator('text=إلغاء / مرتجع — REP-2026-0019').waitFor({ state: 'visible', timeout: 10000 });
  assert((await page.locator('button:has-text("استبدال بجزء جديد")').count()) > 0, 'repair return options must include WARRANTY_REPLACEMENT');
  await page.locator('button[aria-label="إغلاق نافذة الإرجاع"]').click();

  // 4. ETA document detail for the rejected cash sale (error message + CANCEL_AND_REISSUE guidance, no retry button)
  await page.goto('http://127.0.0.1:3000/eta/CASH_SALE/cs-512', { waitUntil: 'networkidle' });
  await page.locator('h1:has-text("مستند ETA")').waitFor({ state: 'visible', timeout: 10000 });
  assert((await page.locator('text=الرقم الضريبي للعميل غير مسجل أو غير مطابق بمنظومة مصلحة الضرائب.').count()) > 0, 'rejected ETA must show the backend error message');
  assert((await page.locator('text=يجب إلغاء الفاتورة وإعادة إصدارها بعد تصحيح الرقم الضريبي للعميل.').count()) > 0, 'CANCEL_AND_REISSUE guidance must render');
  assert((await page.locator('button:has-text("إعادة الإرسال")').count()) === 0, 'no retry button for CANCEL_AND_REISSUE guidance');

  if (consoleErrors.length > 0) {
    throw new Error(`Console errors observed: ${consoleErrors.join(' | ')}`);
  }
  if (pageErrors.length > 0) {
    throw new Error(`Page errors observed: ${pageErrors.join(' | ')}`);
  }

  return 'E2E_MILESTONE5_GAPS_PASS';
}
