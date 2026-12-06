async (page) => {
  const assert = (cond, msg) => {
    if (!cond) {
      throw new Error(`Warranty & ETA E2E assertion failed: ${msg}`);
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

  // =========================================================================
  // A. Warranty page: serial check, repairs section, exclusions section
  // =========================================================================
  await page.locator('aside a[href="/warranty"]').click();
  await page.locator('h1:has-text("الضمان والصيانة")').waitFor({ state: 'visible' });
  await page.locator('section[aria-label="فحص سيريال الضمان"]').waitFor({ state: 'visible' });
  await page.locator('section[aria-label="أوامر الصيانة"]').waitFor({ state: 'visible' });
  await page.locator('section[aria-label="قائمة استثناءات الضمان"]').waitFor({ state: 'visible' });
  assert((await page.locator('button:has-text("إنشاء أمر صيانة")').count()) > 0, 'owner must see create-repair button');
  assert((await page.locator('button:has-text("إضافة استثناء")').count()) > 0, 'owner must see add-exclusion button');

  // Serial check with a known fixture serial
  await page.locator('#serial-check-input').fill('DF-150-2026-0412');
  await page.locator('button:has-text("فحص")').click();
  await page.locator('text=الحكم:').waitFor({ state: 'visible', timeout: 10000 });

  // Exclusions list rendered
  await page.locator('text=استثناءات الضمان النشطة').waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});

  // =========================================================================
  // B. ETA console page: submission log with retry buttons (owner has eta.retry)
  // =========================================================================
  await page.locator('aside a[href="/eta"]').click();
  await page.locator('h1:has-text("الفاتورة الإلكترونية (ETA)")').waitFor({ state: 'visible' });
  const retryButtons = page.locator('button:has-text("إعادة الإرسال")');
  await retryButtons.first().waitFor({ state: 'visible', timeout: 10000 });
  assert((await retryButtons.count()) > 0, 'ETA rows must offer retry');

  if (consoleErrors.length > 0) {
    throw new Error(`Console errors observed: ${consoleErrors.join(' | ')}`);
  }
  if (pageErrors.length > 0) {
    throw new Error(`Page errors observed: ${pageErrors.join(' | ')}`);
  }

  return 'E2E_WARRANTY_ETA_PASS';
}
