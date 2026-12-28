const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');

const app = express();

// Security and Performance Middleware
app.use(helmet({
  crossOriginResourcePolicy: false, // For local dev images
}));
app.use(compression());
app.use(cors({
  origin: '*', // For production flexibility, or specify your render URL
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));

// Lightweight in-memory rate limiter for API protection
const rateLimitStore = new Map();
app.use('/api/', (req, res, next) => {
  const key = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute
  const maxRequests = req.path.startsWith('/auth/') ? 40 : 120;

  const entry = rateLimitStore.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    rateLimitStore.set(key, { count: 1, windowStart: now });
    return next();
  }
  entry.count += 1;
  if (entry.count > maxRequests) {
    return res.status(429).json({
      success: false,
      error: 'Too many requests. Please wait a minute and try again.',
    });
  }
  next();
});

// Database connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.error('❌ MongoDB Connection Error:', err));

// --- EXISTING ROUTES (Preserved as requested) ---
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);

// --- NEW EXTENDED ROUTES ---
app.use('/api/weather', require('./routes/weatherRoutes'));
app.use('/api/query', require('./routes/queryRoutes'));
app.use('/api/schemes', require('./routes/schemeRoutes'));
app.use('/api/market', require('./routes/marketRoutes'));
app.use('/api/location', require('./routes/locationRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/comments', require('./routes/comments'));
app.use('/api/visitors', require('./routes/visitorRoutes'));
app.use("/api/pest-alerts",  require("./routes/pestAlerts"));
app.use("/api/user",         require("./routes/userPreferences"));
app.use("/api/diagnosis",    require("./routes/diagnosisRoutes"));
app.use("/api/prototype",    require("./routes/prototypeRoutes"));
app.use("/api/yield",        require("./routes/yieldRoutes"));
app.use("/api/fields",       require("./routes/fieldRoutes"));
app.use("/api/crop-recommend", require("./routes/cropRecommendRoutes"));
app.use("/api", require("./routes/farmerQueryRoutes"));
app.use("/api/portfolio", require("./routes/portfolioRoutes"));
app.use("/api/market-prices", require("./routes/marketPricesRoutes"));
app.use("/api/financials", require("./routes/financialRoutes"));
app.use("/api/satellite", require("./routes/satelliteRoutes"));
app.use("/api/journey", require("./routes/journeyRoutes"));
app.use("/api/expenses", require("./routes/expenseRoutes"));

// JalRakshak Smart Irrigation Advisor endpoint
app.post('/api/irrigation/advise', (req, res) => {
  const { rain_probability = 72, crop_stage = 'Vegetative', soil_type = 'Alluvial Loam' } = req.body || {};
  const rainPct = Number(rain_probability) || 0;
  let threshold = 60;
  if (crop_stage === 'Flowering' || crop_stage === 'Grain Filling') threshold += 10;
  if (soil_type === 'Sandy Loam') threshold += 10;
  if (soil_type === 'Clay Loam') threshold -= 10;

  let decision = 'IRRIGATE';
  let advisory = `Rain probability (${rainPct}%) is low for ${crop_stage} stage in ${soil_type}. Irrigate normally during the 02:00 AM – 06:00 AM power window.`;
  if (rainPct >= threshold) {
    decision = 'SKIP';
    advisory = `${rainPct}% rain expected. Skip tonight's 2:00 AM tube-well cycle for ${crop_stage} stage (${soil_type}) to save diesel and groundwater.`;
  } else if (rainPct >= threshold - 25) {
    decision = 'BUFFER';
    advisory = `Moderate ${rainPct}% rain chance for ${crop_stage} stage (${soil_type}). Run a 50% light buffer irrigation (2 hrs) during the 2:00 AM slot.`;
  }

  res.json({ success: true, decision, advisory, rain_probability: rainPct, crop_stage, soil_type });
});
// Serve static files (uploads and dist)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// Basic health check for Render
app.get('/health', (req, res) => {
  res.json({ status: 'Operational', version: '2.4.0-STABLE' });
});

// VoiceQuery AI endpoint (uses centralized RAG + AI service, no fake fallback)
app.post('/api/ai/groq-query', async (req, res) => {
  const { query, language = 'en', farmContext } = req.body || {};
  if (!query || !String(query).trim()) {
    return res.status(400).json({ error: 'Query is required' });
  }
  try {
    const { retrieveContext } = require('./services/ragService');
    const { generateAgriResponse } = require('./services/aiService');
    const retrievedDocs = await retrieveContext(query, 3);
    const aiResult = await generateAgriResponse({
      query: String(query).trim(),
      farmContext,
      language,
      retrievedDocs,
    });
    return res.json({
      success: true,
      answer: aiResult.text,
      provider: aiResult.provider,
      ragUsed: retrievedDocs.length > 0,
      sources: aiResult.sources,
    });
  } catch (err) {
    console.error('VoiceQuery AI error:', err.message);
    return res.status(err.statusCode || 503).json({
      success: false,
      error: err.message || 'AI service unavailable',
    });
  }
});

// Offline queue sync endpoint (persists to MongoDB OfflineLog with duplicate prevention)
const { verifyJWT } = require('./middleware/auth');
const OfflineLog = require('./models/OfflineLog');

app.post('/api/sync/offline-log', verifyJWT, async (req, res) => {
  try {
    const items = Array.isArray(req.body?.records) ? req.body.records : [req.body];
    if (!items.length || !items[0]) {
      return res.status(400).json({ success: false, error: 'At least one offline record is required' });
    }

    let syncedCount = 0;
    let duplicateCount = 0;

    for (const item of items) {
      const { clientSyncId, actionType, payload, timestamp } = item || {};
      if (!clientSyncId || !actionType) {
        return res.status(400).json({
          success: false,
          error: 'Each record must include clientSyncId and actionType',
        });
      }

      try {
        await OfflineLog.create({
          userId: req.user.id,
          clientSyncId: String(clientSyncId),
          actionType: String(actionType).trim(),
          payload: payload || {},
          clientTimestamp: timestamp ? new Date(timestamp) : new Date(),
        });
        syncedCount += 1;
      } catch (err) {
        if (err.code === 11000) {
          duplicateCount += 1;
        } else {
          throw err;
        }
      }
    }

    res.json({
      success: true,
      syncedCount,
      duplicateCount,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[Offline Sync Error]:', err.message);
    res.status(500).json({ success: false, error: 'Failed to synchronize offline records' });
  }
});

// Server-side speech transcription (no static fake transcript)
const multer = require('multer');
const speechUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.post('/api/speech/transcribe', speechUpload.single('audio'), async (req, res) => {
  if (!req.file || !req.file.buffer) {
    return res.status(400).json({ success: false, error: 'Audio file is required' });
  }

  const language = req.body?.language || 'en';
  if (process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.includes('placeholder')) {
    try {
      const FormData = require('form-data');
      const axios = require('axios');
      const form = new FormData();
      form.append('file', req.file.buffer, { filename: req.file.originalname || 'audio.webm', contentType: req.file.mimetype });
      form.append('model', 'whisper-1');
      form.append('language', ['en', 'hi', 'pa'].includes(language) ? language : 'en');
      const resp = await axios.post('https://api.openai.com/v1/audio/transcriptions', form, {
        headers: { ...form.getHeaders(), Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        timeout: 15000,
      });
      return res.json({ success: true, transcript: resp.data?.text || '' });
    } catch (err) {
      return res.status(502).json({ success: false, error: `Transcription failed: ${err.message}` });
    }
  }

  return res.status(501).json({
    success: false,
    error: 'Server-side speech transcription is not configured. Use browser SpeechRecognition or configure OPENAI_API_KEY.',
  });
});

// Return JSON 404 for unmatched API routes instead of index.html
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Global JSON error handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err.message);
  if (req.originalUrl && req.originalUrl.startsWith('/api')) {
    return res.status(err.statusCode || 500).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  }
  next(err);
});

// Catch-all route for React Router
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist', 'index.html'));
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`🚀 Krishi Server running on port ${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} is already in use.`);
    console.error(`   Run this to fix it:\n   netstat -ano | findstr :${PORT}\n   taskkill /PID <PID> /F\n`);
    process.exit(1);
  } else {
    throw err;
  }
});