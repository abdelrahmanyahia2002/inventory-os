const pool = require('../config/db');
const { receiveStock } = require('../services/stock.service');

// GET /api/purchase-orders?status=&supplier_id=
async function listPurchaseOrders(req, res) {
  const { status, supplier_id } = req.query;
  try {
    let query = `
      SELECT po.id, po.status, po.order_date, po.expected_date,
             s.id AS supplier_id, s.name AS supplier_name,
             w.id AS warehouse_id, w.name AS warehouse_name,
             u.name AS created_by_name,
             COUNT(poi.id) AS item_count,
             COALESCE(SUM(poi.quantity * poi.unit_cost), 0) AS total_value
      FROM purchase_orders po
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN warehouses w ON w.id = po.warehouse_id
      LEFT JOIN users u ON u.id = po.created_by
      LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
      WHERE 1=1
    `;
    const params = [];
    if (status) { query += ' AND po.status = ?'; params.push(status); }
    if (supplier_id) { query += ' AND po.supplier_id = ?'; params.push(supplier_id); }
    query += ' GROUP BY po.id ORDER BY po.order_date DESC, po.id DESC';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/purchase-orders/:id
async function getPurchaseOrder(req, res) {
  try {
    const [poRows] = await pool.query(
      `SELECT po.*, s.name AS supplier_name, w.name AS warehouse_name, u.name AS created_by_name
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       JOIN warehouses w ON w.id = po.warehouse_id
       LEFT JOIN users u ON u.id = po.created_by
       WHERE po.id = ?`,
      [req.params.id]
    );
    if (poRows.length === 0) return res.status(404).json({ error: 'Purchase order not found' });

    const [items] = await pool.query(
      `SELECT poi.*, p.sku, p.name AS product_name, p.unit_of_measure
       FROM purchase_order_items poi
       JOIN products p ON p.id = poi.product_id
       WHERE poi.purchase_order_id = ?`,
      [req.params.id]
    );

    res.json({ ...poRows[0], items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// POST /api/purchase-orders
// Body: { supplier_id, warehouse_id, expected_date, items: [{ product_id, quantity, unit_cost }] }
async function createPurchaseOrder(req, res) {
  const { supplier_id, warehouse_id, expected_date, items } = req.body;
  if (!supplier_id || !warehouse_id) {
    return res.status(400).json({ error: 'supplier_id and warehouse_id are required' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one line item is required' });
  }
  for (const item of items) {
    if (!item.product_id || !item.quantity || item.quantity <= 0 || item.unit_cost == null || item.unit_cost < 0) {
      return res.status(400).json({ error: 'Each item needs product_id, a positive quantity, and a non-negative unit_cost' });
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [poResult] = await conn.query(
      `INSERT INTO purchase_orders (supplier_id, warehouse_id, status, expected_date, created_by)
       VALUES (?, ?, 'draft', ?, ?)`,
      [supplier_id, warehouse_id, expected_date || null, req.user?.id || null]
    );
    const poId = poResult.insertId;

    for (const item of items) {
      await conn.query(
        `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, unit_cost) VALUES (?, ?, ?, ?)`,
        [poId, item.product_id, item.quantity, item.unit_cost]
      );
    }

    await conn.commit();
    res.status(201).json({ success: true, id: poId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
}

// PATCH /api/purchase-orders/:id/approve
async function approvePurchaseOrder(req, res) {
  try {
    const [rows] = await pool.query('SELECT status FROM purchase_orders WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Purchase order not found' });
    if (rows[0].status !== 'draft') {
      return res.status(400).json({ error: `Cannot approve a purchase order in '${rows[0].status}' status` });
    }
    await pool.query(`UPDATE purchase_orders SET status = 'approved' WHERE id = ?`, [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// PATCH /api/purchase-orders/:id/cancel
async function cancelPurchaseOrder(req, res) {
  try {
    const [rows] = await pool.query('SELECT status FROM purchase_orders WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Purchase order not found' });
    if (!['draft', 'approved'].includes(rows[0].status)) {
      return res.status(400).json({ error: `Cannot cancel a purchase order in '${rows[0].status}' status` });
    }
    await pool.query(`UPDATE purchase_orders SET status = 'cancelled' WHERE id = ?`, [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// POST /api/purchase-orders/:id/receive
// Books every line item into stock (creates a batch + 'receipt' movement per
// item, via the shared stock service) in a single transaction, then marks
// the PO 'received'. All-or-nothing: if any item fails, nothing is booked.
async function receivePurchaseOrder(req, res) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [poRows] = await conn.query('SELECT * FROM purchase_orders WHERE id = ? FOR UPDATE', [req.params.id]);
    if (poRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Purchase order not found' });
    }
    const po = poRows[0];
    if (po.status !== 'approved') {
      await conn.rollback();
      return res.status(400).json({ error: `Cannot receive a purchase order in '${po.status}' status — approve it first` });
    }

    const [items] = await conn.query('SELECT * FROM purchase_order_items WHERE purchase_order_id = ?', [req.params.id]);
    if (items.length === 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Purchase order has no line items' });
    }

    for (const item of items) {
      await receiveStock(conn, {
        productId: item.product_id,
        warehouseId: po.warehouse_id,
        quantity: item.quantity,
        unitCost: item.unit_cost,
        batchNumber: `PO${po.id}-${item.id}`,
        referenceDoc: `PO-${po.id}`,
        performedBy: req.user?.id || null,
      });
    }

    await conn.query(`UPDATE purchase_orders SET status = 'received' WHERE id = ?`, [po.id]);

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
  listPurchaseOrders,
  getPurchaseOrder,
  createPurchaseOrder,
  approvePurchaseOrder,
  cancelPurchaseOrder,
  receivePurchaseOrder,
};
