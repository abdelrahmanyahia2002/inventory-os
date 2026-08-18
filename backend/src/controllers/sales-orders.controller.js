const pool = require('../config/db');
const { issueStockFIFO } = require('../services/stock.service');

// GET /api/sales-orders?status=&warehouse_id=
async function listSalesOrders(req, res) {
  const { status, warehouse_id } = req.query;
  try {
    let query = `
      SELECT so.id, so.customer_name, so.status, so.order_date,
             w.id AS warehouse_id, w.name AS warehouse_name,
             u.name AS created_by_name,
             COUNT(soi.id) AS item_count,
             COALESCE(SUM(soi.quantity * soi.unit_price), 0) AS total_value
      FROM sales_orders so
      JOIN warehouses w ON w.id = so.warehouse_id
      LEFT JOIN users u ON u.id = so.created_by
      LEFT JOIN sales_order_items soi ON soi.sales_order_id = so.id
      WHERE 1=1
    `;
    const params = [];
    if (status) { query += ' AND so.status = ?'; params.push(status); }
    if (warehouse_id) { query += ' AND so.warehouse_id = ?'; params.push(warehouse_id); }
    query += ' GROUP BY so.id ORDER BY so.order_date DESC, so.id DESC';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/sales-orders/:id
async function getSalesOrder(req, res) {
  try {
    const [soRows] = await pool.query(
      `SELECT so.*, w.name AS warehouse_name, u.name AS created_by_name
       FROM sales_orders so
       JOIN warehouses w ON w.id = so.warehouse_id
       LEFT JOIN users u ON u.id = so.created_by
       WHERE so.id = ?`,
      [req.params.id]
    );
    if (soRows.length === 0) return res.status(404).json({ error: 'Sales order not found' });

    const [items] = await pool.query(
      `SELECT soi.*, p.sku, p.name AS product_name, p.unit_of_measure
       FROM sales_order_items soi
       JOIN products p ON p.id = soi.product_id
       WHERE soi.sales_order_id = ?`,
      [req.params.id]
    );

    res.json({ ...soRows[0], items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// POST /api/sales-orders
// Body: { customer_name, warehouse_id, items: [{ product_id, quantity, unit_price }] }
async function createSalesOrder(req, res) {
  const { customer_name, warehouse_id, items } = req.body;
  if (!customer_name || !warehouse_id) {
    return res.status(400).json({ error: 'customer_name and warehouse_id are required' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one line item is required' });
  }
  for (const item of items) {
    if (!item.product_id || !item.quantity || item.quantity <= 0 || item.unit_price == null || item.unit_price < 0) {
      return res.status(400).json({ error: 'Each item needs product_id, a positive quantity, and a non-negative unit_price' });
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [soResult] = await conn.query(
      `INSERT INTO sales_orders (customer_name, warehouse_id, status, created_by)
       VALUES (?, ?, 'draft', ?)`,
      [customer_name, warehouse_id, req.user?.id || null]
    );
    const soId = soResult.insertId;

    for (const item of items) {
      await conn.query(
        `INSERT INTO sales_order_items (sales_order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)`,
        [soId, item.product_id, item.quantity, item.unit_price]
      );
    }

    await conn.commit();
    res.status(201).json({ success: true, id: soId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
}

// PATCH /api/sales-orders/:id/confirm
async function confirmSalesOrder(req, res) {
  try {
    const [rows] = await pool.query('SELECT status FROM sales_orders WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Sales order not found' });
    if (rows[0].status !== 'draft') {
      return res.status(400).json({ error: `Cannot confirm a sales order in '${rows[0].status}' status` });
    }
    await pool.query(`UPDATE sales_orders SET status = 'confirmed' WHERE id = ?`, [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// PATCH /api/sales-orders/:id/cancel
async function cancelSalesOrder(req, res) {
  try {
    const [rows] = await pool.query('SELECT status FROM sales_orders WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Sales order not found' });
    if (!['draft', 'confirmed'].includes(rows[0].status)) {
      return res.status(400).json({ error: `Cannot cancel a sales order in '${rows[0].status}' status` });
    }
    await pool.query(`UPDATE sales_orders SET status = 'cancelled' WHERE id = ?`, [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// POST /api/sales-orders/:id/fulfill
// Issues every line item FIFO (via the shared stock service) in a single
// transaction, then marks the SO 'fulfilled'. All-or-nothing: if any item
// has insufficient stock, the whole fulfillment is rolled back — so a sales
// order is never left half-shipped.
async function fulfillSalesOrder(req, res) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [soRows] = await conn.query('SELECT * FROM sales_orders WHERE id = ? FOR UPDATE', [req.params.id]);
    if (soRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Sales order not found' });
    }
    const so = soRows[0];
    if (so.status !== 'confirmed') {
      await conn.rollback();
      return res.status(400).json({ error: `Cannot fulfill a sales order in '${so.status}' status — confirm it first` });
    }

    const [items] = await conn.query('SELECT * FROM sales_order_items WHERE sales_order_id = ?', [req.params.id]);
    if (items.length === 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Sales order has no line items' });
    }

    for (const item of items) {
      await issueStockFIFO(conn, {
        productId: item.product_id,
        warehouseId: so.warehouse_id,
        quantity: item.quantity,
        referenceDoc: `SO-${so.id}`,
        performedBy: req.user?.id || null,
      });
    }

    await conn.query(`UPDATE sales_orders SET status = 'fulfilled' WHERE id = ?`, [so.id]);

    await conn.commit();
    res.json({ success: true });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
}

module.exports = {
  listSalesOrders,
  getSalesOrder,
  createSalesOrder,
  confirmSalesOrder,
  cancelSalesOrder,
  fulfillSalesOrder,
};
