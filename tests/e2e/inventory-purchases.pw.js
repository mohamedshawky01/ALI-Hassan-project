async (page) => {
  const assert = (cond, msg) => {
    if (!cond) {
      throw new Error(`Inventory & Purchases E2E assertion failed: ${msg}`);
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
  // A. Inventory page (OWNER): heading, tabs, serial trace buttons
  // =========================================================================
  await page.locator('aside a[href="/inventory"]').click();
  await page.locator('h1:has-text("المخزون والسيريال واللوطات")').waitFor({ state: 'visible' });
  await page.locator('button:has-text("الثلاجات الجاهزة (سيريال)")').waitFor({ state: 'visible' });
  await page.locator('button:has-text("المكونات الخام (لوطات)")').waitFor({ state: 'visible' });
  await page.locator('button:has-text("تنبيهات المخزون")').waitFor({ state: 'visible' });

  const traceButtons = page.locator('button:has-text("تتبع السيريال")');
  await traceButtons.first().waitFor({ state: 'visible', timeout: 10000 });
  assert((await traceButtons.count()) > 0, 'Inventory FINISHED_FRIDGE tab must show serial trace buttons');
  await traceButtons.first().click();
  await page.locator('[role="dialog"] h2').first().waitFor({ state: 'visible' });
  await page.locator('button[aria-label="إغلاق النافذة"]').first().click();

  // RAW components tab: lot sections with trace buttons
  await page.locator('button:has-text("المكونات الخام (لوطات)")').click();
  const lotTraceButtons = page.locator('button:has-text("تتبع اللوط")');
  await lotTraceButtons.first().waitFor({ state: 'visible', timeout: 10000 });
  assert((await lotTraceButtons.count()) > 0, 'RAW_COMPONENT tab must show lot trace buttons');
  await lotTraceButtons.first().click();
  await page.locator('[role="dialog"] h2').first().waitFor({ state: 'visible' });
  await page.locator('button[aria-label="إغلاق النافذة"]').first().click();

  // Alerts tab: low stock cards with suggested navigation buttons
  await page.locator('button:has-text("تنبيهات المخزون")').click();
  const suggestedButtons = page.locator('button:has-text("أمر شراء مورد")');
  await suggestedButtons.first().waitFor({ state: 'visible', timeout: 10000 });
  assert((await suggestedButtons.count()) > 0, 'Low stock alerts must offer a create-PO shortcut');
  await suggestedButtons.first().click();
  await page.locator('h1:has-text("المشتريات والاستلام")').waitFor({ state: 'visible' });

  // =========================================================================
  // B. Purchases page: the low stock shortcut opened the create PO drawer
  // =========================================================================
  await page.locator('#create-po-title').waitFor({ state: 'visible' });
  // Select a supplier
  await page.locator('li[role="option"]').first().click();
  // Submit the prefilled line (supplier + product required)
  await page.locator('button:has-text("إصدار أمر الشراء")').click();
  await page.locator('#create-po-title').waitFor({ state: 'hidden' });
  // Purchases list renders with the initial open POs
  await page.locator('h1:has-text("المشتريات والاستلام")').waitFor({ state: 'visible' });

  // =========================================================================
  // C. Permission gating: SALES must be denied on /inventory
  // =========================================================================
  await page.evaluate(() => {
    window.__ERP_MOCK__?.resetData();
  });
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("سارة محمود")').click();
  await page.locator('aside a[href="/inventory"]').click();
  await page.locator('h1:has-text("ليس لديك صلاحية المخزون والتتبع")').waitFor({ state: 'visible' });

  if (consoleErrors.length > 0) {
    throw new Error(`Console errors observed: ${consoleErrors.join(' | ')}`);
  }
  if (pageErrors.length > 0) {
    throw new Error(`Page errors observed: ${pageErrors.join(' | ')}`);
  }

  return 'E2E_INVENTORY_PURCHASES_PASS';
}
