import { useState, useEffect } from 'react';

export function useWeather(location = 'Rajasthan') {
  const [forecast, setForecast] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/weather/forecast?location=${encodeURIComponent(location)}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Weather service unavailable');
        return data;
      })
      .then((data) => {
        if (active && Array.isArray(data.daily)) {
          setForecast(data.daily);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load weather forecast');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [location]);

  return { forecast, loading, error };
}
