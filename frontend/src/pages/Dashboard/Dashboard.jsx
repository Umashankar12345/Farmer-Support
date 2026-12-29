import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Maximize2,
  Layers,
  CloudSun,
  Satellite,
  Store,
  IndianRupee,
  MapPin,
  Bot,
  ArrowUpRight,
  AlertTriangle,
} from 'lucide-react';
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

const DARK_TOOLTIP = {
  backgroundColor: '#092B20',
  borderColor: 'rgba(32, 201, 151, 0.3)',
  borderRadius: '10px',
  color: '#F4F7F2',
  fontSize: '12px',
};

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
  const [yieldBaseline, setYieldBaseline] = useState(null);
  const [pestAlerts, setPestAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  const getUser = () => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  };
  const userObj = getUser();
  const userId = userObj.id || userObj._id || null;
  const farmerName = userObj.firstName || userObj.name || 'Farmer';

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      const token = localStorage.getItem('token');

      const [weatherRes, mandiRes, pestRes, yieldRes] = await Promise.allSettled([
        fetchLiveWeatherData(farmerLocation.state, farmerLocation.district, {
          lat: farmerLocation.lat,
          lon: farmerLocation.lon,
          label: `${farmerLocation.district}, ${farmerLocation.state}`,
        }),
        fetch('/api/market/prices').then((r) => r.json()),
        fetch('/api/pest-alerts').then((r) => r.json()),
        fetch(`/api/yield/prediction?cropName=Wheat&area=2.5${userId ? `&userId=${userId}` : ''}`).then((r) =>
          r.json()
        ),
      ]);

      if (!active) return;

      if (weatherRes.status === 'fulfilled' && weatherRes.value) setWeather(weatherRes.value);
      else setWeather(null);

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

      if (yieldRes.status === 'fulfilled' && yieldRes.value?.success) {
        setYieldBaseline(yieldRes.value);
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
  }, [farmerLocation.lat, farmerLocation.lon, farmerLocation.state, farmerLocation.district, userId]);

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
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const bounds = [];
    fields.forEach((f) => {
      const coords = f.geoJson?.geometry?.coordinates?.[0];
      if (Array.isArray(coords) && coords.length >= 4) {
        const latLngs = coords.map(([lon, lat]) => [lat, lon]);
        L.polygon(latLngs, { color: '#20C997', fillColor: '#20C997', fillOpacity: 0.25, weight: 2 })
          .addTo(map)
          .bindPopup(`<strong>${f.fieldName}</strong><br/>${f.cropName} · ${f.areaHectares} Ha`);
        latLngs.forEach((pt) => bounds.push(pt));
      }
    });

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [24, 24] });
    } else {
      L.circleMarker([farmerLocation.lat, farmerLocation.lon], {
        radius: 9,
        color: '#20C997',
        fillColor: '#B6D96B',
        fillOpacity: 0.85,
        weight: 2,
      })
        .addTo(map)
        .bindPopup(`<strong>${farmerLocation.district}, ${farmerLocation.state}</strong>`);
    }

    mapInstanceRef.current = map;
    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [farmerLocation.lat, farmerLocation.lon, farmerLocation.district, farmerLocation.state, fields]);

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
    name: p.crop.split('(')[0].trim().slice(0, 12),
    modal: p.modalPrice,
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
            label: 'Financials',
            Expenditure: expenseSummary.total ?? 0,
            Revenue: roi.hasFields ? roi.totalRevenue : 0,
          },
        ]
      : [];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-[#20C997]/20 shadow-xl bg-[#092B20]">
        <img
          src={HERO_IMAGE}
          alt="Indian agricultural farmland"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="relative z-10 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#071B16]/95 via-[#092B20]/85 to-[#092B20]/60">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#B6D96B]">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {farmerLocation.district}, {farmerLocation.state} · {farmerLocation.lat.toFixed(2)}°N, {farmerLocation.lon.toFixed(2)}°E
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#F4F7F2] tracking-tight mt-1.5 font-['Manrope']">
              Welcome back, {farmerName}
            </h1>
            <p className="text-xs sm:text-sm text-[#A4B5AA] mt-1 max-w-xl">
              {weather
                ? `Current conditions: ${weather.temp}, ${weather.humidity} humidity, wind ${weather.wind}. `
                : 'Weather telemetry awaiting connection. '}
              {fields.length > 0
                ? `${fields.length} registered field(s) spanning ${totalAreaHa.toFixed(2)} Ha.`
                : 'Register your farm fields to unlock personalized NDVI and ROI intelligence.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-[#102C23]/90 hover:bg-[#15382B] border border-[#20C997]/25 text-[#F4F7F2] text-xs font-semibold transition-colors"
            >
              Change Location
            </button>
            <button
              type="button"
              onClick={() => navigate('/query')}
              className="px-4 py-2 rounded-lg bg-[#20C997] hover:bg-[#18b083] text-[#071B16] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Ask AI Assistant</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KpiCard
          icon={Maximize2}
          title="Registered Area"
          value={fields.length > 0 ? `${totalAreaHa.toFixed(2)} Ha` : 'Data unavailable'}
          subtitle={fields.length > 0 ? 'MongoDB Field Registry' : 'No fields registered'}
          source={fields.length > 0 ? DATA_SOURCE.DATABASE : DATA_SOURCE.UNAVAILABLE}
          onClick={() => navigate('/farms')}
        />
        <KpiCard
          icon={Layers}
          title="Active Fields"
          value={loading ? '...' : String(fields.length)}
          subtitle={fields.length > 0 ? fields.map((f) => f.cropName).slice(0, 2).join(', ') : 'Add a field to track'}
          source={DATA_SOURCE.DATABASE}
          onClick={() => navigate('/farms')}
        />
        <KpiCard
          icon={CloudSun}
          title="Current Weather"
          value={weather?.temp || 'Data unavailable'}
          subtitle={weather ? `${weather.humidity} RH · ${weather.wind}` : 'Weather feed unavailable'}
          source={weather?.dataSource || DATA_SOURCE.UNAVAILABLE}
          onClick={() => navigate('/weather')}
        />
        <KpiCard
          icon={Satellite}
          title="Crop Health (NDVI)"
          value={ndviLatest.value != null ? ndviLatest.value.toFixed(3) : 'Data unavailable'}
          subtitle={ndviLatest.date ? `Observed ${ndviLatest.date}` : 'Register AgroMonitoring polygon'}
          source={ndviLatest.source}
          onClick={() => navigate('/ndvi')}
        />
        <KpiCard
          icon={Store}
          title="Mandi Market Price"
          value={topMandi ? topMandi.price : 'Data unavailable'}
          subtitle={topMandi ? `${topMandi.crop} · ${topMandi.market}` : 'Mandi feed unavailable'}
          source={mandi.source}
          onClick={() => navigate('/market-explorer')}
        />
        <KpiCard
          icon={IndianRupee}
          title="Est. Farm Revenue"
          value={roi.hasFields ? `₹${roi.totalRevenue.toLocaleString('en-IN')}` : 'Data unavailable'}
          subtitle={roi.hasFields ? 'Based on registered fields' : 'Requires registered fields'}
          source={roi.hasFields ? DATA_SOURCE.DATABASE : DATA_SOURCE.UNAVAILABLE}
          onClick={() => navigate('/roi')}
        />
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Mandi Price History (Modal / Max)"
          subtitle={mandi.lastUpdated ? `Updated ${new Date(mandi.lastUpdated).toLocaleString('en-IN')}` : 'AGMARKNET wholesale feed'}
          source={mandi.source}
          action={
            <button
              type="button"
              onClick={() => navigate('/market-explorer')}
              className="text-xs font-semibold text-[#20C997] hover:underline inline-flex items-center gap-1"
            >
              <span>Market Intel</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          {mandiChartData.length === 0 ? (
            <EmptyState title="Data unavailable" description="Live mandi market records could not be retrieved." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mandiChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(164,181,170,0.12)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                  <Tooltip contentStyle={DARK_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#A4B5AA' }} />
                  <Bar dataKey="modal" fill="#20C997" name="Modal (₹/qtl)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="max" fill="#B6D96B" name="Max (₹/qtl)" radius={[4, 4, 0, 0]} />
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
              className="text-xs font-semibold text-[#20C997] hover:underline inline-flex items-center gap-1"
            >
              <span>Full Forecast</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          {weatherChartData.length === 0 ? (
            <EmptyState title="Data unavailable" description="Weather forecast data is currently unavailable." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weatherChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(164,181,170,0.12)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#A4B5AA' }} unit="°C" />
                  <Tooltip contentStyle={DARK_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#A4B5AA' }} />
                  <Line type="monotone" dataKey="maxTemp" stroke="#B6D96B" strokeWidth={2.5} name="Max Temp (°C)" />
                  <Line type="monotone" dataKey="minTemp" stroke="#20C997" strokeWidth={2} name="Min Temp (°C)" />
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
              className="text-xs font-semibold text-[#20C997] hover:underline inline-flex items-center gap-1"
            >
              <span>Farm ROI</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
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
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(164,181,170,0.12)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                  <Tooltip contentStyle={DARK_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#A4B5AA' }} />
                  <Bar dataKey="Expenditure" fill="#F06B72" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Revenue" fill="#20C997" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Registered Fields & Yield Context"
          subtitle={
            yieldBaseline?.farmerPredictionAvailable
              ? `Farmer Yield Model (${yieldBaseline.data?.cropName})`
              : 'Regional baseline reference until harvests are logged'
          }
          source={fields.length > 0 ? DATA_SOURCE.DATABASE : DATA_SOURCE.STATIC_REFERENCE}
          action={
            <button
              type="button"
              onClick={() => navigate('/farms')}
              className="text-xs font-semibold text-[#20C997] hover:underline inline-flex items-center gap-1"
            >
              <span>Manage Fields</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          {fields.length === 0 ? (
            <EmptyState
              title="No fields registered"
              description="Register your first field in My Farms to track crop stages, soil tests, and satellite polygons."
              action={
                <button
                  type="button"
                  onClick={() => navigate('/farms')}
                  className="px-4 py-2 rounded-lg bg-[#20C997] text-[#071B16] text-xs font-bold"
                >
                  Register Field
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#20C997]/15 text-[#A4B5AA] uppercase text-[10px]">
                  <tr>
                    <th className="py-2 pr-3">Field</th>
                    <th className="py-2 pr-3">Crop</th>
                    <th className="py-2 pr-3">Area</th>
                    <th className="py-2">Satellite Polygon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#20C997]/10">
                  {fields.map((f) => (
                    <tr key={f._id} className="hover:bg-[#15382B]/60">
                      <td className="py-2.5 pr-3 font-semibold text-[#F4F7F2]">{f.fieldName}</td>
                      <td className="py-2.5 pr-3 text-[#A4B5AA]">{f.cropName}</td>
                      <td className="py-2.5 pr-3 text-[#A4B5AA]">{f.areaHectares} Ha</td>
                      <td className="py-2.5">
                        {f.agroPolygonId ? (
                          <span className="text-[#20C997] font-semibold">Registered</span>
                        ) : (
                          <span className="text-[#A4B5AA]/70">Not registered</span>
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

      {/* Farm Intelligence: Map + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard
          title="Farm Location & Polygon Map"
          subtitle={`${farmerLocation.district}, ${farmerLocation.state}`}
          source={DATA_SOURCE.LIVE_API}
          className="lg:col-span-2"
        >
          <div ref={mapContainerRef} className="h-64 w-full rounded-xl border border-[#20C997]/20 z-0" />
        </SectionCard>

        <SectionCard
          title="Active Pest & Weather Advisories"
          subtitle="MongoDB PestAlert registry"
          source={DATA_SOURCE.DATABASE}
          action={
            <button
              type="button"
              onClick={() => navigate('/pest')}
              className="text-xs font-semibold text-[#20C997] hover:underline"
            >
              View All →
            </button>
          }
        >
          {pestAlerts.length === 0 ? (
            <EmptyState
              title="No active pest alerts"
              description="No active regional pest warnings are currently recorded."
            />
          ) : (
            <div className="space-y-3">
              {pestAlerts.slice(0, 4).map((alert) => (
                <div key={alert._id} className="p-3 rounded-lg border border-[#F5B942]/25 bg-[#092B20]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F4F7F2] inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#F5B942]" />
                      {alert.title || alert.pestName}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F5B942]/15 text-[#F5B942]">
                      {alert.severity || 'Moderate'}
                    </span>
                  </div>
                  <p className="text-xs text-[#A4B5AA] mt-1">{alert.description || alert.advisory}</p>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Location Modal */}
      {isLocationModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsLocationModalOpen(false)}
        >
          <div
            className="bg-[#102C23] rounded-2xl border border-[#20C997]/25 shadow-2xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#F4F7F2]">Update Farm Location</h3>
            <p className="text-xs text-[#A4B5AA]">
              Detect GPS coordinates via OpenStreetMap Nominatim reverse geocoding or enter location manually.
            </p>
            <button
              type="button"
              onClick={handleUseGPS}
              className="w-full py-2.5 rounded-lg bg-[#20C997] hover:bg-[#18b083] text-[#071B16] text-xs font-bold transition-colors"
            >
              Auto-Detect GPS Location
            </button>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={farmerLocation.state}
                onChange={(e) => setFarmerLocation({ ...farmerLocation, state: e.target.value })}
                placeholder="State"
                className="px-3 py-2 text-xs border border-[#20C997]/25 bg-[#092B20] text-[#F4F7F2] rounded-lg"
              />
              <input
                type="text"
                value={farmerLocation.district}
                onChange={(e) => setFarmerLocation({ ...farmerLocation, district: e.target.value })}
                placeholder="District"
                className="px-3 py-2 text-xs border border-[#20C997]/25 bg-[#092B20] text-[#F4F7F2] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#20C997]/25 text-xs font-semibold text-[#A4B5AA]"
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
                className="px-4 py-2 rounded-lg bg-[#20C997] text-[#071B16] text-xs font-bold"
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
