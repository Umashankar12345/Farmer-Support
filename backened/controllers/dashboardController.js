const axios = require('axios');
const jwt = require('jsonwebtoken');
const Field = require('../models/Field');
const PestAlert = require('../models/PestAlert');
const User = require('../models/User');
const DATA_SOURCE = require('../constants/dataSource');

function extractOptionalUserId(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET || 'secret_key');
    return decoded.id || null;
  } catch {
    return null;
  }
}

exports.getDashboardData = async (req, res) => {
  try {
    const userId = extractOptionalUserId(req);
    const user = userId ? await User.findById(userId).select('-password') : null;
    const fields = userId ? await Field.find({ userId }).sort({ createdAt: -1 }) : [];

    const lat = user?.coordinates?.lat || Number(req.query.lat) || 28.6139;
    const lon = user?.coordinates?.lon || Number(req.query.lon) || 77.2090;

    let weather = null;
    let weatherSource = DATA_SOURCE.UNAVAILABLE;
    try {
      const wRes = await axios.get('https://api.open-meteo.com/v1/forecast', {
        params: {
          latitude: lat,
          longitude: lon,
          current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
          daily: 'temperature_2m_max',
          timezone: 'auto',
        },
        timeout: 6000,
      });
      const cur = wRes.data?.current;
      const daily = wRes.data?.daily;
      if (cur) {
        weatherSource = DATA_SOURCE.LIVE_API;
        weather = {
          location: user?.location || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
          temperature: `${cur.temperature_2m}°C`,
          wind: `${cur.wind_speed_10m} km/h`,
          humidity: `${cur.relative_humidity_2m}%`,
          observedAt: cur.time || new Date().toISOString(),
          forecast: (daily?.time || []).slice(0, 5).map((dateStr, idx) => ({
            day: new Date(dateStr).toLocaleDateString('en-IN', { weekday: 'short' }),
            date: dateStr,
            temp: `${daily.temperature_2m_max?.[idx] ?? '--'}°C`,
          })),
        };
      }
    } catch (wErr) {
      console.warn('[dashboardController] Weather unavailable:', wErr.message);
    }

    const alertQuery = { isActive: true };
    if (user?.state) alertQuery.region = user.state;
    const latestAlert = await PestAlert.findOne(alertQuery).sort({ createdAt: -1 });

    res.json({
      success: true,
      data: {
        farmer: user
          ? { id: user._id, name: `${user.firstName} ${user.lastName || ''}`.trim(), role: user.role, state: user.state || null }
          : null,
        fieldsCount: fields.length,
        fields: fields.map((f) => ({
          id: f._id,
          name: f.fieldName,
          crop: f.cropName,
          areaHectares: f.areaHectares,
          agroPolygonId: f.agroPolygonId || null,
        })),
        weather,
        weatherSource,
        pestAdvisory: latestAlert
          ? {
              title: latestAlert.title || latestAlert.pestName,
              description: latestAlert.description || latestAlert.advisory,
              alertLevel: latestAlert.severity || 'Moderate',
              dataSource: DATA_SOURCE.DATABASE,
            }
          : null,
      },
    });
  } catch (error) {
    console.error('Dashboard data error:', error);
    res.status(500).json({ success: false, error: 'Failed to load dashboard data' });
  }
};
