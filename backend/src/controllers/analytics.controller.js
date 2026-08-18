const pool = require('../config/db');

// GET /api/analytics/abc
// Classifies products into A/B/C bands by their share of total inventory value
async function abcAnalysis(req, res) {
  try {
    const [rows] = await pool.query(`
      SELECT p.id, p.sku, p.name,
             COALESCE(SUM(sl.quantity), 0) AS total_qty,
             COALESCE(SUM(sl.quantity), 0) * p.cost_price AS stock_value
      FROM products p
      LEFT JOIN stock_levels sl ON sl.product_id = p.id
      GROUP BY p.id
      ORDER BY stock_value DESC
    `);

    const totalValue = rows.reduce((sum, r) => sum + Number(r.stock_value), 0) || 1;
    let cumulative = 0;
    const classified = rows.map((r) => {
      cumulative += Number(r.stock_value);
      const cumulativePct = (cumulative / totalValue) * 100;
      let band = 'C';
      if (cumulativePct <= 80) band = 'A';
      else if (cumulativePct <= 95) band = 'B';
      return { ...r, cumulative_pct: Number(cumulativePct.toFixed(2)), band };
    });

    res.json(classified);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/analytics/aging
// Flags batches by how long they've sat in stock
async function stockAging(req, res) {
  try {
    const [rows] = await pool.query(`
      SELECT b.id AS batch_id, p.sku, p.name, w.name AS warehouse_name,
             b.quantity_remaining, b.received_date, b.expiry_date,
             DATEDIFF(CURDATE(), b.received_date) AS age_days,
             CASE
               WHEN DATEDIFF(CURDATE(), b.received_date) > 180 THEN 'dead_stock'
               WHEN DATEDIFF(CURDATE(), b.received_date) > 90 THEN 'slow_moving'
               ELSE 'active'
             END AS aging_bucket
      FROM batches b
      JOIN products p ON p.id = b.product_id
      JOIN warehouses w ON w.id = b.warehouse_id
      WHERE b.quantity_remaining > 0
      ORDER BY age_days DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/analytics/turnover?days=90
// Inventory turnover ratio = quantity issued in period / average stock in period
async function turnoverRatio(req, res) {
  const days = Number(req.query.days) || 90;
  try {
    const [rows] = await pool.query(`
      SELECT p.id, p.sku, p.name,
             COALESCE(SUM(CASE WHEN m.movement_type = 'issue' AND m.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
                          THEN m.quantity ELSE 0 END), 0) AS units_issued,
             COALESCE(AVG(sl.quantity), 0) AS avg_stock
      FROM products p
      LEFT JOIN stock_movements m ON m.product_id = p.id
      LEFT JOIN stock_levels sl ON sl.product_id = p.id
      GROUP BY p.id
    `, [days]);

    const withRatio = rows.map((r) => ({
      ...r,
      turnover_ratio: r.avg_stock > 0 ? Number((r.units_issued / r.avg_stock).toFixed(2)) : 0
    }));

    res.json(withRatio);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/analytics/valuation
// Current inventory value based on remaining batch quantities (FIFO cost layers)
async function inventoryValuation(req, res) {
  try {
    const [rows] = await pool.query(`
      SELECT p.sku, p.name, w.name AS warehouse_name,
             SUM(b.quantity_remaining) AS quantity,
             SUM(b.quantity_remaining * b.unit_cost) AS total_value
      FROM batches b
      JOIN products p ON p.id = b.product_id
      JOIN warehouses w ON w.id = b.warehouse_id
      WHERE b.quantity_remaining > 0
      GROUP BY p.id, w.id
      ORDER BY total_value DESC
    `);
    const grandTotal = rows.reduce((sum, r) => sum + Number(r.total_value), 0);
    res.json({ lines: rows, grand_total: grandTotal });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { abcAnalysis, stockAging, turnoverRatio, inventoryValuation };
