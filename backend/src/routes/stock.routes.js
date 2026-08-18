const express = require('express');
const router = express.Router();
const { listStock } = require('../controllers/stock.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.get('/', authenticate, listStock);

module.exports = router;
