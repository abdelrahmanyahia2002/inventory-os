const pool = require('../config/db');

// GET /api/alerts?status=open
// Reorder alerts, auto-created by the goods-issue flow when stock drops to/below min_stock.
async function listAlerts(req, res) {
  const { status } = req.query;
  try {
    let query = `
      SELECT ra.id, ra.status, ra.triggered_at,
             p.id AS product_id, p.sku, p.name AS product_name, p.min_stock,
             w.id AS warehouse_id, w.name AS warehouse_name,
             COALESCE(sl.quantity, 0) AS current_quantity
      FROM reorder_alerts ra
      JOIN products p ON p.id = ra.product_id
      JOIN warehouses w ON w.id = ra.warehouse_id
      LEFT JOIN stock_levels sl ON sl.product_id = ra.product_id AND sl.warehouse_id = ra.warehouse_id
      WHERE 1=1
    `;
    const params = [];
    if (status) { query += ' AND ra.status = ?'; params.push(status); }
    query += ' ORDER BY ra.triggered_at DESC';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// PATCH /api/alerts/:id   Body: { status: 'open' | 'ordered' | 'dismissed' }
async function updateAlertStatus(req, res) {
  const { status } = req.body;
  const allowed = ['open', 'ordered', 'dismissed'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${allowed.join(', ')}` });
  }
  try {
    await pool.query('UPDATE reorder_alerts SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { listAlerts, updateAlertStatus };
