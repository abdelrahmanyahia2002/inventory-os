const pool = require('../config/db');
const { receiveStock, issueStockFIFO, transferStock, adjustStockCount } = require('../services/stock.service');

// POST /api/movements/receipt
// Body: { product_id, warehouse_id, quantity, unit_cost, batch_number, expiry_date, reference_doc }
async function goodsReceipt(req, res) {
  const { product_id, warehouse_id, quantity, unit_cost, batch_number, expiry_date, reference_doc } = req.body;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const { batchId } = await receiveStock(conn, {
      productId: product_id,
      warehouseId: warehouse_id,
      quantity,
      unitCost: unit_cost,
      batchNumber: batch_number,
      expiryDate: expiry_date,
      referenceDoc: reference_doc,
      performedBy: req.user?.id || null,
    });

    await conn.commit();
    res.status(201).json({ success: true, batch_id: batchId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
}

// POST /api/movements/issue
// Body: { product_id, warehouse_id, quantity, reference_doc }
// Uses FIFO: consumes oldest batches first
async function goodsIssue(req, res) {
  const { product_id, warehouse_id, quantity, reference_doc } = req.body;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const { remainingStock } = await issueStockFIFO(conn, {
      productId: product_id,
      warehouseId: warehouse_id,
      quantity,
      referenceDoc: reference_doc,
      performedBy: req.user?.id || null,
    });

    await conn.commit();
    res.status(201).json({ success: true, remaining_stock: remainingStock });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
}

// POST /api/movements/transfer
// Body: { product_id, from_warehouse_id, to_warehouse_id, quantity, reference_doc }
async function stockTransfer(req, res) {
  const { product_id, from_warehouse_id, to_warehouse_id, quantity, reference_doc } = req.body;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await transferStock(conn, {
      productId: product_id,
      fromWarehouseId: from_warehouse_id,
      toWarehouseId: to_warehouse_id,
      quantity,
      referenceDoc: reference_doc,
      performedBy: req.user?.id || null,
    });

    await conn.commit();
    res.status(201).json({ success: true });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
}

// POST /api/movements/adjustment
// Body: { product_id, warehouse_id, counted_quantity, reference_doc }
// Cycle-count reconciliation, typically from the barcode/QR Scan-to-Count
// flow: posts the difference between counted_quantity and the current
// system quantity as an 'adjustment' movement (no-op if they already match).
async function stockAdjustment(req, res) {
  const { product_id, warehouse_id, counted_quantity, reference_doc } = req.body;
  if (counted_quantity == null || Number(counted_quantity) < 0) {
    return res.status(400).json({ error: 'counted_quantity must be a non-negative number' });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const { delta, remainingStock } = await adjustStockCount(conn, {
      productId: product_id,
      warehouseId: warehouse_id,
      countedQuantity: Number(counted_quantity),
      referenceDoc: reference_doc || 'Cycle count (scanned)',
      performedBy: req.user?.id || null,
    });

    await conn.commit();
    res.status(201).json({ success: true, delta, remaining_stock: remainingStock });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
}

// GET /api/movements?product_id=&warehouse_id=&movement_type=
async function listMovements(req, res) {
  const { product_id, warehouse_id, movement_type } = req.query;
  try {
    let query = `SELECT m.*, p.name AS product_name, p.sku,
                        u.name AS performed_by_name,
                        wf.name AS warehouse_from_name,
                        wt.name AS warehouse_to_name
                 FROM stock_movements m
                 JOIN products p ON p.id = m.product_id
                 LEFT JOIN users u ON u.id = m.performed_by
                 LEFT JOIN warehouses wf ON wf.id = m.warehouse_from_id
                 LEFT JOIN warehouses wt ON wt.id = m.warehouse_to_id
                 WHERE 1=1`;
    const params = [];
    if (product_id) { query += ' AND m.product_id = ?'; params.push(product_id); }
    if (warehouse_id) { query += ' AND (m.warehouse_from_id = ? OR m.warehouse_to_id = ?)'; params.push(warehouse_id, warehouse_id); }
    if (movement_type) { query += ' AND m.movement_type = ?'; params.push(movement_type); }
    query += ' ORDER BY m.created_at DESC LIMIT 200';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { goodsReceipt, goodsIssue, stockTransfer, stockAdjustment, listMovements };
