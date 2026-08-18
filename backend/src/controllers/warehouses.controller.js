const pool = require('../config/db');

// GET /api/warehouses
async function listWarehouses(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT w.*,
              COALESCE(SUM(sl.quantity), 0) AS total_stock
       FROM warehouses w
       LEFT JOIN stock_levels sl ON sl.warehouse_id = w.id
       GROUP BY w.id
       ORDER BY w.name`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/warehouses/:id
async function getWarehouse(req, res) {
  try {
    const [rows] = await pool.query('SELECT * FROM warehouses WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Warehouse not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// POST /api/warehouses
async function createWarehouse(req, res) {
  const { name, location } = req.body;
  try {
    const [result] = await pool.query(
      'INSERT INTO warehouses (name, location) VALUES (?, ?)',
      [name, location || null]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// PUT /api/warehouses/:id
async function updateWarehouse(req, res) {
  const { name, location } = req.body;
  try {
    await pool.query('UPDATE warehouses SET name=?, location=? WHERE id=?', [name, location, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// DELETE /api/warehouses/:id
async function deleteWarehouse(req, res) {
  try {
    await pool.query('DELETE FROM warehouses WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { listWarehouses, getWarehouse, createWarehouse, updateWarehouse, deleteWarehouse };
