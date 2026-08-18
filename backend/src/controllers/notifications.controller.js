const pool = require('../config/db');
const { sendAlertsDigest } = require('../services/email.service');

// POST /api/notifications/send-digest
// Body: { to? }  — defaults to the requesting admin's own email if omitted.
// Sends the open-alerts + upcoming-expiries digest immediately (on demand,
// separate from any scheduled/cron sending — see scripts/send-digest.js).
async function sendDigest(req, res) {
  try {
    let to = req.body?.to;
    if (!to) {
      const [rows] = await pool.query('SELECT email FROM users WHERE id = ?', [req.user.id]);
      to = rows[0]?.email;
    }
    if (!to) return res.status(400).json({ error: 'No recipient email address available' });

    const result = await sendAlertsDigest(to);
    res.json({ success: true, to, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { sendDigest };
