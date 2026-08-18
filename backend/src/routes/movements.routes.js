const express = require('express');
const router = express.Router();
const { goodsReceipt, goodsIssue, stockTransfer, stockAdjustment, listMovements } = require('../controllers/movements.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', authenticate, listMovements);
router.post('/receipt', authenticate, authorize('admin', 'warehouse_staff'), goodsReceipt);
router.post('/issue', authenticate, authorize('admin', 'warehouse_staff'), goodsIssue);
router.post('/transfer', authenticate, authorize('admin', 'warehouse_staff'), stockTransfer);
router.post('/adjustment', authenticate, authorize('admin', 'warehouse_staff'), stockAdjustment);

module.exports = router;
