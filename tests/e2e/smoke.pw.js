async (page) => {
  const assert = (cond, msg) => {
    if (!cond) {
      throw new Error(`E2E assertion failed: ${msg}`);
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

  // 1. Desktop 1440x900 + RTL + Digits check
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' });
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });

  const rootMeta = await page.evaluate(() => ({
    dir: document.documentElement.dir,
    lang: document.documentElement.lang,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    hasArabicIndicDigits: /[\u0660-\u0669]/.test(document.body.innerText),
  }));
  assert(rootMeta.dir === 'rtl', `expected dir="rtl", got "${rootMeta.dir}"`);
  assert(rootMeta.lang === 'ar', `expected lang="ar", got "${rootMeta.lang}"`);
  assert(
    rootMeta.scrollWidth <= rootMeta.innerWidth,
    `desktop horizontal overflow: ${rootMeta.scrollWidth} > ${rootMeta.innerWidth}`,
  );
  assert(!rootMeta.hasArabicIndicDigits, 'found Arabic-Indic digits instead of Latin digits');

  // 2. Dashboard 4 states: loading -> success -> error -> empty -> recovery
  // Navigate to placeholder & back after injecting 700ms latency so Dashboard enters fresh loading state
  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ latencyMs: 700 });
  });
  await page.locator('aside a[href="/inventory"]').click();
  await page.locator('h1:has-text("المخزون والسيريال واللوطات")').waitFor({ state: 'visible' });
  await page.locator('aside a[href="/"]').click();

  await page.locator('[aria-busy="true"][aria-label="جارٍ تحميل البيانات"]').waitFor({
    state: 'visible',
    timeout: 3000,
  });
  await page.locator('text=مبيعات اليوم').waitFor({ state: 'visible', timeout: 5000 });

  // Error state + Retry recovery
  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ forceDashboardError: true, latencyMs: 40 });
  });
  await page.locator('button[aria-label="تحديث البيانات"]').click();
  await page.locator('[role="alert"]:has-text("تعذر تحميل البيانات")').waitFor({ state: 'visible' });

  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ forceDashboardError: false });
  });
  await page.locator('button:has-text("إعادة المحاولة")').click();
  await page.locator('text=مبيعات اليوم').waitFor({ state: 'visible' });

  // Empty state + recovery
  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ forceDashboardEmpty: true });
  });
  await page.locator('button[aria-label="تحديث البيانات"]').click();
  await page.locator('text=لا توجد حركات مسجلة اليوم بعد').waitFor({ state: 'visible' });

  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ forceDashboardEmpty: false });
  });
  await page.locator('button[aria-label="تحديث البيانات"]').click();
  await page.locator('text=مبيعات اليوم').waitFor({ state: 'visible' });

  // 3. Role switching & permission-gated fields absent
  // Owner verifies gated fields are visible first
  await page.locator('text=تكلفة AVCO').waitFor({ state: 'visible' });
  await page.locator('text=هامش الربح').waitFor({ state: 'visible' });
  await page.locator('text=مرفوضات ETA').waitFor({ state: 'visible' });

  // Switch to SALES
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('h1:has-text("تسجيل الدخول")').waitFor({ state: 'visible' });
  await page.locator('button:has-text("سارة محمود")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });
  await page.locator('text=مبيعات اليوم').waitFor({ state: 'visible' });

  assert((await page.locator('text=تكلفة AVCO').count()) === 0, 'SALES must not see تكلفة AVCO');
  assert((await page.locator('text=هامش الربح').count()) === 0, 'SALES must not see هامش الربح');
  assert((await page.locator('text=مرفوضات ETA').count()) === 0, 'SALES must not see مرفوضات ETA');
  assert(
    (await page.locator('aside a[href="/manufacturing"]').count()) === 0,
    'SALES nav must hide manufacturing',
  );
  assert(
    (await page.locator('aside a[href="/cash-sale"]').count()) === 1,
    'SALES nav must show cash-sale',
  );

  // Switch to WORKSHOP
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("محمود حسن")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });
  assert(
    (await page.locator('aside a[href="/manufacturing"]').count()) === 1,
    'WORKSHOP nav must show manufacturing',
  );
  assert(
    (await page.locator('aside a[href="/cash-sale"]').count()) === 0,
    'WORKSHOP nav must hide cash-sale',
  );
  assert((await page.locator('text=تكلفة AVCO').count()) === 0, 'WORKSHOP must not see تكلفة AVCO');
  assert((await page.locator('text=هامش الربح').count()) === 0, 'WORKSHOP must not see هامش الربح');

  // Switch back to OWNER
  await page.locator('aside button:has-text("تبديل الدور / تسجيل الخروج")').click();
  await page.locator('button:has-text("أحمد المنشاوي")').click();
  await page.locator('h1:has-text("لوحة المتابعة التشغيلية")').waitFor({ state: 'visible' });

  // 4. 401 Re-auth preserves draft input inside open modal
  await page.locator('button:has-text("فحص سيريال")').click();
  await page.locator('#quick-serial-input').waitFor({ state: 'visible' });
  await page.locator('#quick-serial-input').fill('DF-200-2026-0118');

  await page.evaluate(() => {
    window.__ERP_MOCK__?.configureFaults({ simulateUnauthorizedOnce: true });
  });

  await page.locator('[aria-labelledby="serial-lookup-title"]').locator('button[type="submit"]').click();
  await page.locator('#reauth-dialog-title:has-text("انتهت الجلسة — إعادة التحقق")').waitFor({
    state: 'visible',
  });

  const draftWhileReauth = await page.locator('#quick-serial-input').inputValue();
  assert(
    draftWhileReauth === 'DF-200-2026-0118',
    `expected draft preserved during 401 reauth, got "${draftWhileReauth}"`,
  );

  await page.locator('#reauth-password').fill('123');
  await page.locator('button:has-text("متابعة العمل")').click();
  await page.locator('#reauth-dialog-title').waitFor({ state: 'hidden' });

  const draftAfterReauth = await page.locator('#quick-serial-input').inputValue();
  assert(
    draftAfterReauth === 'DF-200-2026-0118',
    `expected draft preserved after reauth, got "${draftAfterReauth}"`,
  );

  // 5. Serial rendering inside Arabic text at 1440px and 390px
  await page.locator('#quick-serial-input').fill('DF-150-2026-0412');
  await page.locator('[aria-labelledby="serial-lookup-title"]').locator('button[type="submit"]').click();
  await page.locator('[aria-labelledby="serial-lookup-title"]').locator('text=متاح بالمعرض').first().waitFor({
    state: 'visible',
  });

  const desktopSerialCheck = await page.evaluate(() => {
    const dialog = document.querySelector('[aria-labelledby="serial-lookup-title"]');
    const bdis = Array.from(dialog?.querySelectorAll('bdi') ?? []);
    const target = bdis.find((el) => el.textContent?.trim() === 'DF-150-2026-0412');
    if (!target) return { found: false };
    const rect = target.getBoundingClientRect();
    return {
      found: true,
      dirAttr: target.getAttribute('dir'),
      computedDir: window.getComputedStyle(target).direction,
      left: rect.left,
      right: rect.right,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  assert(desktopSerialCheck.found, 'serial bdi DF-150-2026-0412 missing at 1440px');
  assert(desktopSerialCheck.dirAttr === 'ltr', 'serial bdi must have dir="ltr"');
  assert(desktopSerialCheck.computedDir === 'ltr', 'serial computed direction must be ltr');
  assert(
    desktopSerialCheck.left >= 0 && desktopSerialCheck.right <= 1440,
    `serial clipped at 1440px: [${desktopSerialCheck.left}, ${desktopSerialCheck.right}]`,
  );
  assert(
    desktopSerialCheck.scrollWidth <= desktopSerialCheck.innerWidth,
    `overflow at 1440px with modal open: ${desktopSerialCheck.scrollWidth}`,
  );

  // Switch to 390x844 mobile viewport and verify serial rendering + mobile chrome
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileSerialCheck = await page.evaluate(() => {
    const dialog = document.querySelector('[aria-labelledby="serial-lookup-title"]');
    const bdis = Array.from(dialog?.querySelectorAll('bdi') ?? []);
    const target = bdis.find((el) => el.textContent?.trim() === 'DF-150-2026-0412');
    if (!target) return { found: false };
    const rect = target.getBoundingClientRect();
    return {
      found: true,
      dirAttr: target.getAttribute('dir'),
      computedDir: window.getComputedStyle(target).direction,
      left: rect.left,
      right: rect.right,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  assert(mobileSerialCheck.found, 'serial bdi DF-150-2026-0412 missing at 390px');
  assert(mobileSerialCheck.computedDir === 'ltr', 'serial computed direction must be ltr at 390px');
  assert(
    mobileSerialCheck.left >= 0 && mobileSerialCheck.right <= 390,
    `serial clipped at 390px: [${mobileSerialCheck.left}, ${mobileSerialCheck.right}]`,
  );
  assert(
    mobileSerialCheck.scrollWidth <= mobileSerialCheck.innerWidth,
    `mobile horizontal overflow with modal open: ${mobileSerialCheck.scrollWidth} > ${mobileSerialCheck.innerWidth}`,
  );

  // Close modal and blur so bottom tab bar (56px) and top bar (52px) are visible cleanly at 390px
  await page.locator('button[aria-label="إغلاق فحص السيريال"]').click();
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.locator('nav[aria-label="التنقل السريع"]').waitFor({ state: 'visible' });

  const mobileLayout = await page.evaluate(() => {
    const mobileHeader = Array.from(document.querySelectorAll('header')).find(
      (h) => window.getComputedStyle(h).display !== 'none',
    );
    const bottomNav = document.querySelector('nav[aria-label="التنقل السريع"]');
    return {
      topBarHeight: mobileHeader ? Math.round(mobileHeader.getBoundingClientRect().height) : 0,
      bottomBarHeight: bottomNav ? Math.round(bottomNav.getBoundingClientRect().height) : 0,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  assert(mobileLayout.topBarHeight === 52, `expected mobile top bar 52px, got ${mobileLayout.topBarHeight}`);
  assert(
    mobileLayout.bottomBarHeight === 56,
    `expected mobile bottom bar 56px, got ${mobileLayout.bottomBarHeight}`,
  );
  assert(
    mobileLayout.scrollWidth <= mobileLayout.innerWidth,
    `mobile overflow: ${mobileLayout.scrollWidth} > ${mobileLayout.innerWidth}`,
  );

  assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join(' | ')}`);
  assert(pageErrors.length === 0, `Page errors: ${pageErrors.join(' | ')}`);

  return 'E2E_SMOKE_PASS';
}
