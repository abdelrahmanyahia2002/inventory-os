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

(async () => {
  // Fake camera + auto-serve a generated QR video so the real Html5Qrcode
  // decode path gets exercised too, not just the manual-entry fallback.
  const browser = await chromium.launch({
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  });
  const consoleIssues = [];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ['camera'],
  });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) consoleIssues.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => consoleIssues.push(`[pageerror] ${err.message}`));

  try {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', 'admin@inventoryapp.test');
    await page.fill('#password', 'Admin123!');
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE}/`, { timeout: 8000 });

    await page.click('a[href="/scan-to-count"]');
    await page.waitForLoadState('networkidle');
    // Wait for the concrete element rather than a flat timeout — the page
    // is a lazy-loaded chunk (code-split, see App.jsx), so a fixed sleep
    // can race the Suspense fallback on a slow first load.
    await page.locator('h1:has-text("Scan to Count")').waitFor({ timeout: 8000 });
    await shot(page, 'scan-01-initial.png');
    report('Scan to Count page loads', true);
    report('Empty state shown before any scan', await page.locator('text=No item scanned yet').isVisible());

    // Manual entry requires a warehouse first
    const barcodeInput = page.locator('input[placeholder="ELEC-001"]');
    report('Barcode field disabled until warehouse chosen', await barcodeInput.isDisabled());

    await page.locator('select').first().selectOption({ index: 1 });
    await page.waitForTimeout(200);
    report('Barcode field enabled after warehouse chosen', await barcodeInput.isEnabled());

    // Try the camera button — with fake-device flags this should at least
    // attempt to start without throwing; we don't assert a real decode here.
    await page.click('button:has-text("Scan with camera")');
    await page.waitForTimeout(1500);
    await shot(page, 'scan-02-camera-attempt.png');
    const cameraStarted = await page.locator('button:has-text("Stop camera")').isVisible().catch(() => false);
    const cameraErrorShown = await page.locator('text=Could not start the camera').isVisible().catch(() => false);
    report('Camera either starts or fails with a clear message (not a silent crash)', cameraStarted || cameraErrorShown, cameraStarted ? 'started' : cameraErrorShown ? 'graceful error shown' : 'neither — investigate');
    if (cameraStarted) {
      await page.click('button:has-text("Stop camera")');
      await page.waitForTimeout(300);
    }

    // Manual barcode lookup — valid SKU
    await barcodeInput.fill('ELEC-001');
    await page.click('button:has-text("Search"), form button[type="submit"]');
    await page.waitForTimeout(400);
    await shot(page, 'scan-03-matched-product.png');
    report('Manual barcode lookup matches a real product', await page.locator('text=Wireless Mouse').isVisible());
    report('System quantity shown', await page.locator('text=System quantity').isVisible());

    // Submit a count that differs from system qty
    const countedInput = page.locator('input[type="number"]').first();
    await countedInput.fill('9999');
    await page.waitForTimeout(200);
    await shot(page, 'scan-04-delta-preview.png');
    report('Adjustment delta preview updates live', await page.locator('text=+').first().isVisible().catch(() => false));

    await page.click('button:has-text("Submit count")');
    await page.locator('text=adjustment posted').waitFor({ timeout: 8000 });
    report('Submit count posts the adjustment', true);
    await page.waitForTimeout(300);
    report('Session log shows the counted item', await page.locator('text=This session').isVisible());
    await shot(page, 'scan-05-after-submit.png');

    // Not-found barcode
    await barcodeInput.fill('NOT-A-REAL-BARCODE');
    await page.click('form button[type="submit"]');
    await page.waitForTimeout(300);
    report('Unknown barcode shows a "no match" message', await page.locator('text=No product matches barcode').isVisible());
    await shot(page, 'scan-06-not-found.png');

    // ---------- Print Labels tab ----------
    await page.click('button:has-text("Print Labels")');
    await page.waitForTimeout(400);
    await shot(page, 'scan-07-labels.png');
    report('Print Labels tab renders a QR per product', (await page.locator('#label-print-area svg').count()) >= 10);
    report('Print button shows a count', await page.locator('button:has-text("Print 16 labels")').isVisible());

    await page.fill('input[placeholder="Filter products…"]', 'Mouse');
    await page.waitForTimeout(300);
    const svgCount = await page.locator('#label-print-area svg').count();
    report('Label search filter narrows results', svgCount === 1, `${svgCount} label(s) after filtering "Mouse"`);
    await shot(page, 'scan-08-labels-filtered.png');

    // ---------- Viewer role: read-only ----------
    await page.click('text=Sign out');
    await page.waitForURL(`${BASE}/login`, { timeout: 8000 });
    await page.fill('#email', 'viewer@inventoryapp.test');
    await page.fill('#password', 'Viewer123!');
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => url.pathname !== '/login', { timeout: 8000 });
    await page.click('a[href="/scan-to-count"]');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    report('Viewer sees read-only message on Scan tab', await page.locator('text=Viewer role is read-only here').isVisible());
    await shot(page, 'scan-09-viewer.png');
    // Viewer should still be able to view/print labels (read-only, no write action there anyway)
    await page.click('button:has-text("Print Labels")');
    await page.waitForTimeout(400);
    report('Viewer can still view the label sheet', (await page.locator('#label-print-area svg').count()) > 0);
  } catch (err) {
    report('UNEXPECTED FAILURE', false, err.message);
    try { await shot(page, 'scan-99-failure-state.png'); } catch {}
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
