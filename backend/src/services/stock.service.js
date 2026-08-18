/**
 * Shared stock-mutation logic.
 *
 * Every code path that changes on-hand quantity (goods receipt, goods issue,
 * inter-warehouse transfer, and — new — purchase-order receiving and
 * sales-order fulfillment) funnels through these functions so that:
 *   - stock_levels, batches, and stock_movements can never drift out of sync
 *   - FIFO batch consumption logic exists in exactly one place
 *   - the reorder-alert check always fires on every issue, regardless of
 *     which caller triggered it
 *
 * All functions take an already-open transactional connection (`conn`,
 * i.e. the result of `pool.getConnection()` with `beginTransaction()`
 * already called) — callers own the transaction boundary so that, e.g., a
 * purchase order with 5 line items commits or rolls back as one unit.
 */

// Insert/update a stock_levels row for a product/warehouse pair.
async function adjustStock(conn, productId, warehouseId, delta) {
  await conn.query(
    `INSERT INTO stock_levels (product_id, warehouse_id, quantity)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
    [productId, warehouseId, delta]
  );
}

// Receive stock: creates a batch, bumps stock_levels, records a 'receipt' movement.
// Returns { batchId }.
async function receiveStock(conn, { productId, warehouseId, quantity, unitCost, batchNumber, expiryDate, referenceDoc, performedBy, movementType = 'receipt' }) {
  const [batchResult] = await conn.query(
    `INSERT INTO batches (product_id, warehouse_id, batch_number, unit_cost, quantity_received, quantity_remaining, received_date, expiry_date)
     VALUES (?, ?, ?, ?, ?, ?, CURDATE(), ?)`,
    [productId, warehouseId, batchNumber || `AUTO-${Date.now()}`, unitCost, quantity, quantity, expiryDate || null]
  );

  await adjustStock(conn, productId, warehouseId, quantity);

  await conn.query(
    `INSERT INTO stock_movements (product_id, movement_type, warehouse_to_id, batch_id, quantity, reference_doc, performed_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [productId, movementType, warehouseId, batchResult.insertId, quantity, referenceDoc || null, performedBy || null]
  );

  return { batchId: batchResult.insertId };
}

// Issue stock FIFO (oldest received_date first). Throws if insufficient stock.
// Records an 'issue' movement and opens a reorder alert if the new quantity
// drops to/below min_stock. Returns { remainingStock, lastBatchId }.
async function issueStockFIFO(conn, { productId, warehouseId, quantity, referenceDoc, performedBy, movementType = 'issue' }) {
  const [stockRows] = await conn.query(
    'SELECT quantity FROM stock_levels WHERE product_id=? AND warehouse_id=? FOR UPDATE',
    [productId, warehouseId]
  );
  const available = stockRows[0]?.quantity || 0;
  if (available < quantity) {
    throw new Error(`Insufficient stock: available ${available}, requested ${quantity}`);
  }

  const [batches] = await conn.query(
    `SELECT id, quantity_remaining FROM batches
     WHERE product_id=? AND warehouse_id=? AND quantity_remaining > 0
     ORDER BY received_date ASC, id ASC FOR UPDATE`,
    [productId, warehouseId]
  );

  let remainingToIssue = quantity;
  let lastBatchId = null;
  for (const batch of batches) {
    if (remainingToIssue <= 0) break;
    const consume = Math.min(batch.quantity_remaining, remainingToIssue);
    await conn.query('UPDATE batches SET quantity_remaining = quantity_remaining - ? WHERE id = ?', [consume, batch.id]);
    remainingToIssue -= consume;
    lastBatchId = batch.id;
  }

  await adjustStock(conn, productId, warehouseId, -quantity);

  await conn.query(
    `INSERT INTO stock_movements (product_id, movement_type, warehouse_from_id, batch_id, quantity, reference_doc, performed_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [productId, movementType, warehouseId, lastBatchId, quantity, referenceDoc || null, performedBy || null]
  );

  const newQty = available - quantity;
  const [productRows] = await conn.query('SELECT min_stock FROM products WHERE id = ?', [productId]);
  if (productRows[0] && newQty <= productRows[0].min_stock) {
    // Avoid piling up duplicate open alerts for the same product/warehouse.
    const [existing] = await conn.query(
      `SELECT id FROM reorder_alerts WHERE product_id=? AND warehouse_id=? AND status='open' LIMIT 1`,
      [productId, warehouseId]
    );
    if (existing.length === 0) {
      await conn.query(
        `INSERT INTO reorder_alerts (product_id, warehouse_id, status) VALUES (?, ?, 'open')`,
        [productId, warehouseId]
      );
    }
  }

  return { remainingStock: newQty, lastBatchId };
}

// Transfer stock between two warehouses. Throws if insufficient stock at source.
async function transferStock(conn, { productId, fromWarehouseId, toWarehouseId, quantity, referenceDoc, performedBy }) {
  const [stockRows] = await conn.query(
    'SELECT quantity FROM stock_levels WHERE product_id=? AND warehouse_id=? FOR UPDATE',
    [productId, fromWarehouseId]
  );
  const available = stockRows[0]?.quantity || 0;
  if (available < quantity) {
    throw new Error(`Insufficient stock at source warehouse: available ${available}, requested ${quantity}`);
  }

  await adjustStock(conn, productId, fromWarehouseId, -quantity);
  await adjustStock(conn, productId, toWarehouseId, quantity);

  await conn.query(
    `INSERT INTO stock_movements (product_id, movement_type, warehouse_from_id, warehouse_to_id, quantity, reference_doc, performed_by)
     VALUES (?, 'transfer', ?, ?, ?, ?, ?)`,
    [productId, fromWarehouseId, toWarehouseId, quantity, referenceDoc || null, performedBy || null]
  );
}

// Cycle-count reconciliation — typically triggered by the barcode/QR
// Scan-to-Count flow. Compares a physically counted quantity against the
// current system quantity and posts the difference as a movement tagged
// 'adjustment' (a positive delta creates a new batch like a receipt would;
// a negative delta consumes FIFO like an issue would — reusing both
// functions above rather than duplicating their logic). A zero delta posts
// nothing. Returns { delta, remainingStock }.
async function adjustStockCount(conn, { productId, warehouseId, countedQuantity, referenceDoc, performedBy }) {
  const [stockRows] = await conn.query(
    'SELECT quantity FROM stock_levels WHERE product_id=? AND warehouse_id=? FOR UPDATE',
    [productId, warehouseId]
  );
  const systemQuantity = stockRows[0]?.quantity || 0;
  const delta = countedQuantity - systemQuantity;

  if (delta === 0) {
    return { delta: 0, remainingStock: systemQuantity };
  }

  if (delta > 0) {
    // No supplier invoice for a cycle-count gain — fall back to the
    // product's current standard cost so valuation still holds together.
    const [productRows] = await conn.query('SELECT cost_price FROM products WHERE id = ?', [productId]);
    const unitCost = productRows[0]?.cost_price || 0;
    await receiveStock(conn, {
      productId,
      warehouseId,
      quantity: delta,
      unitCost,
      batchNumber: `ADJ-${Date.now()}`,
      referenceDoc,
      performedBy,
      movementType: 'adjustment',
    });
    return { delta, remainingStock: countedQuantity };
  }

  const { remainingStock } = await issueStockFIFO(conn, {
    productId,
    warehouseId,
    quantity: -delta,
    referenceDoc,
    performedBy,
    movementType: 'adjustment',
  });
  return { delta, remainingStock };
}

module.exports = { adjustStock, receiveStock, issueStockFIFO, transferStock, adjustStockCount };
