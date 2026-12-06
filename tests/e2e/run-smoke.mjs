import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

/**
 * Every suite is a standalone `async (page) => { ... return 'PASS_MARKER' }`
 * module in tests/e2e. The runner loads it with the Playwright Node API and
 * requires the exact pass marker so a swallowed assertion can never look green.
 */
const SUITES = [
  { file: 'tests/e2e/smoke.pw.js', marker: 'E2E_SMOKE_PASS', label: 'smoke' },
  { file: 'tests/e2e/cash-sale.pw.js', marker: 'E2E_CASH_SALE_PASS', label: 'cash-sale' },
  {
    file: 'tests/e2e/orders-manufacturing.pw.js',
    marker: 'E2E_ORDERS_MANUFACTURING_PASS',
    label: 'orders-manufacturing',
  },
  {
    file: 'tests/e2e/inventory-purchases.pw.js',
    marker: 'E2E_INVENTORY_PURCHASES_PASS',
    label: 'inventory-purchases',
  },
  {
    file: 'tests/e2e/warranty-eta.pw.js',
    marker: 'E2E_WARRANTY_ETA_PASS',
    label: 'warranty-eta',
  },
  {
    file: 'tests/e2e/milestone5gaps.pw.js',
    marker: 'E2E_MILESTONE5_GAPS_PASS',
    label: 'milestone5-gaps',
  },
];

async function isServerUp(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerUp(url)) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function loadSuite(file) {
  const source = await readFile(file, 'utf8');
  // The suite files are expression modules: `async (page) => { ... }`.
  const factory = new Function(`return (${source});`);
  const suite = factory();
  if (typeof suite !== 'function') {
    throw new Error(`${file} did not evaluate to a function`);
  }
  return suite;
}

async function main() {
  let serverProc = null;
  let startedLocalServer = false;
  let browser = null;

  try {
    if (!(await isServerUp(BASE_URL))) {
      serverProc = spawn('npx', ['vite', '--port=3000', '--host=127.0.0.1'], {
        stdio: 'ignore',
        detached: false,
      });
      startedLocalServer = true;
      if (!(await waitForServer(BASE_URL))) {
        throw new Error(`Timed out waiting for Vite server at ${BASE_URL}`);
      }
    }

    browser = await chromium.launch();

    const selected = process.env.E2E_SUITE
      ? SUITES.filter((s) => s.label === process.env.E2E_SUITE)
      : SUITES;
    if (selected.length === 0) {
      throw new Error(`No e2e suite matches E2E_SUITE="${process.env.E2E_SUITE}"`);
    }

    for (const suite of selected) {
      const context = await browser.newContext();
      const page = await context.newPage();
      const runSuite = await loadSuite(suite.file);
      let marker;
      try {
        marker = await runSuite(page);
      } finally {
        await context.close();
      }
      if (marker !== suite.marker) {
        throw new Error(
          `${suite.label} suite returned "${String(marker)}" instead of "${suite.marker}"`,
        );
      }
      console.log(`${suite.label}: ${suite.marker}`);
    }

    console.log(`\nPlaywright E2E suites passed: ${selected.map((s) => s.label).join(', ')}`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (startedLocalServer && serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? (err.stack ?? err.message) : String(err));
  process.exit(1);
});
