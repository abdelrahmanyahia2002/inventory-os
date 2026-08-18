/**
 * Email notifications: a daily-digest style email listing open reorder
 * alerts and batches expiring within the next 30 days.
 *
 * Transport resolution:
 *   - If SMTP_HOST/SMTP_USER/SMTP_PASS are set in .env, mail is sent through
 *     that real SMTP server (e.g. Gmail, SendGrid, Mailgun, your host's
 *     SMTP relay).
 *   - Otherwise, a free, disposable Ethereal (https://ethereal.email) test
 *     inbox is created automatically on first send. Nothing is actually
 *     delivered — nodemailer instead returns a preview URL where the
 *     rendered email can be viewed in a browser. This keeps the send path
 *     fully real and testable without ever needing real credentials.
 */
const nodemailer = require('nodemailer');
const pool = require('../config/db');

let cachedTransporter = null;
let cachedIsEthereal = false;

async function getTransporter() {
  if (cachedTransporter) return { transporter: cachedTransporter, isEthereal: cachedIsEthereal };

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    cachedTransporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    cachedIsEthereal = false;
  } else {
    let testAccount;
    try {
      testAccount = await nodemailer.createTestAccount();
    } catch (err) {
      throw new Error(
        'No SMTP_* configured and could not reach Ethereal to create a test inbox ' +
        '(needs outbound network access to ethereal.email) — set SMTP_HOST/SMTP_PORT/' +
        'SMTP_USER/SMTP_PASS in .env to send through a real mailbox instead. ' +
        `Underlying error: ${err.message}`
      );
    }
    cachedTransporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    cachedIsEthereal = true;
  }
  return { transporter: cachedTransporter, isEthereal: cachedIsEthereal };
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

async function fetchDigestData() {
  const [openAlerts] = await pool.query(`
    SELECT ra.id, p.sku, p.name AS product_name, w.name AS warehouse_name,
           COALESCE(sl.quantity, 0) AS current_quantity, p.min_stock, ra.triggered_at
    FROM reorder_alerts ra
    JOIN products p ON p.id = ra.product_id
    JOIN warehouses w ON w.id = ra.warehouse_id
    LEFT JOIN stock_levels sl ON sl.product_id = ra.product_id AND sl.warehouse_id = ra.warehouse_id
    WHERE ra.status = 'open'
    ORDER BY ra.triggered_at DESC
  `);

  // Split into "already expired" (still sitting in stock — needs write-off)
  // and "expiring soon" (future, within 30 days — needs to be moved/sold).
  // A single "<= now+30d" filter would silently include already-expired
  // batches under an "upcoming" heading, which is wrong and — since demo
  // batches span a wide range of ages — would also hide them from the
  // digest entirely, even though they're the more urgent of the two.
  const [expiredBatches] = await pool.query(`
    SELECT b.id, p.sku, p.name AS product_name, w.name AS warehouse_name,
           b.quantity_remaining, b.expiry_date, DATEDIFF(CURDATE(), b.expiry_date) AS days_overdue
    FROM batches b
    JOIN products p ON p.id = b.product_id
    JOIN warehouses w ON w.id = b.warehouse_id
    WHERE b.expiry_date IS NOT NULL
      AND b.quantity_remaining > 0
      AND b.expiry_date < CURDATE()
    ORDER BY b.expiry_date ASC
  `);

  const [expiringBatches] = await pool.query(`
    SELECT b.id, p.sku, p.name AS product_name, w.name AS warehouse_name,
           b.quantity_remaining, b.expiry_date, DATEDIFF(b.expiry_date, CURDATE()) AS days_until_expiry
    FROM batches b
    JOIN products p ON p.id = b.product_id
    JOIN warehouses w ON w.id = b.warehouse_id
    WHERE b.expiry_date IS NOT NULL
      AND b.quantity_remaining > 0
      AND b.expiry_date >= CURDATE()
      AND b.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
    ORDER BY b.expiry_date ASC
  `);

  return { openAlerts, expiredBatches, expiringBatches };
}

