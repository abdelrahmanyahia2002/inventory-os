const express = require('express');
const router = express.Router();
const {
  listSuppliers,
  getSupplier,
  createSupplier,
  updateSupplier,
  deleteSupplier
} = require('../controllers/suppliers.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', authenticate, listSuppliers);
router.get('/:id', authenticate, getSupplier);
router.post('/', authenticate, authorize('admin', 'warehouse_staff'), createSupplier);
router.put('/:id', authenticate, authorize('admin', 'warehouse_staff'), updateSupplier);
router.delete('/:id', authenticate, authorize('admin'), deleteSupplier);

module.exports = router;
