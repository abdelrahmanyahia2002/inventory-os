const pool = require('../config/db');

// GET /api/stock?warehouse_id=&product_id=&low_stock=true
// Per-warehouse stock levels, joined with product + warehouse details.
// This is the read model behind the frontend's "per-warehouse stock view".
async function listStock(req, res) {
  const { warehouse_id, product_id, low_stock } = req.query;
  try {
    let query = `
      SELECT sl.id, sl.product_id, sl.warehouse_id, sl.quantity, sl.updated_at,
             p.sku, p.name AS product_name, p.category, p.unit_of_measure,
             p.min_stock, p.max_stock,
             w.name AS warehouse_name
      FROM stock_levels sl
      JOIN products p ON p.id = sl.product_id
      JOIN warehouses w ON w.id = sl.warehouse_id
      WHERE 1=1
    `;
    const params = [];
    if (warehouse_id) { query += ' AND sl.warehouse_id = ?'; params.push(warehouse_id); }
    if (product_id) { query += ' AND sl.product_id = ?'; params.push(product_id); }
    if (low_stock === 'true') { query += ' AND sl.quantity <= p.min_stock'; }
    query += ' ORDER BY w.name, p.name';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { listStock };