function buildDigestHtml({ openAlerts, expiredBatches, expiringBatches }) {
  const alertRows = openAlerts.length
    ? openAlerts.map((a) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${escapeHtml(a.product_name)}<br><span style="color:#6b7280;font-size:12px;">${escapeHtml(a.sku)}</span></td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${escapeHtml(a.warehouse_name)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;color:#b42318;font-weight:600;">${a.current_quantity}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;color:#6b7280;">${a.min_stock}</td>
        </tr>`).join('')
    : `<tr><td colspan="4" style="padding:12px;color:#6b7280;">No open reorder alerts — stock is healthy.</td></tr>`;

  const expiredRows = expiredBatches.length
    ? expiredBatches.map((b) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${escapeHtml(b.product_name)}<br><span style="color:#6b7280;font-size:12px;">${escapeHtml(b.sku)}</span></td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${escapeHtml(b.warehouse_name)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${b.quantity_remaining}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;color:#b42318;font-weight:600;">${b.days_overdue} day(s) ago</td>
        </tr>`).join('')
    : `<tr><td colspan="4" style="padding:12px;color:#6b7280;">No expired stock sitting in inventory.</td></tr>`;

  const expiryRows = expiringBatches.length
    ? expiringBatches.map((b) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${escapeHtml(b.product_name)}<br><span style="color:#6b7280;font-size:12px;">${escapeHtml(b.sku)}</span></td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${escapeHtml(b.warehouse_name)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${b.quantity_remaining}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;color:${b.days_until_expiry <= 7 ? '#b42318' : '#a15c07'};font-weight:600;">${b.days_until_expiry} day(s)</td>
        </tr>`).join('')
    : `<tr><td colspan="4" style="padding:12px;color:#6b7280;">No batches expiring in the next 30 days.</td></tr>`;

  return `
  <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;margin:0 auto;color:#111827;">
    <div style="background:#2a78d6;padding:20px 24px;border-radius:12px 12px 0 0;">
      <h1 style="color:#fff;font-size:18px;margin:0;">Inventory OS — Daily Digest</h1>
      <p style="color:#dbeafe;font-size:13px;margin:4px 0 0;">${new Date().toDateString()}</p>
    </div>
    <div style="border:1px solid #e5e7eb;border-top:none;padding:20px 24px;border-radius:0 0 12px 12px;">
      <h2 style="font-size:14px;margin:0 0 10px;">Open reorder alerts (${openAlerts.length})</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
        <thead><tr style="text-align:left;color:#6b7280;font-size:11px;text-transform:uppercase;">
          <th style="padding:6px 12px;">Product</th><th style="padding:6px 12px;">Warehouse</th>
          <th style="padding:6px 12px;text-align:right;">On hand</th><th style="padding:6px 12px;text-align:right;">Min</th>
        </tr></thead>
        <tbody>${alertRows}</tbody>
      </table>

      <h2 style="font-size:14px;margin:0 0 10px;">Already expired, still in stock (${expiredBatches.length})</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
        <thead><tr style="text-align:left;color:#6b7280;font-size:11px;text-transform:uppercase;">
          <th style="padding:6px 12px;">Product</th><th style="padding:6px 12px;">Warehouse</th>
          <th style="padding:6px 12px;text-align:right;">Qty left</th><th style="padding:6px 12px;text-align:right;">Expired</th>
        </tr></thead>
        <tbody>${expiredRows}</tbody>
      </table>

      <h2 style="font-size:14px;margin:0 0 10px;">Expiring within 30 days (${expiringBatches.length})</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead><tr style="text-align:left;color:#6b7280;font-size:11px;text-transform:uppercase;">
          <th style="padding:6px 12px;">Product</th><th style="padding:6px 12px;">Warehouse</th>
          <th style="padding:6px 12px;text-align:right;">Qty left</th><th style="padding:6px 12px;text-align:right;">Expires in</th>
        </tr></thead>
        <tbody>${expiryRows}</tbody>
      </table>
      <p style="color:#9ca3af;font-size:11px;margin-top:20px;">Sent by Inventory OS. Configure SMTP_* env vars to send from a real mailbox instead of a disposable test inbox.</p>
    </div>
  </div>`;
}

// Sends the digest and returns { messageId, previewUrl?, alertCount, expiredCount, expiringCount }.
// previewUrl is only present when falling back to the Ethereal test transport.
async function sendAlertsDigest(toEmail) {
  if (!toEmail) throw new Error('A recipient email address is required');

  const { transporter, isEthereal } = await getTransporter();
  const digestData = await fetchDigestData();
  const html = buildDigestHtml(digestData);

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || '"Inventory OS" <inventory-os@example.com>',
    to: toEmail,
    subject: `Inventory OS digest — ${digestData.openAlerts.length} open alert(s), ${digestData.expiredBatches.length} expired, ${digestData.expiringBatches.length} expiring soon`,
    html,
  });

  return {
    messageId: info.messageId,
    previewUrl: isEthereal ? nodemailer.getTestMessageUrl(info) || undefined : undefined,
    alertCount: digestData.openAlerts.length,
    expiredCount: digestData.expiredBatches.length,
    expiringCount: digestData.expiringBatches.length,
  };
}

module.exports = { sendAlertsDigest, fetchDigestData, buildDigestHtml };
