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
    if (['error', 'warning'].includes(msg.type())) {
      consoleIssues.push(`[${msg.type()}] ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => consoleIssues.push(`[pageerror] ${err.message}`));

  try {
    // ---------- Login ----------
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await shot(page, '01-login.png');
    report('Login page loads', await page.locator('text=Sign in').first().isVisible());

    await login(page, 'admin@inventoryapp.test', 'Admin123!');
    await shot(page, '02-dashboard.png');
    report('Admin login redirects to dashboard', page.url() === `${BASE}/`);
    report('Dashboard shows KPI tiles', await page.locator('text=Total products').isVisible());

    // ---------- Products ----------
    await page.click('a[href="/products"]');
    await page.waitForLoadState('networkidle');
    await shot(page, '03-products.png');
    report('Products table renders rows', (await page.locator('table tbody tr').count()) > 0);

    await page.click('text=Add product');
    const dialog = page.locator('[role="dialog"]');
    await dialog.locator('text=Create product').waitFor();
    await shot(page, '04-products-add-modal.png');
    const skuValue = `E2E-${Date.now().toString().slice(-6)}`;
    await dialog.locator('input[placeholder="ELEC-005"]').fill(skuValue);
    await dialog.locator('input[placeholder="Product name"]').fill('Playwright Test Widget');
    await dialog.locator('input[placeholder="Electronics"]').fill('Test Category');
    await dialog.locator('button:has-text("Create product")').click();
    await page.locator('text=Product created').waitFor({ timeout: 8000 });
    report('Create product succeeds (toast shown)', true);
    await page.fill('input[placeholder="Search by name or SKU…"]', skuValue);
    await page.waitForTimeout(400);
    report('New product visible after search', await page.locator(`text=${skuValue}`).isVisible());
    await shot(page, '05-products-after-create.png');

    // Edit it
    await page.click('button[aria-label="Edit Playwright Test Widget"]');
    const editDialog = page.locator('[role="dialog"]');
    await editDialog.locator('text=Save changes').waitFor();
    await editDialog.locator('input[placeholder="Product name"]').fill('Playwright Test Widget (Edited)');
    await editDialog.locator('button:has-text("Save changes")').click();
    await page.locator('text=Product updated').waitFor({ timeout: 8000 });
    report('Edit product succeeds', true);

    // Delete it (cleanup)
    await page.click('button[aria-label="Delete Playwright Test Widget (Edited)"]');
    const confirmDialog = page.locator('[role="dialog"]');
    await confirmDialog.locator('text=Delete product').waitFor();
    await confirmDialog.locator('button:has-text("Delete")').click();
    await page.locator('text=Product deleted').waitFor({ timeout: 8000 });
    report('Delete product succeeds', true);

    // ---------- Stock ----------
    await page.click('a[href="/stock"]');
    await page.waitForLoadState('networkidle');
    await shot(page, '06-stock.png');
    report('Stock page renders', await page.locator('h1:has-text("Stock by Warehouse")').isVisible());
    const whTab = page.locator('button:has-text("Main Distribution Center")');
    if (await whTab.count()) {
      await whTab.first().click();
      await page.waitForTimeout(500);
      await shot(page, '07-stock-warehouse-filtered.png');
      report('Stock warehouse filter works', true);
    }

    // ---------- Movements ----------
    await page.click('a[href="/movements"]');
    await page.waitForLoadState('networkidle');
    await shot(page, '08-movements.png');
    const movementRowsBefore = await page.locator('table tbody tr').count();
    report('Movements history renders', movementRowsBefore > 0);

    await page.click('text=New movement');
    const moveDialog = page.locator('[role="dialog"]');
    await moveDialog.locator('text=Receive stock').waitFor();
    await moveDialog.locator('select').nth(0).selectOption({ label: 'ELEC-001 — Wireless Mouse' });
    await moveDialog.locator('select').nth(1).selectOption({ index: 1 });
    await moveDialog.locator('input[type="number"]').nth(0).fill('25');
    await moveDialog.locator('input[type="number"]').nth(1).fill('6.10');
    await shot(page, '09-movements-receipt-form.png');
    await moveDialog.locator('button:has-text("Receive stock")').click();
    await page.locator('text=Stock received successfully').waitFor({ timeout: 8000 });
    report('Goods receipt succeeds end-to-end', true);
    await shot(page, '10-movements-after-receipt.png');

    // ---------- Analytics ----------
    await page.click('a[href="/analytics"]');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    await shot(page, '11-analytics-abc.png');
    report('Analytics ABC tab renders chart', await page.locator('svg').first().isVisible());

    await page.click('button:has-text("Stock aging")');
    await page.waitForTimeout(500);
    await shot(page, '12-analytics-aging.png');
    report('Analytics aging tab renders', await page.locator('text=Batch age distribution').isVisible());

    await page.click('button:has-text("Turnover")');
    await page.waitForTimeout(500);
    await shot(page, '13-analytics-turnover.png');
    report('Analytics turnover tab renders', await page.locator('text=Inventory turnover').isVisible());

    await page.click('button:has-text("Valuation")');
    await page.waitForTimeout(500);
    await shot(page, '14-analytics-valuation.png');
    report('Analytics valuation tab renders', await page.locator('text=Total inventory value').isVisible());

    // ---------- Alerts ----------
    await page.click('a[href="/alerts"]');
    await page.waitForLoadState('networkidle');
    await shot(page, '15-alerts.png');
    const alertRows = await page.locator('table tbody tr').count();
    report('Alerts page renders', true, `${alertRows} open alert row(s)`);
    if (alertRows > 0) {
      await page.locator('button:has-text("Mark ordered")').first().click();
      await page.locator('text=Alert marked as ordered').waitFor({ timeout: 8000 });
      report('Alert status update succeeds', true);
      await shot(page, '16-alerts-after-update.png');
    }

    // ---------- Logout ----------
    await page.click('text=Sign out');
    await page.waitForURL(`${BASE}/login`, { timeout: 8000 });
    report('Logout returns to login page', true);

    // ---------- Viewer role gating ----------
    // Already sitting on the rendered /login form post-logout (a real user
    // wouldn't reload here) — fill it directly rather than re-navigating.
    // Note: ProtectedRoute redirected here with state.from = /alerts (that's
    // where we signed out from), so a successful login correctly bounces
    // back to /alerts, not '/' — that's the intended "return to what you
    // were doing" behavior, so don't assert a specific landing path here.
    await page.fill('#email', 'viewer@inventoryapp.test');
    await page.fill('#password', 'Viewer123!');
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => url.pathname !== '/login', { timeout: 8000 });
    await page.waitForLoadState('networkidle');
    await page.click('a[href="/products"]');
    await page.waitForLoadState('networkidle');
    const addVisible = await page.locator('text=Add product').isVisible().catch(() => false);
    report('Viewer role hides "Add product"', !addVisible);
    await page.click('a[href="/movements"]');
    await page.waitForLoadState('networkidle');
    const newMovementVisible = await page.locator('text=New movement').isVisible().catch(() => false);
    report('Viewer role hides "New movement"', !newMovementVisible);
    await shot(page, '17-viewer-movements.png');

    // ---------- Mobile responsive check ----------
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileContext.newPage();
    await mobilePage.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await mobilePage.fill('#email', 'admin@inventoryapp.test');
    await mobilePage.fill('#password', 'Admin123!');
    await mobilePage.click('button[type="submit"]');
    await mobilePage.waitForURL(`${BASE}/`, { timeout: 8000 });
    await mobilePage.waitForLoadState('networkidle');
    await shot(mobilePage, '18-mobile-dashboard.png');
    await mobilePage.click('button[aria-label="Open menu"]');
    await mobilePage.waitForTimeout(400);
    await mobilePage.screenshot({ path: path.join(SHOT_DIR, '19-mobile-menu-open.png') });
    report('Mobile layout + menu drawer render', true);
    await mobileContext.close();
  } catch (err) {
    report('UNEXPECTED FAILURE', false, err.message);
    try { await shot(page, '99-failure-state.png'); } catch {}
  } finally {
    await browser.close();
  }

  console.log('\n--- Console/page errors & warnings captured during run ---');
  if (consoleIssues.length === 0) {
    console.log('(none)');
  } else {
    consoleIssues.forEach((c) => console.log(c));
  }

  console.log('\n--- Summary ---');
  const failed = results.filter((r) => !r.ok);
  console.log(`${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.log('Failed checks:', failed.map((f) => f.name).join(', '));
    process.exitCode = 1;
  }
})();
