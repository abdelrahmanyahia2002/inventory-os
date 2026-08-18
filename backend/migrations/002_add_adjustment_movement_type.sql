-- Migration: add 'adjustment' to stock_movements.movement_type
--
-- Only needed if your database was created before the barcode/QR
-- Scan-to-Count feature shipped. A fresh `mysql -u root -p < schema.sql`
-- already includes this value — skip this file in that case.
--
-- Cycle-count reconciliation (scan a barcode, enter the physically counted
-- quantity) posts the difference from system quantity as a movement tagged
-- 'adjustment' rather than overloading 'receipt'/'issue', so the audit
-- trail can distinguish "we sold this" from "we miscounted this".

USE inventory_app;

ALTER TABLE stock_movements
  MODIFY COLUMN movement_type ENUM('receipt', 'issue', 'transfer', 'return', 'adjustment') NOT NULL;
