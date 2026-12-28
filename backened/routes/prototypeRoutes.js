const express = require('express');
const router = express.Router();
const { verifyJWT } = require('../middleware/auth');
const prototypeController = require('../controllers/prototypeController');

router.post('/signup', prototypeController.signupFarmer);
router.post('/login', prototypeController.loginFarmer);
router.post('/ask', verifyJWT, prototypeController.askQuestion);

module.exports = router;
