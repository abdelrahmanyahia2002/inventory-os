const express = require('express');
const router = express.Router();
const {
  listWarehouses,
  getWarehouse,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse
} = require('../controllers/warehouses.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', authenticate, listWarehouses);
router.get('/:id', authenticate, getWarehouse);
router.post('/', authenticate, authorize('admin', 'warehouse_staff'), createWarehouse);
router.put('/:id', authenticate, authorize('admin', 'warehouse_staff'), updateWarehouse);
router.delete('/:id', authenticate, authorize('admin'), deleteWarehouse);

module.exports = router;
