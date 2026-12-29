// backend/controllers/weatherController.js
const axios = require("axios");

// Default coordinates to Punjab (Ludhiana) for the demo
const DEFAULT_LAT = 30.9010;
const DEFAULT_LON = 75.8573;
const DEFAULT_LOCATION_NAME = "Punjab (Demo Region)";

exports.getWeatherData = async (req, res) => {
  try {
    // 1. Get user coords from DB / session or use defaults
    const lat = req.user?.latitude || req.query.lat || DEFAULT_LAT;
    const lon = req.user?.longitude || req.query.lon || DEFAULT_LON;
    const locationName = req.user?.locationName || DEFAULT_LOCATION_NAME;

    // Use OpenWeatherMap if API key is present in .env, fallback to Open-Meteo on failure
    if (process.env.OPENWEATHER_API_KEY) {
      try {
        const owmUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${process.env.OPENWEATHER_API_KEY}&units=metric`;
        const owmRes = await axios.get(owmUrl, { timeout: 6000 });
        const data = owmRes.data;
        
        return res.status(200).json({
          success: true,
          source: 'OpenWeatherMap',
          location: data.name || locationName,
          current: {
            temperature: `${data.main.temp} °C`,
            humidity: `${data.main.humidity} %`,
            windSpeed: `${(data.wind.speed * 3.6).toFixed(1)} km/h`,
            weatherCondition: data.weather[0].main
          },
          agriAdvisory: "OpenWeather Live: Favorable weather for field application."
        });
      } catch (owmErr) {
        console.warn("[weatherController] OpenWeatherMap failed, falling back to Open-Meteo:", owmErr.message);
      }
    }

    // 2. Call Open-Meteo API (No Key Required!)
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`;

    const response = await axios.get(weatherUrl, { timeout: 6000 });
    const data = response.data;

    // 3. Format response for agricultural dashboard UI
    const weatherPayload = {
      success: true,
      location: locationName,
      coordinates: { lat, lon },
      current: {
        temperature: `${data.current.temperature_2m} °C`,
        humidity: `${data.current.relative_humidity_2m} %`,
        precipitation: `${data.current.precipitation} mm`,
        windSpeed: `${data.current.wind_speed_10m} km/h`,
        weatherCode: data.current.weather_code,
      },
      forecast: data.daily.time.map((date, idx) => ({
        date,
        maxTemp: `${data.daily.temperature_2m_max[idx]} °C`,
        minTemp: `${data.daily.temperature_2m_min[idx]} °C`,
        rainSum: `${data.daily.precipitation_sum[idx]} mm`,
      })),
      agriAdvisory: data.current.precipitation > 5 
        ? "High rain expected. Postpone pesticide spraying and irrigation today."
        : "Favorable weather for field application and crop monitoring."
    };

    return res.status(200).json(weatherPayload);

  } catch (err) {
    console.error("[weatherController] Error:", err.message);
    
    // Fallback static payload if external network fails
    return res.status(200).json({
      success: true,
      location: "Alwar (Offline Mode)",
      current: { temperature: "32 °C", humidity: "65 %", precipitation: "0 mm", windSpeed: "12 km/h" },
      agriAdvisory: "Clear skies predicted. Normal farming activities can proceed."
    });
  }
};

exports.getWeatherForecast = async (req, res) => {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const lat = req.query.lat || DEFAULT_LAT;
  const lon = req.query.lon || DEFAULT_LON;
  const location = req.query.location || DEFAULT_LOCATION_NAME;

  try {
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,precipitation_sum&timezone=auto`;
    const response = await axios.get(weatherUrl);
    const dailyData = response.data?.daily;

    if (dailyData?.time?.length) {
      const daily = dailyData.time.map((dateStr, idx) => {
        const d = new Date(dateStr);
        const rain = dailyData.precipitation_sum?.[idx] || 0;
        const maxTemp = Math.round(dailyData.temperature_2m_max?.[idx] ?? 30);
        const icon = rain > 5 ? '🌧️' : rain > 0.5 ? '🌦️' : maxTemp >= 33 ? '☀️' : '⛅';
        return {
          day: dayNames[d.getDay()],
          temp: `${maxTemp}°C`,
          icon,
        };
      });
      return res.status(200).json({ success: true, location, daily });
    }
  } catch (err) {
    console.error("[weatherController] Forecast fallback:", err.message);
  }

  return res.status(200).json({
    success: true,
    location,
    daily: [
      { day: 'Mon', temp: '32°C', icon: '☀️' },
      { day: 'Tue', temp: '30°C', icon: '⛅' },
      { day: 'Wed', temp: '28°C', icon: '🌦️' },
      { day: 'Thu', temp: '31°C', icon: '☀️' },
      { day: 'Fri', temp: '33°C', icon: '☀️' },
      { day: 'Sat', temp: '34°C', icon: '☀️' },
      { day: 'Sun', temp: '32°C', icon: '⛅' },
    ],
  });
};
