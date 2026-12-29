import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiRequest } from '../../services/api';
import { fetchLiveWeatherData } from '../../services/realWeatherService';
import { DATA_SOURCE } from '../../constants/dataSource';
import KpiCard from '../../components/UI/KpiCard';
import SectionCard from '../../components/UI/SectionCard';
import EmptyState from '../../components/UI/EmptyState';

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1800&q=80';

export default function Dashboard() {
  const navigate = useNavigate();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  const [farmerLocation, setFarmerLocation] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('farmer_location') || '{}');
      return {
        state: saved.state || 'Punjab',
        district: saved.district || 'Ludhiana',
        lat: Number(saved.lat) || 30.901,
        lon: Number(saved.lon) || 75.8573,
      };
    } catch {
      return { state: 'Punjab', district: 'Ludhiana', lat: 30.901, lon: 75.8573 };
    }
  });

  const [fields, setFields] = useState([]);
  const [weather, setWeather] = useState(null);
  const [mandi, setMandi] = useState({ prices: [], source: DATA_SOURCE.UNAVAILABLE, lastUpdated: null });
  const [roi, setRoi] = useState({ hasFields: false, totalRevenue: 0 });
  const [expenseSummary, setExpenseSummary] = useState({ total: null });
  const [ndviLatest, setNdviLatest] = useState({ value: null, date: null, source: DATA_SOURCE.UNAVAILABLE });
  const [pestAlerts, setPestAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  const getUserId = () => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return u.id || u._id || null;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      const userId = getUserId();
      const token = localStorage.getItem('token');

      const [weatherRes, mandiRes, pestRes] = await Promise.allSettled([
        fetchLiveWeatherData(farmerLocation.state, farmerLocation.district, {
          lat: farmerLocation.lat,
          lon: farmerLocation.lon,
          label: `${farmerLocation.district}, ${farmerLocation.state}`,
        }),
        fetch('/api/market/prices').then((r) => r.json()),
        fetch('/api/pest-alerts').then((r) => r.json()),
      ]);

      if (!active) return;

      if (weatherRes.status === 'fulfilled' && weatherRes.value) {
        setWeather(weatherRes.value);
      } else {
        setWeather(null);
      }

      if (mandiRes.status === 'fulfilled' && mandiRes.value?.prices) {
        setMandi({
          prices: mandiRes.value.prices,
          source: mandiRes.value.stale ? DATA_SOURCE.CACHED_API : DATA_SOURCE.LIVE_API,
          lastUpdated: mandiRes.value.lastUpdated,
        });
      }

      if (pestRes.status === 'fulfilled' && Array.isArray(pestRes.value?.alerts)) {
        setPestAlerts(pestRes.value.alerts);
      }

      if (token) {
        const [fieldsRes, expRes, roiRes] = await Promise.allSettled([
          apiRequest('/fields'),
          apiRequest('/expenses/summary'),
          userId ? apiRequest(`/financials/roi/${userId}`) : Promise.resolve(null),
        ]);

        if (!active) return;

        if (fieldsRes.status === 'fulfilled') {
          const list = fieldsRes.value?.fields || [];
          setFields(list);
          if (list.length > 0 && list[0].agroPolygonId) {
            try {
              const sat = await apiRequest(`/satellite/ndvi/${list[0]._id}`);
              const obs = sat.history?.[sat.history.length - 1];
              if (obs?.data?.mean != null) {
                setNdviLatest({
                  value: obs.data.mean,
                  date: obs.date ? new Date(obs.date).toLocaleDateString('en-IN') : null,
                  source: DATA_SOURCE.LIVE_API,
                });
              }
            } catch {
              setNdviLatest({ value: null, date: null, source: DATA_SOURCE.UNAVAILABLE });
            }
          }
        }

        if (expRes.status === 'fulfilled' && expRes.value) {
          setExpenseSummary({ total: Number(expRes.value.total ?? 0) });
        }

        if (roiRes.status === 'fulfilled' && roiRes.value) {
          setRoi({
            hasFields: Boolean(roiRes.value.hasFields),
            totalRevenue: Number(roiRes.value.totalRevenue || 0),
          });
        }
      }

      if (active) setLoading(false);
    };

    loadAll();
    return () => {
      active = false;
    };
  }, [farmerLocation.lat, farmerLocation.lon, farmerLocation.state, farmerLocation.district]);

  // Interactive Leaflet map for Farm Intelligence
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: [farmerLocation.lat, farmerLocation.lon],
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    L.circleMarker([farmerLocation.lat, farmerLocation.lon], {
      radius: 9,
      color: '#064E3B',
      fillColor: '#059669',
      fillOpacity: 0.85,
      weight: 2,
    })
      .addTo(map)
      .bindPopup(
        `<strong>${farmerLocation.district}, ${farmerLocation.state}</strong><br/>${fields.length} registered field(s)`
      );

    mapInstanceRef.current = map;
    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [farmerLocation.lat, farmerLocation.lon, farmerLocation.district, farmerLocation.state, fields.length]);

  const handleUseGPS = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude } = pos.coords;
      try {
        const res = await fetch(`/api/location/reverse?lat=${latitude}&lng=${longitude}`);
        const data = await res.json();
        const nextLoc = {
          state: data.state || farmerLocation.state,
          district: data.district || farmerLocation.district,
          lat: latitude,
          lon: longitude,
        };
        setFarmerLocation(nextLoc);
        localStorage.setItem('farmer_location', JSON.stringify(nextLoc));
        window.dispatchEvent(new Event('farmer_location_change'));
      } catch {
        // Keep coordinates even if reverse geocode fails
        const nextLoc = { ...farmerLocation, lat: latitude, lon: longitude };
        setFarmerLocation(nextLoc);
        localStorage.setItem('farmer_location', JSON.stringify(nextLoc));
      }
      setIsLocationModalOpen(false);
    });
  };

  const totalAreaHa = fields.reduce((sum, f) => sum + Number(f.areaHectares || 0), 0);
  const topMandi = mandi.prices[0];

  const mandiChartData = mandi.prices.slice(0, 6).map((p) => ({
    name: p.crop.split('(')[0].trim().slice(0, 14),
    modal: p.modalPrice,
    min: p.minPrice,
    max: p.maxPrice,
  }));

  const weatherChartData = (weather?.daily || []).slice(0, 7).map((d) => ({
    day: d.dateStr || d.day?.en,
    maxTemp: parseInt(d.tempMax, 10) || null,
    minTemp: parseInt(d.tempMin, 10) || null,
  }));

  const financeChartData =
    expenseSummary.total !== null || roi.hasFields
      ? [
          {
            label: 'Farm Financials',
            Expenditure: expenseSummary.total ?? 0,
            Revenue: roi.hasFields ? roi.totalRevenue : 0,
          },
        ]
      : [];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Subtle Photorealistic Agricultural Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-[#064E3B]">
        <img
          src={HERO_IMAGE}
          alt="Indian agricultural farmland"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="relative z-10 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#064E3B]/95 via-[#064E3B]/80 to-[#064E3B]/60">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-widest text-emerald-200">
              {farmerLocation.district}, {farmerLocation.state} · {farmerLocation.lat.toFixed(2)}°N, {farmerLocation.lon.toFixed(2)}°E
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-1">
              Farm Operations & Agronomic Intelligence
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-xl">
              Live weather telemetry, AGMARKNET mandi pricing, satellite NDVI monitoring, and RAG-grounded AI advisory.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold backdrop-blur-sm transition-colors"
            >
              Change Location
            </button>
            <button
              type="button"
              onClick={() => navigate('/query')}
              className="px-4 py-2 rounded-lg bg-[#059669] hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              Ask AI Assistant
            </button>
          </div>
        </div>
      </div>

      {/* 6 Enterprise KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KpiCard
          title="Registered Area"
          value={fields.length > 0 ? `${totalAreaHa.toFixed(2)} Ha` : 'Data unavailable'}
          subtitle={fields.length > 0 ? 'MongoDB Field Registry' : 'No fields registered'}
          source={fields.length > 0 ? DATA_SOURCE.DATABASE : DATA_SOURCE.UNAVAILABLE}
          onClick={() => navigate('/farms')}
        />
        <KpiCard
          title="Active Fields"
          value={loading ? '...' : String(fields.length)}
          subtitle={fields.length > 0 ? fields.map((f) => f.cropName).slice(0, 2).join(', ') : 'Add a field to track'}
          source={DATA_SOURCE.DATABASE}
          onClick={() => navigate('/farms')}
        />
        <KpiCard
          title="Current Weather"
          value={weather?.temp || 'Data unavailable'}
          subtitle={weather ? `${weather.humidity} RH · ${weather.wind}` : 'Weather feed unavailable'}
          source={weather?.dataSource || DATA_SOURCE.UNAVAILABLE}
          onClick={() => navigate('/weather')}
        />
        <KpiCard
          title="Crop Health (NDVI)"
          value={ndviLatest.value != null ? ndviLatest.value.toFixed(3) : 'Data unavailable'}
          subtitle={ndviLatest.date ? `Observed ${ndviLatest.date}` : 'Register AgroMonitoring polygon'}
          source={ndviLatest.source}
          onClick={() => navigate('/ndvi')}
        />
        <KpiCard
          title="Mandi Market Price"
          value={topMandi ? topMandi.price : 'Data unavailable'}
          subtitle={topMandi ? `${topMandi.crop} · ${topMandi.market}` : 'Mandi feed unavailable'}
          source={mandi.source}
          onClick={() => navigate('/market-explorer')}
        />
        <KpiCard
          title="Est. Farm Revenue"
          value={roi.hasFields ? `₹${roi.totalRevenue.toLocaleString('en-IN')}` : 'Data unavailable'}
          subtitle={roi.hasFields ? 'Based on registered fields' : 'Requires registered fields'}
          source={roi.hasFields ? DATA_SOURCE.DATABASE : DATA_SOURCE.UNAVAILABLE}
          onClick={() => navigate('/roi')}
        />
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Mandi Price Trends (Modal / Min / Max)"
          subtitle={mandi.lastUpdated ? `Updated ${new Date(mandi.lastUpdated).toLocaleString('en-IN')}` : 'Wholesale AGMARKNET feed'}
          source={mandi.source}
          action={
            <button
              type="button"
              onClick={() => navigate('/market-explorer')}
              className="text-xs font-semibold text-[#059669] hover:text-[#064E3B]"
            >
              View All →
            </button>
          }
        >
          {mandiChartData.length === 0 ? (
            <EmptyState title="Data unavailable" description="Live mandi market records could not be retrieved." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mandiChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="modal" fill="#059669" name="Modal (₹/qtl)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="max" fill="#064E3B" name="Max (₹/qtl)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="7-Day Weather Forecast"
          subtitle={weather?.station || `${farmerLocation.district}, ${farmerLocation.state}`}
          source={weather?.dataSource || DATA_SOURCE.UNAVAILABLE}
          action={
            <button
              type="button"
              onClick={() => navigate('/weather')}
              className="text-xs font-semibold text-[#059669] hover:text-[#064E3B]"
            >
              Full Forecast →
            </button>
          }
        >
          {weatherChartData.length === 0 ? (
            <EmptyState title="Data unavailable" description="Weather forecast data is currently unavailable." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weatherChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="°C" />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="maxTemp" stroke="#059669" strokeWidth={2.5} name="Max Temp (°C)" />
                  <Line type="monotone" dataKey="minTemp" stroke="#0284c7" strokeWidth={2} name="Min Temp (°C)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Farm Expenditure vs Estimated Revenue"
          subtitle="Computed from MongoDB Expense & Field records"
          source={financeChartData.length > 0 ? DATA_SOURCE.DATABASE : DATA_SOURCE.UNAVAILABLE}
          action={
            <button
              type="button"
              onClick={() => navigate('/roi')}
              className="text-xs font-semibold text-[#059669] hover:text-[#064E3B]"
            >
              ROI Calculator →
            </button>
          }
        >
          {financeChartData.length === 0 ? (
            <EmptyState
              title="Data unavailable"
              description="Log expenses or register a farm field to compare expenditure against estimated revenue."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Expenditure" fill="#dc2626" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Revenue" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Registered Fields & Crop Health"
          subtitle="Live MongoDB field inventory & AgroMonitoring NDVI status"
          source={fields.length > 0 ? DATA_SOURCE.DATABASE : DATA_SOURCE.UNAVAILABLE}
          action={
            <button
              type="button"
              onClick={() => navigate('/farms')}
              className="text-xs font-semibold text-[#059669] hover:text-[#064E3B]"
            >
              Manage Fields →
            </button>
          }
        >
          {fields.length === 0 ? (
            <EmptyState
              title="No fields registered"
              description="Register your first field in My Farms to track crop stages, soil tests, and satellite NDVI."
              action={
                <button
                  type="button"
                  onClick={() => navigate('/farms')}
                  className="px-4 py-2 rounded-lg bg-[#059669] text-white text-xs font-semibold"
                >
                  Register Field
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="py-2 pr-3">Field</th>
                    <th className="py-2 pr-3">Crop</th>
                    <th className="py-2 pr-3">Area</th>
                    <th className="py-2">Satellite Polygon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fields.map((f) => (
                    <tr key={f._id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{f.fieldName}</td>
                      <td className="py-2.5 pr-3 text-slate-700">{f.cropName}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{f.areaHectares} Ha</td>
                      <td className="py-2.5">
                        {f.agroPolygonId ? (
                          <span className="text-emerald-700 font-semibold">Registered</span>
                        ) : (
                          <span className="text-slate-400">Not registered</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Farm Intelligence: Interactive Map + Pest Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard
          title="Farm Location & Geospatial Map"
          subtitle={`${farmerLocation.district}, ${farmerLocation.state}`}
          source={DATA_SOURCE.LIVE_API}
          className="lg:col-span-2"
        >
          <div ref={mapContainerRef} className="h-64 w-full rounded-xl border border-slate-200 z-0" />
        </SectionCard>

        <SectionCard
          title="Active Pest & Disease Alerts"
          subtitle="Filtered from MongoDB PestAlert registry"
          source={DATA_SOURCE.DATABASE}
          action={
            <button
              type="button"
              onClick={() => navigate('/pest')}
              className="text-xs font-semibold text-[#059669] hover:text-[#064E3B]"
            >
              View Alerts →
            </button>
          }
        >
          {pestAlerts.length === 0 ? (
            <EmptyState
              title="No active pest alerts"
              description="No active regional pest warnings are currently recorded in the database."
            />
          ) : (
            <div className="space-y-3">
              {pestAlerts.slice(0, 4).map((alert) => (
                <div key={alert._id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{alert.title || alert.pestName}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                      {alert.severity || 'Moderate'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{alert.description || alert.advisory}</p>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Location Modal */}
      {isLocationModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsLocationModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">Update Farm Location</h3>
            <p className="text-xs text-slate-500">
              Detect your GPS coordinates using OpenStreetMap Nominatim reverse geocoding or enter coordinates manually.
            </p>
            <button
              type="button"
              onClick={handleUseGPS}
              className="w-full py-2.5 rounded-lg bg-[#059669] hover:bg-[#064E3B] text-white text-xs font-semibold transition-colors"
            >
              Auto-Detect GPS Location
            </button>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={farmerLocation.state}
                onChange={(e) => setFarmerLocation({ ...farmerLocation, state: e.target.value })}
                placeholder="State"
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={farmerLocation.district}
                onChange={(e) => setFarmerLocation({ ...farmerLocation, district: e.target.value })}
                placeholder="District"
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('farmer_location', JSON.stringify(farmerLocation));
                  window.dispatchEvent(new Event('farmer_location_change'));
                  setIsLocationModalOpen(false);
                }}
                className="px-4 py-2 rounded-lg bg-[#064E3B] text-white text-xs font-semibold"
              >
                Save Location
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
