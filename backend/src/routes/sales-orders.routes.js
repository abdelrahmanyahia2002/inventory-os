const express = require('express');
const router = express.Router();
const {
  listSalesOrders,
  getSalesOrder,
  createSalesOrder,
  confirmSalesOrder,
  cancelSalesOrder,
  fulfillSalesOrder,
} = require('../controllers/sales-orders.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', authenticate, listSalesOrders);
router.get('/:id', authenticate, getSalesOrder);
router.post('/', authenticate, authorize('admin', 'warehouse_staff'), createSalesOrder);
router.patch('/:id/confirm', authenticate, authorize('admin', 'warehouse_staff'), confirmSalesOrder);
router.patch('/:id/cancel', authenticate, authorize('admin', 'warehouse_staff'), cancelSalesOrder);
router.post('/:id/fulfill', authenticate, authorize('admin', 'warehouse_staff'), fulfillSalesOrder);

module.exports = router;
