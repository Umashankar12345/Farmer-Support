const express = require('express');
const router = express.Router();
const { verifyJWT } = require('../middleware/auth');
const { retrieveContext } = require('../services/ragService');
const { generateAgriResponse } = require('../services/aiService');

router.post('/ask', verifyJWT, async (req, res) => {
  try {
    const { query, farmContext, language = 'en', chatHistory = [] } = req.body || {};
    if (!query || !String(query).trim()) {
      return res.status(400).json({ error: 'Query is required' });
    }

    const retrievedDocs = await retrieveContext(query, 3);
    const aiResult = await generateAgriResponse({
      query: String(query).trim(),
      farmContext,
      language,
      chatHistory,
      retrievedDocs,
    });

    res.json({
      success: true,
      response: aiResult.text,
      provider: aiResult.provider,
      ragUsed: retrievedDocs.length > 0,
      sources: aiResult.sources,
    });
  } catch (error) {
    console.error('AI Query Error:', error.message);
    res.status(error.statusCode || 500).json({
      success: false,
      error: error.message || 'AI service unavailable',
      details: error.details || [],
    });
  }
});

module.exports = router;
