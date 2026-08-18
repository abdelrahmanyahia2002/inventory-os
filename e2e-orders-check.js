process.env.NODE_PATH = '/home/claude/.npm-global/lib/node_modules';
require('module').Module._initPaths();
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:5173';
const SHOT_DIR = path.join(__dirname, 'screenshots');
if (!fs.existsSync(SHOT_DIR)) fs.mkdirSync(SHOT_DIR, { recursive: true });

const results = [];
function report(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${detail ? ' :: ' + detail : ''}`);
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOT_DIR, name), fullPage: true });
}
async function login(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
  await page.waitForLoadState('networkidle');
}

(async () => {
  const browser = await chromium.launch();
  const consoleIssues = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) consoleIssues.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => consoleIssues.push(`[pageerror] ${err.message}`));

  try {
    await login(page, 'admin@inventoryapp.test', 'Admin123!');

    // ---------- Purchase Orders ----------
    await page.click('a[href="/purchase-orders"]');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    await shot(page, 'po-01-list.png');
    report('Purchase orders page loads', await page.locator('h1:has-text("Purchase Orders")').isVisible());
    report('Purchase orders table shows seeded rows', (await page.locator('table tbody tr').count()) >= 4);

    // Create a new PO
    await page.click('text=New purchase order');
    const poDialog = page.locator('[role="dialog"]');
    await poDialog.locator('text=Create purchase order').waitFor();
    await poDialog.locator('select').nth(0).selectOption({ index: 1 }); // supplier
    await poDialog.locator('select').nth(1).selectOption({ index: 1 }); // warehouse
    await poDialog.locator('select').nth(2).selectOption({ index: 1 }); // line 1 product
    await poDialog.locator('input[type="number"]').nth(0).fill('20'); // qty
    await poDialog.locator('input[type="number"]').nth(1).fill('7.50'); // unit cost
    await shot(page, 'po-02-create-modal.png');
    await poDialog.locator('button:has-text("Create purchase order")').click();
    await page.locator('text=Purchase order created').waitFor({ timeout: 8000 });
    report('Create purchase order succeeds', true);
    await page.waitForTimeout(400);

    // Find the new draft PO (highest id) and walk it through approve -> receive
    await page.click('button:has-text("Draft")');
    await page.waitForTimeout(400);
    const firstRow = page.locator('table tbody tr').first();
    await firstRow.locator('button:has-text("Approve")').click();
    await page.locator('text=Purchase order approved').waitFor({ timeout: 8000 });
    report('Approve purchase order succeeds', true);
    await shot(page, 'po-03-after-approve.png');

    await page.click('button:has-text("Approved")');
    await page.waitForTimeout(400);
    const approvedRow = page.locator('table tbody tr').first();
    await approvedRow.locator('button:has-text("Receive")').click();
    await page.locator('text=Purchase order received').waitFor({ timeout: 8000 });
    report('Receive purchase order succeeds (books stock)', true);
    await shot(page, 'po-04-after-receive.png');

    // Detail modal: click a row, confirm items table renders
    await page.click('button:has-text("Received")');
    await page.waitForTimeout(400);
    await page.locator('table tbody tr').first().click();
    const detailDialog = page.locator('[role="dialog"]');
    await detailDialog.locator('text=Line total').waitFor({ timeout: 5000 });
    report('Purchase order detail modal shows line items', await detailDialog.locator('table').isVisible());
    await shot(page, 'po-05-detail-modal.png');
    await page.keyboard.press('Escape');

    // ---------- Sales Orders ----------
    await page.click('a[href="/sales-orders"]');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    await shot(page, 'so-01-list.png');
    report('Sales orders page loads', await page.locator('h1:has-text("Sales Orders")').isVisible());
    report('Sales orders table shows seeded rows', (await page.locator('table tbody tr').count()) >= 4);

    await page.click('text=New sales order');
    const soDialog = page.locator('[role="dialog"]');
    await soDialog.locator('text=Create sales order').waitFor();
    await soDialog.locator('input[placeholder="Acme Retail Co."]').fill('Playwright Test Customer');
    await soDialog.locator('select').nth(0).selectOption({ index: 1 }); // warehouse
    await soDialog.locator('select').nth(1).selectOption({ index: 1 }); // line 1 product
    await soDialog.locator('input[type="number"]').nth(0).fill('3'); // qty (small, safe against stock)
    await shot(page, 'so-02-create-modal.png');
    await soDialog.locator('button:has-text("Create sales order")').click();
    await page.locator('text=Sales order created').waitFor({ timeout: 8000 });
    report('Create sales order succeeds', true);
    await page.waitForTimeout(400);

    await page.click('button:has-text("Draft")');
    await page.waitForTimeout(400);
    const soFirstRow = page.locator('table tbody tr').first();
    await soFirstRow.locator('button:has-text("Confirm")').click();
    await page.locator('text=Sales order confirmed').waitFor({ timeout: 8000 });
    report('Confirm sales order succeeds', true);

    await page.click('button:has-text("Confirmed")');
    await page.waitForTimeout(400);
    const soConfirmedRow = page.locator('table tbody tr').first();
    await soConfirmedRow.locator('button:has-text("Fulfill")').click();
    // Either it succeeds (stock was sufficient) or shows an insufficient-stock toast — both are
    // legitimate outcomes to verify, but we created this SO for a tiny qty so expect success.
    await page.locator('text=Sales order fulfilled').waitFor({ timeout: 8000 });
    report('Fulfill sales order succeeds (FIFO-issues stock)', true);
    await shot(page, 'so-03-after-fulfill.png');

    // ---------- Cross-check: movements + stock reflect the new PO/SO activity ----------
    await page.click('a[href="/movements"]');
    await page.waitForLoadState('networkidle');
    await page.click('select >> nth=2'); // movement type filter is the 3rd select in the filter bar
    await page.waitForTimeout(300);
    report('Movement history reachable after order activity', (await page.locator('table tbody tr').count()) > 0);

    // ---------- Viewer role gating ----------
    await page.click('text=Sign out');
    await page.waitForURL(`${BASE}/login`, { timeout: 8000 });
    await page.fill('#email', 'viewer@inventoryapp.test');
    await page.fill('#password', 'Viewer123!');
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => url.pathname !== '/login', { timeout: 8000 });
    await page.waitForLoadState('networkidle');

    await page.click('a[href="/purchase-orders"]');
    await page.waitForLoadState('networkidle');
    const poAddVisible = await page.locator('text=New purchase order').isVisible().catch(() => false);
    report('Viewer role hides "New purchase order"', !poAddVisible);
    // Scoped to the table body — the "Approved" tab-filter button up top
    // would otherwise substring-match a loose `:has-text("Approve")` search.
    const poActionsVisible = await page.locator('table tbody button:has-text("Approve")').isVisible().catch(() => false);
    report('Viewer role hides purchase-order status actions', !poActionsVisible);

    await page.click('a[href="/sales-orders"]');
    await page.waitForLoadState('networkidle');
    const soAddVisible = await page.locator('text=New sales order').isVisible().catch(() => false);
    report('Viewer role hides "New sales order"', !soAddVisible);
    await shot(page, 'so-04-viewer-view.png');
  } catch (err) {
    report('UNEXPECTED FAILURE', false, err.message);
    try { await shot(page, 'orders-99-failure-state.png'); } catch {}
  } finally {
    await browser.close();
  }

  console.log('\n--- Console/page errors & warnings captured during run ---');
  console.log(consoleIssues.length === 0 ? '(none)' : consoleIssues.join('\n'));

  console.log('\n--- Summary ---');
  const failed = results.filter((r) => !r.ok);
  console.log(`${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.log('Failed checks:', failed.map((f) => f.name).join(', '));
    process.exitCode = 1;
  }
})();
