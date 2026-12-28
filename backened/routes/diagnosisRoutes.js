const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { verifyJWT } = require('../middleware/auth');
const Diagnosis = require('../models/Diagnosis');
const { analyzeCropImage } = require('../services/aiService');

const uploadDir = path.join(__dirname, '../uploads/diagnosis');
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    cb(null, `${req.user.id}-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(new Error('Invalid image format. Only JPEG, PNG, and WebP are allowed.'));
    }
    cb(null, true);
  },
});

router.post('/analyze', verifyJWT, (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Crop image file is required' });
    }

    const { cropType = 'Unknown', notes = '' } = req.body || {};
    const aiDiagnosis = await analyzeCropImage({
      imagePath: req.file.path,
      mimeType: req.file.mimetype,
      cropType,
      notes,
    });

    const safeNextSteps = Array.isArray(aiDiagnosis.safeNextSteps)
      ? aiDiagnosis.safeNextSteps
      : [];
    const treatmentText =
      safeNextSteps.join(' ') ||
      'Consult your nearest Krishi Vigyan Kendra (KVK) before applying any chemical treatment.';

    const diagnosisResult = {
      diseaseName: aiDiagnosis.diseaseName || 'Inconclusive',
      visibleSymptoms: aiDiagnosis.visibleSymptoms || [],
      confidence: Number(aiDiagnosis.confidence ?? 0),
      uncertainty: aiDiagnosis.uncertainty || 'Visual inspection alone cannot replace lab confirmation.',
      severity: aiDiagnosis.severity || 'Moderate',
      safeNextSteps,
      treatment: treatmentText,
      expertConfirmationRecommended: aiDiagnosis.expertConfirmationRecommended !== false,
      provider: aiDiagnosis.provider,
    };

    const newDiagnosis = new Diagnosis({
      userId: req.user.id,
      diseaseName: diagnosisResult.diseaseName,
      confidence: diagnosisResult.confidence,
      severity: diagnosisResult.severity,
      treatment: diagnosisResult.treatment,
      imageUrl: `/uploads/diagnosis/${req.file.filename}`,
    });
    await newDiagnosis.save();

    res.json({ success: true, diagnosis: diagnosisResult, historyId: newDiagnosis._id });
  } catch (error) {
    console.error('Diagnosis Error:', error.message);
    res.status(error.statusCode || 503).json({
      success: false,
      error: error.message || 'Vision AI analysis failed',
    });
  }
});

router.get('/history', verifyJWT, async (req, res) => {
  try {
    const history = await Diagnosis.find({ userId: req.user.id }).sort({ createdAt: -1 });
    res.json({ success: true, history });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

module.exports = router;
