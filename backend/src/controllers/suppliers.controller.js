const pool = require('../config/db');

// GET /api/suppliers
async function listSuppliers(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT s.*,
              COUNT(p.id) AS product_count
       FROM suppliers s
       LEFT JOIN products p ON p.supplier_id = s.id
       GROUP BY s.id
       ORDER BY s.name`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/suppliers/:id
async function getSupplier(req, res) {
  try {
    const [rows] = await pool.query('SELECT * FROM suppliers WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// POST /api/suppliers
async function createSupplier(req, res) {
  const { name, contact_email, phone, lead_time_days } = req.body;
  try {
    const [result] = await pool.query(
      'INSERT INTO suppliers (name, contact_email, phone, lead_time_days) VALUES (?, ?, ?, ?)',
      [name, contact_email || null, phone || null, lead_time_days || 7]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// PUT /api/suppliers/:id
async function updateSupplier(req, res) {
  const { name, contact_email, phone, lead_time_days } = req.body;
  try {
    await pool.query(
      'UPDATE suppliers SET name=?, contact_email=?, phone=?, lead_time_days=? WHERE id=?',
      [name, contact_email, phone, lead_time_days, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// DELETE /api/suppliers/:id
async function deleteSupplier(req, res) {
  try {
    await pool.query('DELETE FROM suppliers WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { listSuppliers, getSupplier, createSupplier, updateSupplier, deleteSupplier };
