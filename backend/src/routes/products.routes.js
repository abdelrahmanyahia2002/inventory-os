const express = require('express');
const router = express.Router();
const { listProducts, getProduct, createProduct, updateProduct, deleteProduct } = require('../controllers/products.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', authenticate, listProducts);
router.get('/:id', authenticate, getProduct);
router.post('/', authenticate, authorize('admin', 'warehouse_staff'), createProduct);
router.put('/:id', authenticate, authorize('admin', 'warehouse_staff'), updateProduct);
router.delete('/:id', authenticate, authorize('admin'), deleteProduct);

module.exports = router;
