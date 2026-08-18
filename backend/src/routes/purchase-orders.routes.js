const express = require('express');
const router = express.Router();
const {
  listPurchaseOrders,
  getPurchaseOrder,
  createPurchaseOrder,
  approvePurchaseOrder,
  cancelPurchaseOrder,
  receivePurchaseOrder,
} = require('../controllers/purchase-orders.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', authenticate, listPurchaseOrders);
router.get('/:id', authenticate, getPurchaseOrder);
router.post('/', authenticate, authorize('admin', 'warehouse_staff'), createPurchaseOrder);
router.patch('/:id/approve', authenticate, authorize('admin', 'warehouse_staff'), approvePurchaseOrder);
router.patch('/:id/cancel', authenticate, authorize('admin', 'warehouse_staff'), cancelPurchaseOrder);
router.post('/:id/receive', authenticate, authorize('admin', 'warehouse_staff'), receivePurchaseOrder);

module.exports = router;
