const express = require('express');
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

function createDiagnosisRouter(analyzer = analyzeCropImage, { saveHistory = true } = {}) {
  const router = express.Router();

  router.post(
    '/analyze',
    verifyJWT,
    (req, res, next) => {
      upload.single('image')(req, res, (err) => {
        if (err) {
          return res.status(400).json({
            success: false,
            error: err.message,
            errorCode: 'INVALID_IMAGE_UPLOAD',
            dataSource: 'UNAVAILABLE',
          });
        }
        next();
      });
    },
    async (req, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({
            success: false,
            error: 'Crop image file is required',
            errorCode: 'MISSING_IMAGE_FILE',
            dataSource: 'UNAVAILABLE',
          });
        }

        const { cropType = 'Unknown', notes = '' } = req.body || {};
        const aiDiagnosis = await analyzer({
          imagePath: req.file.path,
          mimeType: req.file.mimetype,
          cropType,
          notes,
        });

        const safeNextSteps = Array.isArray(aiDiagnosis.safeNextSteps) ? aiDiagnosis.safeNextSteps : [];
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
          provider: aiDiagnosis.providerUsed || aiDiagnosis.provider,
        };

        let historyId = null;
        if (saveHistory) {
          const newDiagnosis = new Diagnosis({
            userId: req.user.id,
            diseaseName: diagnosisResult.diseaseName,
            confidence: diagnosisResult.confidence,
            severity: diagnosisResult.severity,
            treatment: diagnosisResult.treatment,
            imageUrl: `/uploads/diagnosis/${req.file.filename}`,
          });
          await newDiagnosis.save();
          historyId = newDiagnosis._id;
        }

        return res.json({
          success: true,
          provider: aiDiagnosis.provider,
          providerUsed: aiDiagnosis.providerUsed || aiDiagnosis.provider,
          retryCount: aiDiagnosis.retryCount ?? 0,
          dataSource: aiDiagnosis.dataSource || 'AI_GENERATED',
          diagnosis: diagnosisResult,
          historyId,
        });
      } catch (error) {
        console.error('Diagnosis Error:', error.message);
        return res.status(error.statusCode || 503).json({
          success: false,
          error: error.message || 'Vision AI analysis failed',
          errorCode: error.errorCode || 'VISION_PROVIDER_FAILED',
          retryCount: error.retryCount ?? 0,
          dataSource: 'UNAVAILABLE',
        });
      }
    }
  );

  router.get('/history', verifyJWT, async (req, res) => {
    try {
      const history = await Diagnosis.find({ userId: req.user.id }).sort({ createdAt: -1 });
      res.json({ success: true, history });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch history' });
    }
  });

  return router;
}

const defaultRouter = createDiagnosisRouter();
defaultRouter.createDiagnosisRouter = createDiagnosisRouter;
module.exports = defaultRouter;
