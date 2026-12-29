const express = require('express');
const { fetchLiveMandiRecords } = require('../controllers/marketController');
const DATA_SOURCE = require('../constants/dataSource');

function createMarketRouter(fetcher = fetchLiveMandiRecords) {
  const router = express.Router();
  let lastSuccessfulPrices = null;
  let lastSuccessfulAt = null;

  router.get('/prices', async (req, res) => {
    const { search = '', state = '' } = req.query || {};
    try {
      const records = await fetcher(search, state);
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
        trend: 'live',
      }));

      if (normalized.length > 0) {
        lastSuccessfulPrices = normalized;
        lastSuccessfulAt = new Date().toISOString();
      }

      return res.status(200).json({
        success: true,
        dataSource: DATA_SOURCE.LIVE_API,
        prices: normalized,
        source: 'data.gov.in (AGMARKNET)',
        stale: false,
        lastUpdated: lastSuccessfulAt || new Date().toISOString(),
      });
    } catch (err) {
      console.error('Market prices error:', err.message);
      if (lastSuccessfulPrices) {
        return res.status(200).json({
          success: true,
          dataSource: DATA_SOURCE.CACHED_API,
          prices: lastSuccessfulPrices,
          source: 'Cached AGMARKNET Data (Stale)',
          stale: true,
          lastUpdated: lastSuccessfulAt,
        });
      }
      return res.status(503).json({
        success: false,
        dataSource: DATA_SOURCE.UNAVAILABLE,
        error: 'Live mandi market data is currently unavailable',
        prices: [],
        stale: true,
      });
    }
  });

  return router;
}

const defaultRouter = createMarketRouter();
defaultRouter.createMarketRouter = createMarketRouter;
module.exports = defaultRouter;
