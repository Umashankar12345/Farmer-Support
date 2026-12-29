const User = require('../models/User');
const Visitor = require('../models/Visitor');
const jwt = require('jsonwebtoken');

// Generate JWT Token
const generateToken = (id, role = 'Farmer') => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET || 'secret_key', {
    expiresIn: '30d'
  });
};

// --- SIMULATED OTP LOGIC ---
// In a real app, you would use an SMS gateway like Twilio or an Email service
exports.sendOTP = async (req, res) => {
  try {
    const { phone, dialCode } = req.body;
    console.log(`[SIMULATED] Sending OTP to ${dialCode} ${phone}`);
    
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    res.json({
      success: true,
      message: `OTP sent successfully to ${dialCode} ${phone}`
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to send OTP' });
  }
};

exports.verifyOTP = async (req, res) => {
  try {
    const { phone, otp } = req.body;
    
    // As per user spec: 000000 is error, anything else is success
    if (otp === '000000') {
      return res.status(400).json({ error: 'Incorrect OTP. Please try again.' });
    }

    if (!phone) {
      return res.status(400).json({ error: 'Phone number is required.' });
    }

    // Find real user by phone or create a skeletal one if they don't exist yet
    let user = await User.findOne({ phone });
    if (!user) {
      user = await User.create({
        firstName: 'Farmer',
        lastName: 'User',
        phone: phone,
        email: `${phone}@farmer.support`,
        password: 'otp-login-placeholder',
        role: 'Farmer',
        registrationNo: `FS-${Date.now()}`
      });
    }
    
    res.json({
      success: true,
      message: 'OTP verified successfully',
      token: generateToken(user._id),
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role
      }
    });

    // Record Visitor
    await Visitor.create({
      userId: user._id,
      userName: `${user.firstName} ${user.lastName}`,
      email: user.email
    });
  } catch (error) {
    res.status(500).json({ error: 'Verification failed' });
  }
};

// Simulated Google Login (disabled in production unless OAuth or ALLOW_DEMO_OAUTH=true is configured)
exports.googleLoginSim = async (req, res) => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_OAUTH !== 'true') {
    return res.status(501).json({
      success: false,
      error: 'Google OAuth is not configured on this server. Please sign in with email and password.',
    });
  }
  try {
    const {
      email = `google_${Date.now()}@farmer.support`,
      firstName = 'Google',
      lastName = 'User',
      role = 'Farmer'
    } = req.body || {};

    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        firstName,
        lastName,
        email,
        phone: `GOOG-${Date.now()}`,
        password: 'google-login-placeholder',
        role: role || 'Farmer',
        registrationNo: `FS-GOOG-${Date.now()}`
      });
    }

    res.json({
      success: true,
      dataSource: 'DEMO_ONLY',
      token: generateToken(user._id, user.role),
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role
      }
    });

    // Record Visitor
    await Visitor.create({
      userId: user._id,
      userName: `${user.firstName} ${user.lastName}`,
      email: user.email
    });
  } catch (error) {
    res.status(500).json({ error: 'Google login simulation failed' });
  }
};

// Simulated GitHub Login (disabled in production unless OAuth or ALLOW_DEMO_OAUTH=true is configured)
exports.githubLoginSim = async (req, res) => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_OAUTH !== 'true') {
    return res.status(501).json({
      success: false,
      error: 'GitHub OAuth is not configured on this server. Please sign in with email and password.',
    });
  }
  try {
    const { 
      email = `github_${Date.now()}@farmer.support`, 
      firstName = 'GitHub', 
      lastName = 'User',
      role = 'Farmer'
    } = req.body || {};
    
    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        firstName,
        lastName,
        email,
        phone: `GH-${Date.now()}`,
        password: 'github-login-placeholder',
        role: role || 'Farmer',
        registrationNo: `FS-GH-${Date.now()}`
      });
    }

    res.json({
      success: true,
      dataSource: 'DEMO_ONLY',
      token: generateToken(user._id, user.role),
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role
      }
    });

    // Record Visitor
    await Visitor.create({
      userId: user._id,
      userName: `${user.firstName} ${user.lastName}`,
      email: user.email
    });
  } catch (error) {
    console.error('GitHub login error:', error);
    res.status(500).json({ error: 'GitHub login failed' });
  }
};

// Register new user
exports.register = async (req, res) => {
  try {
    const { 
      firstName, lastName, email, phone, dialCode, 
      password, role, farmSize, location, crop, state 
    } = req.body || {};

    if (!firstName || !String(firstName).trim()) {
      return res.status(400).json({ error: 'First name is required' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      return res.status(400).json({ error: 'A valid email address is required' });
    }
    if (!password || String(password).length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    // Check if user exists
    const query = [{ email: normalizedEmail }];
    if (phone) query.push({ phone: String(phone).trim() });
    const userExists = await User.findOne({ $or: query });

    if (userExists) {
      return res.status(400).json({ 
        error: 'User already exists with this email or phone' 
      });
    }

    // Create user
    const user = await User.create({
      firstName: String(firstName).trim(),
      lastName: lastName ? String(lastName).trim() : '',
      email: normalizedEmail,
      phone: phone ? String(phone).trim() : undefined,
      dialCode,
      password,
      role: role || 'Farmer',
      farmSize: farmSize || 0,
      location: location || '',
      crop: crop || '',
      state: state || '',
      registrationNo: `FS-${Date.now()}`
    });
    
    // Record Visitor
    await Visitor.create({
      userId: user._id,
      userName: `${user.firstName} ${user.lastName}`,
      email: user.email
    });

    res.status(201).json({
      success: true,
      token: generateToken(user._id, user.role),
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        email: user.email,
        phone: user.phone,
        farmSize: user.farmSize,
        location: user.location
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: error.message || 'Server error' });
  }
};

// Login user
exports.login = async (req, res) => {
  try {
    const { id, password } = req.body || {}; // id can be email or phone

    if (!id || !password) {
      return res.status(400).json({ error: 'Email/phone and password are required' });
    }

    const normalizedId = String(id).trim();

    // Find user by email or phone
    const user = await User.findOne({
      $or: [{ email: normalizedId.toLowerCase() }, { phone: normalizedId }]
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    res.json({
      success: true,
      token: generateToken(user._id, user.role),
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        email: user.email,
        registrationNo: user.registrationNo
      }
    });

    // Record Visitor
    await Visitor.create({
      userId: user._id,
      userName: `${user.firstName} ${user.lastName}`,
      email: user.email
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};