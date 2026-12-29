import React, { useState, useEffect, useCallback, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Satellite, RefreshCw, MapPin } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiRequest } from '../../services/api';
import DataSourceBadge from '../../components/UI/DataSourceBadge';
import EmptyState from '../../components/UI/EmptyState';
import { DATA_SOURCE } from '../../constants/dataSource';

const toInputDate = (date) => date.toISOString().split('T')[0];

const DARK_TOOLTIP = {
  backgroundColor: '#092B20',
  borderColor: 'rgba(32, 201, 151, 0.3)',
  borderRadius: '10px',
  color: '#F4F7F2',
  fontSize: '12px',
};

export default function NDVISatellite({ farmId: propFarmId }) {
  const today = new Date();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400 * 1000);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  const [fields, setFields] = useState([]);
  const [selectedFarmId, setSelectedFarmId] = useState(propFarmId || '');
  const [startDate, setStartDate] = useState(toInputDate(thirtyDaysAgo));
  const [endDate, setEndDate] = useState(toInputDate(today));

  const [loading, setLoading] = useState(true);
  const [ndviResponse, setNdviResponse] = useState(null);
  const [error, setError] = useState(null);

  const [showPolygonForm, setShowPolygonForm] = useState(false);
  const [polygonCoordsText, setPolygonCoordsText] = useState(
    '[[[75.850, 30.900], [75.855, 30.900], [75.855, 30.905], [75.850, 30.905], [75.850, 30.900]]]'
  );
  const [registering, setRegistering] = useState(false);

  const loadFields = useCallback(async () => {
    try {
      const res = await apiRequest('/fields');
      const list = res.fields || [];
      setFields(list);
      if (!propFarmId && list.length > 0) {
        setSelectedFarmId((prev) => prev || list[0]._id);
      }
    } catch (err) {
      setError(err.message || 'Unable to load farm fields.');
    }
  }, [propFarmId]);

  useEffect(() => {
    loadFields();
  }, [loadFields]);

  const fetchSatelliteData = useCallback(async () => {
    if (!selectedFarmId) {
      setLoading(false);
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const startUnix = Math.floor(new Date(`${startDate}T00:00:00Z`).getTime() / 1000);
    const rawEndUnix = Math.floor(new Date(`${endDate}T23:59:59Z`).getTime() / 1000);
    const endUnix = endDate === toInputDate(new Date()) ? Math.min(rawEndUnix, nowSec) : rawEndUnix;

    try {
      setLoading(true);
      setError(null);
      const data = await apiRequest(
        `/satellite/ndvi/${selectedFarmId}?start=${startUnix}&end=${endUnix}`
      );
      setNdviResponse(data);
    } catch (err) {
      setNdviResponse(null);
      setError(err.message || 'Failed to fetch satellite NDVI data.');
    } finally {
      setLoading(false);
    }
  }, [selectedFarmId, startDate, endDate]);

  useEffect(() => {
    fetchSatelliteData();
  }, [fetchSatelliteData]);

  const selectedField = fields.find((f) => f._id === selectedFarmId);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const coords = selectedField?.geoJson?.geometry?.coordinates?.[0];
    const hasPoly = Array.isArray(coords) && coords.length >= 4;
    const defaultCenter = hasPoly ? [coords[0][1], coords[0][0]] : [30.901, 75.8573];

    const map = L.map(mapContainerRef.current, {
      center: defaultCenter,
      zoom: 14,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    if (hasPoly) {
      const latLngs = coords.map(([lon, lat]) => [lat, lon]);
      const poly = L.polygon(latLngs, {
        color: '#20C997',
        fillColor: '#B6D96B',
        fillOpacity: 0.3,
        weight: 2.5,
      }).addTo(map);
      poly.bindPopup(
        `<strong>${selectedField.fieldName}</strong><br/>Polygon: ${selectedField.agroPolygonId || 'Registered'}`
      );
      map.fitBounds(poly.getBounds(), { padding: [30, 30] });
    }

    mapInstanceRef.current = map;
    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [selectedField]);

  const handleRegisterPolygon = async (e) => {
    e.preventDefault();
    if (!selectedFarmId) return;
    try {
      setRegistering(true);
      setError(null);
      const coordinates = JSON.parse(polygonCoordsText);
      await apiRequest('/satellite/polygons', 'POST', {
        farmId: selectedFarmId,
        coordinates,
      });
      setShowPolygonForm(false);
      await loadFields();
      await fetchSatelliteData();
    } catch (err) {
      setError(err.message || 'Polygon registration failed.');
    } finally {
      setRegistering(false);
    }
  };

  const history = ndviResponse?.history || [];
  const chartData = history.map((item) => ({
    dateLabel: item.dt
      ? new Date(item.dt * 1000).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: '2-digit',
        })
      : 'N/A',
    mean: item.data?.mean != null ? Number(item.data.mean.toFixed(3)) : null,
    median: item.data?.median != null ? Number(item.data.median.toFixed(3)) : null,
    min: item.data?.min != null ? Number(item.data.min.toFixed(3)) : null,
    max: item.data?.max != null ? Number(item.data.max.toFixed(3)) : null,
  }));

  const latestObs = history.length > 0 ? history[history.length - 1] : null;
  const statusSource = error
    ? DATA_SOURCE.UNAVAILABLE
    : ndviResponse
    ? DATA_SOURCE.LIVE_API
    : DATA_SOURCE.UNAVAILABLE;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#20C997]/15 border border-[#20C997]/30 flex items-center justify-center text-[#20C997]">
              <Satellite className="w-4 h-4" />
            </div>
            <h1 className="text-xl font-bold text-[#F4F7F2] tracking-tight font-['Manrope']">
              Satellite & NDVI Intelligence
            </h1>
            <DataSourceBadge source={statusSource} />
          </div>
          <p className="text-xs text-[#A4B5AA] mt-1">
            AgroMonitoring Sentinel-2 / Landsat historical vegetation index & polygon telemetry
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {fields.length > 0 && (
            <select
              value={selectedFarmId}
              onChange={(e) => setSelectedFarmId(e.target.value)}
              className="h-9 text-xs bg-[#102C23] border border-[#20C997]/25 rounded-lg px-3 font-semibold text-[#F4F7F2]"
            >
              {fields.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.fieldName} ({f.cropName})
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 text-xs bg-[#102C23] border border-[#20C997]/25 rounded-lg px-2.5 text-[#F4F7F2]"
          />
          <input
            type="date"
            value={endDate}
            max={toInputDate(new Date())}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-9 text-xs bg-[#102C23] border border-[#20C997]/25 rounded-lg px-2.5 text-[#F4F7F2]"
          />
          <button
            type="button"
            onClick={fetchSatelliteData}
            disabled={loading || !selectedFarmId}
            className="h-9 bg-[#15382B] hover:bg-[#1a4736] border border-[#20C997]/25 text-[#F4F7F2] text-xs font-semibold px-3.5 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#20C997]" />
            <span>Refresh</span>
          </button>
          {selectedFarmId && (
            <button
              type="button"
              onClick={() => setShowPolygonForm((v) => !v)}
              className="h-9 bg-[#20C997] hover:bg-[#18b083] text-[#071B16] text-xs font-bold px-3.5 rounded-lg inline-flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{showPolygonForm ? 'Close Form' : 'Register Polygon'}</span>
            </button>
          )}
        </div>
      </div>

      {showPolygonForm && (
        <form
          onSubmit={handleRegisterPolygon}
          className="bg-[#102C23] border border-[#20C997]/30 p-5 rounded-xl space-y-3"
        >
          <h2 className="text-sm font-bold text-[#F4F7F2]">Register AgroMonitoring GeoJSON Polygon</h2>
          <p className="text-xs text-[#A4B5AA]">
            Closed GeoJSON Polygon coordinates (<code>[[[lon, lat], ...]]</code>):
          </p>
          <textarea
            rows={3}
            value={polygonCoordsText}
            onChange={(e) => setPolygonCoordsText(e.target.value)}
            className="w-full font-mono text-xs p-3 border border-[#20C997]/25 rounded-lg bg-[#092B20] text-[#F4F7F2]"
          />
          <button
            type="submit"
            disabled={registering}
            className="bg-[#20C997] hover:bg-[#18b083] text-[#071B16] text-xs font-bold px-4 py-2 rounded-lg disabled:opacity-50"
          >
            {registering ? 'Registering...' : 'Save Polygon to AgroMonitoring'}
          </button>
        </form>
      )}

      {/* Large Interactive Polygon Map + Vegetation Color Scale */}
      <div className="bg-[#102C23] border border-[#20C997]/15 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#F4F7F2]">
              Registered Farm Polygon Map
            </h2>
            <p className="text-xs text-[#A4B5AA]">
              {selectedField?.agroPolygonId
                ? `Polygon ID: ${selectedField.agroPolygonId}`
                : 'No GeoJSON polygon registered for this field yet'}
            </p>
          </div>
          {latestObs?.date && (
            <span className="text-xs text-[#B6D96B] font-semibold">
              Latest Observation: {new Date(latestObs.date).toLocaleDateString('en-IN')} ({latestObs.source})
            </span>
          )}
        </div>
        <div ref={mapContainerRef} className="h-72 w-full rounded-xl border border-[#20C997]/20 z-0" />
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#A4B5AA] mb-1.5">
            NDVI Vegetation Scale
          </div>
          <div className="h-2.5 rounded-full bg-gradient-to-r from-[#F06B72] via-[#F5B942] via-[#B6D96B] to-[#20C997] w-full" />
          <div className="flex justify-between text-[10px] text-[#A4B5AA] mt-1 font-mono">
            <span>0.0 Bare Soil</span>
            <span>0.2 Sparse</span>
            <span>0.5 Moderate</span>
            <span>0.8 Dense</span>
            <span>1.0 Peak Canopy</span>
          </div>
        </div>
      </div>

      {!selectedFarmId && !loading && (
        <EmptyState
          title="No farm fields registered"
          description="Add a field in My Farms first, then register its AgroMonitoring polygon to view historical NDVI."
        />
      )}

      {loading && (
        <div className="p-10 text-center text-xs text-[#20C997] bg-[#102C23] rounded-xl border border-[#20C997]/15">
          Fetching AgroMonitoring historical NDVI observations...
        </div>
      )}

      {!loading && error && (
        <div className="bg-[#F06B72]/15 border border-[#F06B72]/35 text-[#F06B72] p-5 rounded-xl text-xs">
          <div className="font-bold text-sm mb-1">Satellite Data Unavailable</div>
          <div>{error}</div>
        </div>
      )}

      {!loading && !error && ndviResponse && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#102C23] p-4 rounded-xl border border-[#20C997]/15">
              <div className="text-[10px] font-bold text-[#A4B5AA] uppercase">Field</div>
              <div className="text-base font-bold text-[#F4F7F2] mt-1">{ndviResponse.field?.name}</div>
              <div className="text-xs text-[#A4B5AA]">
                {ndviResponse.field?.crop} · {ndviResponse.field?.areaHa} Ha
              </div>
            </div>
            <div className="bg-[#102C23] p-4 rounded-xl border border-[#20C997]/15">
              <div className="text-[10px] font-bold text-[#A4B5AA] uppercase">Observations</div>
              <div className="text-2xl font-bold text-[#20C997] mt-1">{ndviResponse.count}</div>
            </div>
            <div className="bg-[#102C23] p-4 rounded-xl border border-[#20C997]/15">
              <div className="text-[10px] font-bold text-[#A4B5AA] uppercase">Latest Mean NDVI</div>
              <div className="text-2xl font-bold text-[#B6D96B] mt-1">
                {latestObs?.data?.mean != null ? latestObs.data.mean.toFixed(3) : '—'}
              </div>
            </div>
            <div className="bg-[#102C23] p-4 rounded-xl border border-[#20C997]/15">
              <div className="text-[10px] font-bold text-[#A4B5AA] uppercase">Source & Cloud</div>
              <div className="text-sm font-bold text-[#F4F7F2] mt-1 uppercase">
                {latestObs?.source || '—'} (z{latestObs?.zoom ?? '—'})
              </div>
              <div className="text-xs text-[#A4B5AA]">
                Cloud: {latestObs?.cl ?? '—'}% · Coverage: {latestObs?.dc ?? '—'}%
              </div>
            </div>
          </div>

          <div className="bg-[#102C23] p-6 rounded-xl border border-[#20C997]/15">
            <h2 className="text-sm font-bold text-[#F4F7F2] mb-4">
              Historical NDVI Timeline (Mean / Median / Min / Max)
            </h2>
            {chartData.length === 0 ? (
              <EmptyState
                title="No satellite observations"
                description={ndviResponse.message || 'No NDVI observations found for the selected date range.'}
              />
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(164,181,170,0.12)" />
                    <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                    <Tooltip contentStyle={DARK_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: '11px', color: '#A4B5AA' }} />
                    <Line type="monotone" dataKey="mean" stroke="#20C997" strokeWidth={2.5} name="Mean NDVI" />
                    <Line type="monotone" dataKey="median" stroke="#B6D96B" strokeWidth={2} name="Median NDVI" />
                    <Line type="monotone" dataKey="max" stroke="#38bdf8" strokeDasharray="4 4" name="Max NDVI" />
                    <Line type="monotone" dataKey="min" stroke="#F06B72" strokeDasharray="4 4" name="Min NDVI" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {history.length > 0 && (
            <div className="bg-[#102C23] rounded-xl border border-[#20C997]/15 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#092B20] border-b border-[#20C997]/15 text-[#A4B5AA] uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Observation Date</th>
                    <th className="p-3">Source</th>
                    <th className="p-3">Mean</th>
                    <th className="p-3">Median</th>
                    <th className="p-3">Min / Max</th>
                    <th className="p-3">P25 / P75</th>
                    <th className="p-3">Std / Pixels</th>
                    <th className="p-3">Cloud / Data %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#20C997]/10">
                  {history.map((obs) => (
                    <tr key={obs.dt} className="hover:bg-[#15382B]/50">
                      <td className="p-3 font-semibold text-[#F4F7F2]">
                        {new Date(obs.dt * 1000).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="p-3 uppercase text-[#A4B5AA]">
                        {obs.source || '—'} (z{obs.zoom ?? '—'})
                      </td>
                      <td className="p-3 font-mono font-bold text-[#20C997]">{obs.data?.mean?.toFixed(3) ?? '—'}</td>
                      <td className="p-3 font-mono text-[#B6D96B]">{obs.data?.median?.toFixed(3) ?? '—'}</td>
                      <td className="p-3 font-mono text-[#A4B5AA]">
                        {obs.data?.min?.toFixed(3) ?? '—'} / {obs.data?.max?.toFixed(3) ?? '—'}
                      </td>
                      <td className="p-3 font-mono text-[#A4B5AA]">
                        {obs.data?.p25?.toFixed(3) ?? '—'} / {obs.data?.p75?.toFixed(3) ?? '—'}
                      </td>
                      <td className="p-3 font-mono text-[#A4B5AA]">
                        {obs.data?.std?.toFixed(3) ?? '—'} / {obs.data?.num ?? '—'}
                      </td>
                      <td className="p-3 text-[#A4B5AA]">
                        {obs.cl ?? '—'}% / {obs.dc ?? '—'}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
