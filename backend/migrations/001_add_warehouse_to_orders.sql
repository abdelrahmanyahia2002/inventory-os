-- Migration: add warehouse_id to purchase_orders and sales_orders
--
-- Only needed if your database was created from an earlier version of
-- schema.sql (before Purchase/Sales Orders shipped). A fresh
-- `mysql -u root -p < schema.sql` already includes these columns —
-- skip this file in that case.
--
-- Purchase orders need a destination warehouse (where received stock lands);
-- sales orders need a source warehouse (where fulfilled stock is drawn
-- from). Both are required for the receive/fulfill endpoints to know which
-- stock_levels row to adjust.
--
-- Run against an EMPTY purchase_orders/sales_orders table (or update
-- existing rows with a real warehouse_id before adding the NOT NULL
-- constraint) — the app's own seed script always truncates these tables
-- first, so this only matters if you've created real orders by hand.

USE inventory_app;

ALTER TABLE purchase_orders
  ADD COLUMN warehouse_id INT NOT NULL AFTER supplier_id,
  ADD FOREIGN KEY (warehouse_id) REFERENCES warehouses(id);

ALTER TABLE sales_orders
  ADD COLUMN warehouse_id INT NOT NULL AFTER customer_name,
  ADD FOREIGN KEY (warehouse_id) REFERENCES warehouses(id);
