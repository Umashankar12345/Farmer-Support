const express = require('express');
const router = express.Router();
const weatherController = require('../controllers/weatherController');

router.get('/', weatherController.getWeatherData);
router.get('/forecast', weatherController.getWeatherForecast);

module.exports = router;
