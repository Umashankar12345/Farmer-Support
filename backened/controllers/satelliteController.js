const axios = require('axios');
const mongoose = require('mongoose');
const Field = require('../models/Field');

const AGRO_BASE_URL = 'https://api.agromonitoring.com/agro/1.0';
const AGRO_TIMEOUT_MS = 25000;

function getAgroApiKey() {
  const key = process.env.AGROMONITORING_API_KEY;
  return key && String(key).trim().length > 0 ? String(key).trim() : null;
}

function validateUnixRange(startRaw, endRaw) {
  const nowSec = Math.floor(Date.now() / 1000);
  const end = endRaw !== undefined ? Number(endRaw) : nowSec;
  const start = startRaw !== undefined ? Number(startRaw) : end - 30 * 86400;

  if (!Number.isInteger(start) || !Number.isInteger(end) || start <= 0 || end <= 0) {
    return { error: 'start and end must be valid positive Unix timestamps (in seconds).' };
  }
  if (start >= end) {
    return { error: 'start timestamp must be strictly less than end timestamp.' };
  }
  if (end > nowSec + 86400) {
    return { error: 'end timestamp cannot be in the future.' };
  }
  return { start, end: Math.min(end, nowSec) };
}

function handleAgroError(res, err, contextLabel) {
  if (err.code === 'ECONNABORTED' || (err.message && err.message.includes('timeout'))) {
    return res.status(504).json({
      success: false,
      error: `AgroMonitoring ${contextLabel} request timed out.`,
    });
  }
  const status = err.response?.status;
  const providerMsg = err.response?.data?.message || err.response?.data?.error || err.message;
  if (status === 401 || status === 403) {
    return res.status(status).json({
      success: false,
      error: `AgroMonitoring authorization/plan restriction (${status}): ${providerMsg}`,
      planRestricted: true,
    });
  }
  if (status === 400 || status === 404 || status === 422) {
    return res.status(status).json({
      success: false,
      error: `AgroMonitoring rejected request (${status}): ${providerMsg}`,
    });
  }
  return res.status(502).json({
    success: false,
    error: `AgroMonitoring ${contextLabel} failed: ${providerMsg}`,
  });
}

/**
 * POST /api/satellite/polygons
 * Registers a GeoJSON Polygon for an authenticated farmer's field and stores agroPolygonId.
 */
exports.registerPolygon = async (req, res) => {
  try {
    const { farmId, coordinates, name } = req.body || {};

    if (!farmId || !mongoose.Types.ObjectId.isValid(farmId)) {
      return res.status(400).json({ success: false, error: 'Valid MongoDB farmId is required.' });
    }

    const field = await Field.findOne({ _id: farmId, userId: req.user.id });
    if (!field) {
      return res.status(404).json({ success: false, error: 'Farm field not found for this user.' });
    }

    if (!Array.isArray(coordinates) || !Array.isArray(coordinates[0]) || coordinates[0].length < 4) {
      return res.status(400).json({
        success: false,
        error: 'Valid GeoJSON Polygon coordinates array (closed ring of at least 4 [lon, lat] points) is required.',
      });
    }

    const apiKey = getAgroApiKey();
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        error: 'AGROMONITORING_API_KEY is not configured in backend .env.',
      });
    }

    const payload = {
      name: name || field.fieldName,
      geo_json: {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates,
        },
      },
    };

    const response = await axios.post(`${AGRO_BASE_URL}/polygons`, payload, {
      params: { appid: apiKey },
      timeout: AGRO_TIMEOUT_MS,
    });

    const created = response.data;
    if (!created || !created.id) {
      return res.status(502).json({
        success: false,
        error: 'AgroMonitoring did not return a polygon ID.',
      });
    }

    field.agroPolygonId = created.id;
    field.geoJson = created.geo_json || payload.geo_json;
    await field.save();

    return res.status(201).json({
      success: true,
      farmId: field._id,
      agroPolygonId: field.agroPolygonId,
      polygon: created,
    });
  } catch (err) {
    return handleAgroError(res, err, 'polygon registration');
  }
};

/**
 * GET /api/satellite/ndvi/:farmId?start=<unix>&end=<unix>
 * Fetches real historical NDVI observations from AgroMonitoring for the field's agroPolygonId.
 */
exports.getNdviData = async (req, res) => {
  try {
    const { farmId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(farmId)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid MongoDB farmId.',
      });
    }

    const range = validateUnixRange(req.query.start, req.query.end);
    if (range.error) {
      return res.status(400).json({ success: false, error: range.error });
    }

    const field = await Field.findOne({ _id: farmId, userId: req.user.id });
    if (!field) {
      return res.status(404).json({
        success: false,
        error: 'Farm field not found for this user.',
      });
    }

    if (!field.agroPolygonId) {
      return res.status(400).json({
        success: false,
        error: 'No AgroMonitoring polygon (agroPolygonId) is registered for this field yet.',
        needsPolygonRegistration: true,
        field: {
          id: field._id,
          name: field.fieldName,
          crop: field.cropName,
          areaHa: field.areaHectares,
        },
      });
    }

    const apiKey = getAgroApiKey();
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        error: 'AGROMONITORING_API_KEY is not configured in backend .env.',
      });
    }

    const response = await axios.get(`${AGRO_BASE_URL}/ndvi/history`, {
      params: {
        polyid: field.agroPolygonId,
        start: range.start,
        end: range.end,
        appid: apiKey,
      },
      timeout: AGRO_TIMEOUT_MS,
    });

    const rawRecords = Array.isArray(response.data) ? response.data : [];
    const history = rawRecords
      .map((item) => ({
        dt: item.dt,
        date: item.dt ? new Date(item.dt * 1000).toISOString() : null,
        source: item.source || item.type || null,
        zoom: item.zoom,
        dc: item.dc,
        cl: item.cl,
        data: {
          mean: item.data?.mean ?? null,
          median: item.data?.median ?? null,
          min: item.data?.min ?? null,
          max: item.data?.max ?? null,
          std: item.data?.std ?? null,
          p25: item.data?.p25 ?? null,
          p75: item.data?.p75 ?? null,
          num: item.data?.num ?? null,
        },
      }))
      .sort((a, b) => (a.dt || 0) - (b.dt || 0));

    return res.status(200).json({
      success: true,
      farmId: field._id,
      agroPolygonId: field.agroPolygonId,
      field: {
        id: field._id,
        name: field.fieldName,
        crop: field.cropName,
        areaHa: field.areaHectares,
        location: field.location,
      },
      range: { start: range.start, end: range.end },
      count: history.length,
      history,
      message:
        history.length === 0
          ? 'No satellite NDVI observations found for the selected date range.'
          : undefined,
    });
  } catch (err) {
    return handleAgroError(res, err, 'NDVI history');
  }
};
