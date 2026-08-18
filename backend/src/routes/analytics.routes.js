const express = require('express');
const router = express.Router();
const { abcAnalysis, stockAging, turnoverRatio, inventoryValuation } = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.get('/abc', authenticate, abcAnalysis);
router.get('/aging', authenticate, stockAging);
router.get('/turnover', authenticate, turnoverRatio);
router.get('/valuation', authenticate, inventoryValuation);

module.exports = router;
