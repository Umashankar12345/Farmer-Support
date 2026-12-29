// backend/controllers/marketController.js
const axios = require("axios");
const { getMandiPrices } = require("../mandiPipeline");

// Fallback Mandi Dataset (Agmarknet / eNAM standard format)
const FALLBACK_MANDI_DATA = [
  { commodity: "Wheat", variety: "Kalyan", state: "Punjab", district: "Ludhiana", market: "Ludhiana Mandi", modalPrice: 2420, minPrice: 2350, maxPrice: 2480, change: "+1.2%", trend: "up", date: "2026-07-30" },
  { commodity: "Rice", variety: "Basmati 1121", state: "Haryana", district: "Karnal", market: "Karnal Grain Market", modalPrice: 3850, minPrice: 3700, maxPrice: 3950, change: "+0.8%", trend: "up", date: "2026-07-30" },
  { commodity: "Mustard", variety: "Pusa Bold", state: "Rajasthan", district: "Alwar", market: "Alwar Mandi", modalPrice: 5650, minPrice: 5500, maxPrice: 5800, change: "-0.5%", trend: "down", date: "2026-07-30" },
  { commodity: "Maize", variety: "Yellow", state: "Bihar", district: "Begusarai", market: "Begusarai Mandi", modalPrice: 2150, minPrice: 2050, maxPrice: 2200, change: "+1.5%", trend: "up", date: "2026-07-30" },
  { commodity: "Cotton", variety: "Medium Staple", state: "Gujarat", district: "Rajkot", market: "Rajkot Mandi", modalPrice: 7200, minPrice: 7000, maxPrice: 7450, change: "+2.1%", trend: "up", date: "2026-07-30" },
  { commodity: "Chickpea (Chana)", variety: "Desi", state: "Madhya Pradesh", district: "Indore", market: "Indore Mandi", modalPrice: 6100, minPrice: 5950, maxPrice: 6250, change: "-0.2%", trend: "down", date: "2026-07-30" },
  { commodity: "Potato", variety: "Jyoti", state: "Uttar Pradesh", district: "Agra", market: "Agra Mandi", modalPrice: 1450, minPrice: 1350, maxPrice: 1550, change: "+3.0%", trend: "up", date: "2026-07-30" },
  { commodity: "Onion", variety: "Red", state: "Maharashtra", district: "Nashik", market: "Lasalgaon Mandi", modalPrice: 2250, minPrice: 2100, maxPrice: 2400, change: "+0.4%", trend: "up", date: "2026-07-30" },
  { commodity: "Tomato", variety: "Hybrid", state: "Karnataka", district: "Kolar", market: "Kolar Mandi", modalPrice: 1800, minPrice: 1600, maxPrice: 1950, change: "-1.8%", trend: "down", date: "2026-07-30" },
  { commodity: "Coffee", variety: "Arabica", state: "Karnataka", district: "Chikkamagaluru", market: "Chikkamagaluru", modalPrice: 9500, minPrice: 9200, maxPrice: 9800, change: "+0.5%", trend: "up", date: "2026-07-30" }
];

exports.fetchLiveMandiRecords = async (search = "", state = "", { maxRetries = 1, timeoutMs = 8000 } = {}) => {
  const API_KEY = process.env.DATA_GOV_API_KEY || process.env.DATA_GOV_IN_API_KEY;
  const RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070";

  if (!API_KEY) {
    throw new Error("DATA_GOV_IN_API_KEY is not configured");
  }

  const params = { "api-key": API_KEY, format: "json", limit: 50 };
  if (state) params["filters[state]"] = state;
  if (search) params["filters[commodity]"] = search;

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await axios.get(`https://api.data.gov.in/resource/${RESOURCE_ID}`, {
        params,
        timeout: timeoutMs,
      });
      if (response.data && Array.isArray(response.data.records)) {
        return response.data.records;
      }
      throw new Error("Unexpected response format from data.gov.in");
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status && status >= 400 && status < 500 && status !== 429) {
        break; // Do not retry client errors
      }
    }
  }
  throw lastError || new Error("data.gov.in request failed");
};

exports.fetchMandiPricesInternal = async (search = "", state = "") => {
  try {
    return await exports.fetchLiveMandiRecords(search, state);
  } catch (err) {
    console.error("[marketController] API Fetch Error:", err.message);
  }

  let records = [...FALLBACK_MANDI_DATA];
  if (search) {
    const q = search.toLowerCase();
    records = records.filter(
      (r) =>
        r.commodity.toLowerCase().includes(q) ||
        r.market.toLowerCase().includes(q) ||
        r.state.toLowerCase().includes(q)
    );
  }
  if (state) {
    records = records.filter((r) => r.state.toLowerCase() === state.toLowerCase());
  }
  return records;
};

exports.getLiveMandiPrices = async (req, res) => {
  try {
    const { state = "Rajasthan" } = req.query;
    
    // Call the new pipeline engine which handles caching, retries, and telemetry
    const pipelineResult = await getMandiPrices(state);

    return res.status(200).json({
      success: true,
      source: pipelineResult.telemetry.source,
      telemetry: pipelineResult.telemetry,
      totalCount: pipelineResult.data.length,
      records: pipelineResult.data
    });
  } catch (err) {
    console.error("[marketController] Error:", err.message);
    return res.status(500).json({ error: "Failed to fetch live mandi prices." });
  }
};
