const pool = require('../config/db');

// GET /api/products
async function listProducts(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, s.name AS supplier_name,
              COALESCE(SUM(sl.quantity), 0) AS total_stock
       FROM products p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN stock_levels sl ON sl.product_id = p.id
       GROUP BY p.id
       ORDER BY p.name`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/products/:id
async function getProduct(req, res) {
  try {
    const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// POST /api/products
async function createProduct(req, res) {
  const { sku, name, category, unit_of_measure, barcode, min_stock, max_stock, cost_price, sale_price, supplier_id } = req.body;
  try {
    const [result] = await pool.query(
      `INSERT INTO products (sku, name, category, unit_of_measure, barcode, min_stock, max_stock, cost_price, sale_price, supplier_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [sku, name, category, unit_of_measure || 'pcs', barcode, min_stock || 0, max_stock || 0, cost_price || 0, sale_price || 0, supplier_id || null]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// PUT /api/products/:id
async function updateProduct(req, res) {
  const { name, category, unit_of_measure, barcode, min_stock, max_stock, cost_price, sale_price, supplier_id } = req.body;
  try {
    await pool.query(
      `UPDATE products SET name=?, category=?, unit_of_measure=?, barcode=?, min_stock=?, max_stock=?, cost_price=?, sale_price=?, supplier_id=?
       WHERE id=?`,
      [name, category, unit_of_measure, barcode, min_stock, max_stock, cost_price, sale_price, supplier_id, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// DELETE /api/products/:id
async function deleteProduct(req, res) {
  try {
    await pool.query('DELETE FROM products WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { listProducts, getProduct, createProduct, updateProduct, deleteProduct };
