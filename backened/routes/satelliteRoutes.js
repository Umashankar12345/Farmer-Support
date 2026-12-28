const express = require('express');
const router = express.Router();
const { verifyJWT } = require('../middleware/auth');
const { registerPolygon, getNdviData } = require('../controllers/satelliteController');

router.post('/polygons', verifyJWT, registerPolygon);
router.get('/ndvi/:farmId', verifyJWT, getNdviData);

module.exports = router;
