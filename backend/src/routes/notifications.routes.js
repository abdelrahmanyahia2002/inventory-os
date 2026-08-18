const express = require('express');
const router = express.Router();
const { sendDigest } = require('../controllers/notifications.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.post('/send-digest', authenticate, authorize('admin'), sendDigest);

module.exports = router;
