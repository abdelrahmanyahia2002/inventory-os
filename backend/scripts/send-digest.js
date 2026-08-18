/**
 * Standalone digest sender — run this on a schedule (cron, a hosting
 * platform's scheduled-job feature, etc.) to email the open-alerts +
 * upcoming-expiries digest without going through the API/UI.
 *
 * Usage:
 *   node scripts/send-digest.js you@example.com
 *
 * Exits 0 on success, 1 on failure (so cron/CI can alert on a bad run).
 * Reuses the exact same email.service.js the in-app "Send test digest"
 * button calls — one code path for both triggers.
 *
 * Example crontab entry (every day at 7am server time):
 *   0 7 * * *  cd /path/to/backend && /usr/bin/node scripts/send-digest.js ops@example.com >> /var/log/inventory-digest.log 2>&1
 */
require('dotenv').config();
const pool = require('../src/config/db');
const { sendAlertsDigest } = require('../src/services/email.service');

async function run() {
  const to = process.argv[2];
  if (!to) {
    console.error('Usage: node scripts/send-digest.js <recipient-email>');
    process.exitCode = 1;
    return;
  }

  try {
    const result = await sendAlertsDigest(to);
    console.log(`Digest sent to ${to}: ${result.alertCount} open alert(s), ${result.expiringCount} expiring batch(es).`);
    if (result.previewUrl) {
      console.log(`No SMTP_* configured — this went to a disposable test inbox. Preview: ${result.previewUrl}`);
    }
  } catch (err) {
    console.error('Failed to send digest:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

run();
