const express = require('express');
const router = express.Router();
const { listAlerts, updateAlertStatus } = require('../controllers/alerts.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', authenticate, listAlerts);
router.patch('/:id', authenticate, authorize('admin', 'warehouse_staff'), updateAlertStatus);

module.exports = router;
