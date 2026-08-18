/**
 * Demo data seeder.
 *
 * Populates a freshly-created `inventory_app` database with realistic demo
 * data: users (one per role), warehouses, suppliers, products, batches
 * (with a spread of received dates so ABC/aging/turnover/valuation all have
 * something interesting to show), stock movements, stock levels rebuilt
 * from the batches themselves (so numbers are always internally consistent),
 * and reorder alerts for anything that ends up at/below min_stock.
 *
 * WARNING: this TRUNCATEs all app tables first. Only run it against a
 * database you're happy to wipe (e.g. a fresh `mysql -u root -p < schema.sql`).
 *
 * Usage:  npm run seed   (after `npm install` and a configured .env)
 */
require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('./src/config/db');

// Simple seeded PRNG so re-running the seed produces the same "random" data.
let seedState = 42;
function rand() {
  seedState = (seedState * 1103515245 + 12345) & 0x7fffffff;
  return (seedState % 10000) / 10000;
}
function randInt(min, max) {
  return Math.floor(min + rand() * (max - min + 1));
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}
function toSqlDate(date) {
  return date.toISOString().slice(0, 10);
}
function daysAgoDate(n) {
  return addDays(new Date(), -n);
}

async function run() {
  const conn = await pool.getConnection();
  try {
    console.log('Seeding inventory_app database...');

    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    const tablesInTruncateOrder = [
      'audit_log', 'reorder_alerts', 'stock_movements',
      'sales_order_items', 'sales_orders',
      'purchase_order_items', 'purchase_orders',
      'stock_levels', 'batches', 'products',
      'suppliers', 'warehouses', 'users'
    ];
    for (const table of tablesInTruncateOrder) {
      await conn.query(`TRUNCATE TABLE ${table}`);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');

    // ---------- Users ----------
    const users = [
      { name: 'Amina Hassan', email: 'admin@inventoryapp.test', password: 'Admin123!', role: 'admin' },
      { name: 'Youssef Kamal', email: 'staff@inventoryapp.test', password: 'Staff123!', role: 'warehouse_staff' },
      { name: 'Laila Mostafa', email: 'viewer@inventoryapp.test', password: 'Viewer123!', role: 'viewer' }
    ];
    const userIdByRole = {};
    for (const u of users) {
      const passwordHash = await bcrypt.hash(u.password, 10);
      const [r] = await conn.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
        [u.name, u.email, passwordHash, u.role]
      );
      userIdByRole[u.role] = r.insertId;
    }

    // ---------- Warehouses ----------
    const warehouseDefs = [
      { name: 'Main Distribution Center', location: 'Cairo, Egypt' },
      { name: 'North Regional Warehouse', location: 'Alexandria, Egypt' },
      { name: 'South Regional Warehouse', location: 'Aswan, Egypt' }
    ];
    const warehouseIds = [];
    for (const w of warehouseDefs) {
      const [r] = await conn.query('INSERT INTO warehouses (name, location) VALUES (?, ?)', [w.name, w.location]);
      warehouseIds.push(r.insertId);
    }

    // ---------- Suppliers ----------
    const supplierDefs = [
      { name: 'Nile Electronics Trading', contact_email: 'contact@nileelectronics.com', phone: '+20 2 2735 4410', lead_time_days: 14 },
      { name: 'Delta Office Supplies Co.', contact_email: 'sales@deltaoffice.com', phone: '+20 3 4871 2290', lead_time_days: 7 },
      { name: 'Horizon Packaging Ltd.', contact_email: 'info@horizonpack.com', phone: '+20 2 3399 1120', lead_time_days: 10 },
      { name: 'Pyramid Raw Materials', contact_email: 'orders@pyramidraw.com', phone: '+20 65 2200 780', lead_time_days: 21 }
    ];
    const supplierIds = [];
    for (const s of supplierDefs) {
      const [r] = await conn.query(
        'INSERT INTO suppliers (name, contact_email, phone, lead_time_days) VALUES (?, ?, ?, ?)',
        [s.name, s.contact_email, s.phone, s.lead_time_days]
      );
      supplierIds.push(r.insertId);
    }

    // ---------- Products ----------
    // [supplierIdx, sku, name, category, uom, min_stock, max_stock, cost_price, sale_price]
    const productDefs = [
      [0, 'ELEC-001', 'Wireless Mouse', 'Electronics', 'pcs', 30, 300, 5.50, 12.99],
      [0, 'ELEC-002', 'USB-C Hub 6-in-1', 'Electronics', 'pcs', 20, 200, 9.20, 24.99],
      [0, 'ELEC-003', '27" LED Monitor', 'Electronics', 'pcs', 5, 60, 95.00, 189.99],
      [0, 'ELEC-004', 'Mechanical Keyboard', 'Electronics', 'pcs', 15, 150, 22.00, 49.99],
      [1, 'OFF-001', 'A4 Copy Paper (Ream)', 'Office Supplies', 'ream', 100, 1000, 2.80, 5.50],
      [1, 'OFF-002', 'Ballpoint Pen (Box of 50)', 'Office Supplies', 'box', 40, 400, 6.10, 12.00],
      [1, 'OFF-003', 'Stapler Heavy Duty', 'Office Supplies', 'pcs', 10, 100, 3.90, 8.99],
      [1, 'OFF-004', 'Sticky Notes Pack', 'Office Supplies', 'pack', 50, 500, 1.20, 2.99],
      [2, 'PKG-001', 'Corrugated Box Medium', 'Packaging', 'pcs', 200, 2000, 0.65, 1.40],
      [2, 'PKG-002', 'Bubble Wrap Roll 100m', 'Packaging', 'roll', 15, 150, 18.00, 34.99],
      [2, 'PKG-003', 'Packing Tape (6-pack)', 'Packaging', 'pack', 30, 300, 4.20, 9.50],
      [2, 'PKG-004', 'Shipping Labels (Roll 500)', 'Packaging', 'roll', 25, 250, 7.50, 15.99],
      [3, 'RAW-001', 'Steel Sheet 2mm', 'Raw Materials', 'pcs', 20, 200, 45.00, 68.00],
      [3, 'RAW-002', 'Aluminum Rod 1m', 'Raw Materials', 'pcs', 30, 300, 12.50, 19.99],
      [3, 'RAW-003', 'Industrial Adhesive 5L', 'Raw Materials', 'pcs', 10, 100, 28.00, 45.00],
      [3, 'RAW-004', 'PVC Granules 25kg Bag', 'Raw Materials', 'bag', 15, 150, 33.00, 52.00]
    ];
    const productIds = [];
    for (const [supIdx, sku, name, category, uom, minStock, maxStock, cost, sale] of productDefs) {
      // Barcode = SKU, printed as a QR code on pick labels — see the
      // Scan-to-Count feature. Real warehouses often do exactly this for
      // internal-use barcodes rather than paying for real UPC/EAN codes.
      const [r] = await conn.query(
        `INSERT INTO products (sku, name, category, unit_of_measure, barcode, min_stock, max_stock, cost_price, sale_price, supplier_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [sku, name, category, uom, sku, minStock, maxStock, cost, sale, supplierIds[supIdx]]
      );
      productIds.push(r.insertId);
    }

    // ---------- Batches + matching stock_movements ----------
    // Age profile (days since receipt) mixes active (<=90d) / slow_moving (91-180d) / dead_stock (>180d)
    const agingProfilesDays = [12, 28, 55, 100, 140, 210, 260];
    let batchNumberCounter = 1;
    const createdBatches = [];

    productDefs.forEach((p, pIdx) => {
      const cost = p[7];
      const warehouseCount = pIdx % 3 === 0 ? 2 : 1; // some products stocked in 2 warehouses
      for (let w = 0; w < warehouseCount; w++) {
        const warehouseIdx = (pIdx + w) % warehouseIds.length;
        const batchCount = 2 + (pIdx % 2); // 2 or 3 batches per product/warehouse
        for (let b = 0; b < batchCount; b++) {
          const ageDays = agingProfilesDays[(pIdx + b * 2) % agingProfilesDays.length];
          const receivedDate = daysAgoDate(ageDays);
          const qtyReceived = randInt(20, 150);

          // Older batches have generally been drawn down further.
          const consumedFraction = ageDays > 180 ? 0.8 : ageDays > 90 ? 0.5 : 0.15;
          const noise = (rand() - 0.5) * 0.2; // +/-10%
          const remainingFraction = Math.min(1, Math.max(0, 1 - consumedFraction + noise));
          const qtyRemaining = Math.min(qtyReceived, Math.max(0, Math.round(qtyReceived * remainingFraction)));

          const unitCost = Number((cost * (0.95 + rand() * 0.1)).toFixed(2));

          let expiryDate = null;
          if (pIdx % 4 === 0) {
            const shelfLifeDays = randInt(180, 400);
            expiryDate = toSqlDate(addDays(receivedDate, shelfLifeDays));
          }

          createdBatches.push({
            productId: productIds[pIdx],
            warehouseId: warehouseIds[warehouseIdx],
            batchNumber: `B${String(batchNumberCounter++).padStart(5, '0')}`,
            unitCost,
            qtyReceived,
            qtyRemaining,
            receivedDate: toSqlDate(receivedDate),
            expiryDate,
            ageDays
          });
        }
      }
    });

    for (const batch of createdBatches) {
      const [r] = await conn.query(
        `INSERT INTO batches (product_id, warehouse_id, batch_number, unit_cost, quantity_received, quantity_remaining, received_date, expiry_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [batch.productId, batch.warehouseId, batch.batchNumber, batch.unitCost, batch.qtyReceived, batch.qtyRemaining, batch.receivedDate, batch.expiryDate]
      );
      batch.id = r.insertId;

      await conn.query(
        `INSERT INTO stock_movements (product_id, movement_type, warehouse_to_id, batch_id, quantity, reference_doc, performed_by, created_at)
         VALUES (?, 'receipt', ?, ?, ?, ?, ?, ?)`,
        [batch.productId, batch.warehouseId, batch.id, batch.qtyReceived, `PO-${batch.batchNumber}`, userIdByRole.warehouse_staff, `${batch.receivedDate} 09:00:00`]
      );

      const consumed = batch.qtyReceived - batch.qtyRemaining;
      if (consumed > 0) {
        // Spread issues within the batch's lifetime so turnover (last 90d) has real signal.
        const issueDaysAgo = randInt(1, Math.min(batch.ageDays, 85));
        await conn.query(
          `INSERT INTO stock_movements (product_id, movement_type, warehouse_from_id, batch_id, quantity, reference_doc, performed_by, created_at)
           VALUES (?, 'issue', ?, ?, ?, ?, ?, ?)`,
          [batch.productId, batch.warehouseId, batch.id, consumed, `SO-${batch.batchNumber}`, userIdByRole.warehouse_staff, `${toSqlDate(daysAgoDate(issueDaysAgo))} 14:00:00`]
        );
      }
    }

    // A couple of inter-warehouse transfers, just so the movement history/type filter has all types represented.
    const transferSamples = createdBatches.slice(0, 3);
    for (const batch of transferSamples) {
      const toWarehouseId = warehouseIds.find((id) => id !== batch.warehouseId);
      const qty = Math.min(5, batch.qtyRemaining);
      if (qty > 0 && toWarehouseId) {
        await conn.query(
          `INSERT INTO stock_movements (product_id, movement_type, warehouse_from_id, warehouse_to_id, quantity, reference_doc, performed_by, created_at)
           VALUES (?, 'transfer', ?, ?, ?, ?, ?, ?)`,
          [batch.productId, batch.warehouseId, toWarehouseId, qty, `TRF-${batch.batchNumber}`, userIdByRole.admin, `${toSqlDate(daysAgoDate(randInt(1, 30)))} 11:00:00`]
        );
      }
    }

    // ---------- Purchase orders (demo) ----------
    // One of each status so the Orders page has something to show for every
    // tab/badge. The 'received' PO books a real batch + 'receipt' movement
    // (inserted before the stock_levels rebuild below) so valuation and the
    // stock view stay consistent with it, exactly like the real
    // receive-purchase-order endpoint would do.
    const purchaseOrderDefs = [
      { supplierIdx: 0, warehouseIdx: 0, status: 'draft', daysAgo: 2, expectedInDays: 12,
        items: [{ pIdx: 2, quantity: 40 }, { pIdx: 3, quantity: 60 }] },
      { supplierIdx: 1, warehouseIdx: 1, status: 'draft', daysAgo: 1, expectedInDays: 7,
        items: [{ pIdx: 4, quantity: 200 }] },
      { supplierIdx: 2, warehouseIdx: 0, status: 'approved', daysAgo: 5, expectedInDays: 5,
        items: [{ pIdx: 8, quantity: 300 }, { pIdx: 10, quantity: 80 }] },
      { supplierIdx: 3, warehouseIdx: 2, status: 'received', daysAgo: 15, expectedInDays: -3,
        items: [{ pIdx: 12, quantity: 25 }] },
    ];
    const purchaseOrderIds = [];
    for (const po of purchaseOrderDefs) {
      const orderDate = toSqlDate(daysAgoDate(po.daysAgo));
      const expectedDate = toSqlDate(addDays(new Date(), po.expectedInDays));
      const [poResult] = await conn.query(
        `INSERT INTO purchase_orders (supplier_id, warehouse_id, status, order_date, expected_date, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [supplierIds[po.supplierIdx], warehouseIds[po.warehouseIdx], po.status, orderDate, expectedDate, userIdByRole.warehouse_staff]
      );
      const poId = poResult.insertId;
      purchaseOrderIds.push(poId);

      for (const item of po.items) {
        const unitCost = productDefs[item.pIdx][7];
        await conn.query(
          `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, unit_cost) VALUES (?, ?, ?, ?)`,
          [poId, productIds[item.pIdx], item.quantity, unitCost]
        );

        if (po.status === 'received') {
          const [batchResult] = await conn.query(
            `INSERT INTO batches (product_id, warehouse_id, batch_number, unit_cost, quantity_received, quantity_remaining, received_date, expiry_date)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
            [productIds[item.pIdx], warehouseIds[po.warehouseIdx], `PO${poId}-${item.pIdx}`, unitCost, item.quantity, item.quantity, orderDate]
          );
          await conn.query(
            `INSERT INTO stock_movements (product_id, movement_type, warehouse_to_id, batch_id, quantity, reference_doc, performed_by, created_at)
             VALUES (?, 'receipt', ?, ?, ?, ?, ?, ?)`,
            [productIds[item.pIdx], warehouseIds[po.warehouseIdx], batchResult.insertId, item.quantity, `PO-${poId}`, userIdByRole.warehouse_staff, `${orderDate} 10:00:00`]
          );
        }
      }
    }

    // ---------- Sales orders (demo) ----------
    // The one 'fulfilled' order draws down real existing batches FIFO (same
    // rule as the real fulfill-sales-order endpoint) so stock/valuation
    // reflect it correctly once stock_levels is rebuilt below.
    function fulfillFromExistingBatchesFIFO(productId, warehouseId, qty) {
      const candidates = createdBatches
        .filter((b) => b.productId === productId && b.warehouseId === warehouseId && b.qtyRemaining > 0)
        .sort((a, b) => (a.receivedDate < b.receivedDate ? -1 : a.receivedDate > b.receivedDate ? 1 : a.id - b.id));
      let remaining = qty;
      const touched = [];
      for (const batch of candidates) {
        if (remaining <= 0) break;
        const consume = Math.min(batch.qtyRemaining, remaining);
        batch.qtyRemaining -= consume;
        remaining -= consume;
        touched.push(batch);
      }
      if (remaining > 0) {
        throw new Error(`Seed data error: not enough demo stock to fulfill ${qty} units of product ${productId} at warehouse ${warehouseId}`);
      }
      return touched;
    }

    const salesOrderDefs = [
      { warehouseIdx: 0, status: 'draft', customerName: 'Cairo Retail Group', daysAgo: 1,
        items: [{ pIdx: 0, quantity: 15 }] },
      { warehouseIdx: 1, status: 'draft', customerName: 'Alex Wholesale Partners', daysAgo: 2,
        items: [{ pIdx: 4, quantity: 30 }] },
      { warehouseIdx: 0, status: 'confirmed', customerName: 'Delta Retail Chain', daysAgo: 4,
        // pIdx must be stocked at warehouseIdx 0 (pIdx % 3 === 0, see the
        // batch-generation loop above) so a real "Fulfill" click in the UI
        // succeeds against actual demo stock, not just cosmetically sit in
        // 'confirmed' status.
        items: [{ pIdx: 0, quantity: 12 }, { pIdx: 3, quantity: 5 }] },
      { warehouseIdx: 0, status: 'fulfilled', customerName: 'Nile Corp Supplies', daysAgo: 6,
        items: [{ pIdx: 0, quantity: 8 }] },
    ];
    const salesOrderIds = [];
    for (const so of salesOrderDefs) {
      const orderDate = toSqlDate(daysAgoDate(so.daysAgo));
      const [soResult] = await conn.query(
        `INSERT INTO sales_orders (customer_name, warehouse_id, status, order_date, created_by)
         VALUES (?, ?, ?, ?, ?)`,
        [so.customerName, warehouseIds[so.warehouseIdx], so.status, orderDate, userIdByRole.warehouse_staff]
      );
      const soId = soResult.insertId;
      salesOrderIds.push(soId);

      for (const item of so.items) {
        const unitPrice = productDefs[item.pIdx][8];
        await conn.query(
          `INSERT INTO sales_order_items (sales_order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)`,
          [soId, productIds[item.pIdx], item.quantity, unitPrice]
        );

        if (so.status === 'fulfilled') {
          const productId = productIds[item.pIdx];
          const warehouseId = warehouseIds[so.warehouseIdx];
          const touchedBatches = fulfillFromExistingBatchesFIFO(productId, warehouseId, item.quantity);
          for (const batch of touchedBatches) {
            await conn.query('UPDATE batches SET quantity_remaining = ? WHERE id = ?', [batch.qtyRemaining, batch.id]);
          }
          const lastBatch = touchedBatches[touchedBatches.length - 1];
          await conn.query(
            `INSERT INTO stock_movements (product_id, movement_type, warehouse_from_id, batch_id, quantity, reference_doc, performed_by, created_at)
             VALUES (?, 'issue', ?, ?, ?, ?, ?, ?)`,
            [productId, warehouseId, lastBatch.id, item.quantity, `SO-${soId}`, userIdByRole.warehouse_staff, `${orderDate} 15:00:00`]
          );
        }
      }
    }

    // ---------- Rebuild stock_levels from batches (guarantees consistency) ----------
    await conn.query(`
      INSERT INTO stock_levels (product_id, warehouse_id, quantity)
      SELECT product_id, warehouse_id, SUM(quantity_remaining)
      FROM batches
      GROUP BY product_id, warehouse_id
    `);

    // ---------- Reorder alerts for anything currently at/below min_stock ----------
    const [lowStockRows] = await conn.query(`
      SELECT sl.product_id, sl.warehouse_id
      FROM stock_levels sl
      JOIN products p ON p.id = sl.product_id
      WHERE sl.quantity <= p.min_stock
      ORDER BY sl.product_id
    `);
    const alertStatuses = ['open', 'open', 'ordered', 'dismissed'];
    for (const [i, row] of lowStockRows.entries()) {
      const status = alertStatuses[i % alertStatuses.length];
      await conn.query(
        `INSERT INTO reorder_alerts (product_id, warehouse_id, status) VALUES (?, ?, ?)`,
        [row.product_id, row.warehouse_id, status]
      );
    }

    console.log('Seed complete:');
    console.log(`  ${users.length} users, ${warehouseDefs.length} warehouses, ${supplierDefs.length} suppliers`);
    console.log(`  ${productDefs.length} products, ${createdBatches.length} batches, ${lowStockRows.length} reorder alerts`);
    console.log(`  ${purchaseOrderIds.length} purchase orders, ${salesOrderIds.length} sales orders`);
    console.log('\nDemo logins:');
    users.forEach((u) => console.log(`  ${u.role.padEnd(15)} ${u.email}  /  ${u.password}`));
  } finally {
    conn.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
