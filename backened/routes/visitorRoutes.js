const express = require('express');
const router = express.Router();
const visitorController = require('../controllers/visitorController');
const { verifyJWT, requireRole } = require('../middleware/auth');

router.get('/', verifyJWT, requireRole(['Officer', 'Admin', 'Expert']), visitorController.getAllVisitors);

module.exports = router;
