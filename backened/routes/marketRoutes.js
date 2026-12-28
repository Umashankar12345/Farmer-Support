const express = require('express');
const router = express.Router();
const { fetchMandiPricesInternal } = require('../controllers/marketController');

let lastSuccessfulPrices = null;
let lastSuccessfulAt = null;

router.get('/prices', async (req, res) => {
  const { search = '', state = '' } = req.query;
  try {
    const records = await fetchMandiPricesInternal(search, state);
    const normalized = records.slice(0, 20).map((r) => ({
      crop: r.commodity,
      variety: r.variety || 'Standard',
      state: r.state,
      district: r.district,
      mandi: r.market,
      market: r.market,
      minPrice: Number(r.min_price ?? r.minPrice ?? 0),
      maxPrice: Number(r.max_price ?? r.maxPrice ?? 0),
      modalPrice: Number(r.modal_price ?? r.modalPrice ?? 0),
      price: `₹${Number(r.modal_price ?? r.modalPrice ?? 0).toLocaleString('en-IN')}`,
      arrivalDate: r.arrival_date || r.date || null,
      trend: r.trend || 'live',
    }));

    const isFallback = records.length > 0 && records[0].change !== undefined;
    if (!isFallback && normalized.length > 0) {
      lastSuccessfulPrices = normalized;
      lastSuccessfulAt = new Date().toISOString();
    }

    res.json({
      success: true,
      prices: normalized,
      source: isFallback ? 'Cached / Fallback Dataset (Live API unavailable)' : 'data.gov.in (AGMARKNET)',
      stale: isFallback,
      lastUpdated: lastSuccessfulAt || new Date().toISOString(),
    });
  } catch (err) {
    console.error('Market prices error:', err.message);
    if (lastSuccessfulPrices) {
      return res.json({
        success: true,
        prices: lastSuccessfulPrices,
        source: 'Cached AGMARKNET Data (Stale)',
        stale: true,
        lastUpdated: lastSuccessfulAt,
      });
    }
    res.status(503).json({
      success: false,
      error: 'Live mandi market data is currently unavailable',
      prices: [],
      stale: true,
    });
  }
});

module.exports = router;
