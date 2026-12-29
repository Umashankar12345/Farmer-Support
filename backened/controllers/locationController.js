const axios = require('axios');
const DATA_SOURCE = require('../constants/dataSource');

exports.reverseGeocode = async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({
        success: false,
        dataSource: DATA_SOURCE.UNAVAILABLE,
        error: 'Valid latitude (-90..90) and longitude (-180..180) are required',
      });
    }

    const response = await axios.get('https://nominatim.openstreetmap.org/reverse', {
      params: { lat, lon: lng, format: 'json', addressdetails: 1 },
      headers: { 'User-Agent': 'DigitalKrishiOfficer/1.0' },
      timeout: 6000,
    });

    const addr = response.data?.address || {};
    if (!response.data || Object.keys(addr).length === 0) {
      return res.status(404).json({
        success: false,
        dataSource: DATA_SOURCE.UNAVAILABLE,
        error: 'No address found for these coordinates',
      });
    }

    return res.json({
      success: true,
      dataSource: DATA_SOURCE.LIVE_API,
      provider: 'OpenStreetMap Nominatim',
      district: addr.state_district || addr.county || addr.city || null,
      state: addr.state || null,
      country: addr.country || null,
      village: addr.village || addr.hamlet || addr.town || addr.suburb || null,
      displayName: response.data.display_name || null,
    });
  } catch (error) {
    console.error('[locationController] Reverse geocode error:', error.message);
    return res.status(502).json({
      success: false,
      dataSource: DATA_SOURCE.UNAVAILABLE,
      error: 'Reverse geocoding provider unavailable',
    });
  }
};
