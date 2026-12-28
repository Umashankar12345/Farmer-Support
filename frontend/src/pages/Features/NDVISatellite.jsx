import React, { useState, useEffect, useCallback } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { apiRequest } from "../../services/api";

const toInputDate = (date) => date.toISOString().split("T")[0];

export default function NDVISatellite({ farmId: propFarmId }) {
  const today = new Date();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400 * 1000);

  const [fields, setFields] = useState([]);
  const [selectedFarmId, setSelectedFarmId] = useState(propFarmId || "");
  const [startDate, setStartDate] = useState(toInputDate(thirtyDaysAgo));
  const [endDate, setEndDate] = useState(toInputDate(today));

  const [loading, setLoading] = useState(true);
  const [ndviResponse, setNdviResponse] = useState(null);
  const [error, setError] = useState(null);

  const [showPolygonForm, setShowPolygonForm] = useState(false);
  const [polygonCoordsText, setPolygonCoordsText] = useState(
    "[[[76.61, 27.55], [76.62, 27.55], [76.62, 27.56], [76.61, 27.56], [76.61, 27.55]]]"
  );
  const [registering, setRegistering] = useState(false);

  useEffect(() => {
    const loadFields = async () => {
      try {
        const res = await apiRequest("/fields");
        const list = res.fields || [];
        setFields(list);
        if (!propFarmId && list.length > 0) {
          setSelectedFarmId(list[0]._id);
        }
      } catch (err) {
        setError(err.message || "Unable to load farm fields.");
      }
    };
    loadFields();
  }, [propFarmId]);

  const fetchSatelliteData = useCallback(async () => {
    if (!selectedFarmId) {
      setLoading(false);
      return;
    }

    const startUnix = Math.floor(new Date(`${startDate}T00:00:00Z`).getTime() / 1000);
    const endUnix = Math.floor(new Date(`${endDate}T23:59:59Z`).getTime() / 1000);

    try {
      setLoading(true);
      setError(null);
      const data = await apiRequest(
        `/satellite/ndvi/${selectedFarmId}?start=${startUnix}&end=${endUnix}`
      );
      setNdviResponse(data);
    } catch (err) {
      setNdviResponse(null);
      setError(err.message || "Failed to fetch satellite NDVI data.");
    } finally {
      setLoading(false);
    }
  }, [selectedFarmId, startDate, endDate]);

  useEffect(() => {
    fetchSatelliteData();
  }, [fetchSatelliteData]);

  const handleRegisterPolygon = async (e) => {
    e.preventDefault();
    if (!selectedFarmId) return;
    try {
      setRegistering(true);
      setError(null);
      const coordinates = JSON.parse(polygonCoordsText);
      await apiRequest("/satellite/polygons", "POST", {
        farmId: selectedFarmId,
        coordinates,
      });
      setShowPolygonForm(false);
      await fetchSatelliteData();
    } catch (err) {
      setError(err.message || "Polygon registration failed.");
    } finally {
      setRegistering(false);
    }
  };

  const history = ndviResponse?.history || [];
  const chartData = history.map((item) => ({
    dateLabel: item.dt
      ? new Date(item.dt * 1000).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "2-digit",
        })
      : "N/A",
    mean: item.data?.mean != null ? Number(item.data.mean.toFixed(3)) : null,
    median: item.data?.median != null ? Number(item.data.median.toFixed(3)) : null,
    min: item.data?.min != null ? Number(item.data.min.toFixed(3)) : null,
    max: item.data?.max != null ? Number(item.data.max.toFixed(3)) : null,
    cloudPct: item.cl,
    source: item.source,
  }));

  const latestObservation = history.length > 0 ? history[history.length - 1] : null;

  return (
    <div className="p-6 bg-[#f1f5f3] min-h-screen font-sans text-gray-800">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <span>🛰️</span> Historical NDVI Satellite Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            AgroMonitoring Sentinel-2 / Landsat historical vegetation index
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {fields.length > 0 && (
            <select
              value={selectedFarmId}
              onChange={(e) => setSelectedFarmId(e.target.value)}
              className="text-xs bg-white border border-gray-300 rounded-lg px-3 py-2 font-semibold text-slate-700"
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
            className="text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-2"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-2"
          />
          <button
            type="button"
            onClick={fetchSatelliteData}
            disabled={loading || !selectedFarmId}
            className="bg-[#0b1320] hover:bg-[#1e293b] text-white text-xs font-semibold px-4 py-2 rounded-lg transition shadow-sm disabled:opacity-50"
          >
            🔄 Refresh Satellite
          </button>
          {selectedFarmId && (
            <button
              type="button"
              onClick={() => setShowPolygonForm((v) => !v)}
              className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-4 py-2 rounded-lg transition shadow-sm"
            >
              {showPolygonForm ? "Close Polygon Form" : "Register Polygon"}
            </button>
          )}
        </div>
      </div>

      {showPolygonForm && (
        <form
          onSubmit={handleRegisterPolygon}
          className="bg-white border border-emerald-200 p-5 rounded-2xl shadow-sm mb-6"
        >
          <h2 className="text-sm font-bold text-slate-800 mb-2">
            Register AgroMonitoring GeoJSON Polygon
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            Enter closed GeoJSON Polygon coordinates (`[[[lon, lat], ...]]`) for this field:
          </p>
          <textarea
            rows={3}
            value={polygonCoordsText}
            onChange={(e) => setPolygonCoordsText(e.target.value)}
            className="w-full font-mono text-xs p-3 border border-gray-200 rounded-xl mb-3 bg-slate-50"
          />
          <button
            type="submit"
            disabled={registering}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 rounded-lg disabled:opacity-50"
          >
            {registering ? "Registering..." : "Save Polygon to AgroMonitoring"}
          </button>
        </form>
      )}

      {!selectedFarmId && !loading && (
        <div className="bg-white border border-gray-200 p-8 rounded-2xl text-center text-sm text-slate-600">
          No farm fields found. Add a field in <strong>My Farms</strong> first, then register its satellite polygon.
        </div>
      )}

      {loading && (
        <div className="p-12 text-center text-slate-500 font-medium bg-white rounded-2xl border border-gray-200">
          🛰️ Fetching AgroMonitoring historical NDVI observations...
        </div>
      )}

      {!loading && error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-5 rounded-2xl text-sm">
          <div className="font-bold mb-1">Satellite Data Unavailable</div>
          <div className="text-xs">{error}</div>
        </div>
      )}

      {!loading && !error && ndviResponse && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
              <div className="text-[11px] font-bold text-gray-400 uppercase">Field</div>
              <div className="text-base font-bold text-slate-800 mt-1">
                {ndviResponse.field?.name}
              </div>
              <div className="text-xs text-slate-500">
                {ndviResponse.field?.crop} • {ndviResponse.field?.areaHa} Ha
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
              <div className="text-[11px] font-bold text-gray-400 uppercase">Polygon ID</div>
              <div className="text-xs font-mono font-bold text-slate-700 mt-2 break-all">
                {ndviResponse.agroPolygonId}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
              <div className="text-[11px] font-bold text-gray-400 uppercase">Observations</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">
                {ndviResponse.count}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
              <div className="text-[11px] font-bold text-gray-400 uppercase">Latest Mean NDVI</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">
                {latestObservation?.data?.mean != null
                  ? latestObservation.data.mean.toFixed(3)
                  : "—"}
              </div>
              {latestObservation?.source && (
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Source: {latestObservation.source} • Cloud: {latestObservation.cl ?? "—"}%
                </div>
              )}
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-sm font-bold text-slate-800 mb-4">
              Historical NDVI Trend (Mean / Median / Min / Max)
            </h2>
            {chartData.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {ndviResponse.message || "No satellite NDVI observations found for the selected date range."}
              </div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="dateLabel" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="mean" stroke="#16a34a" strokeWidth={2.5} name="Mean NDVI" />
                    <Line type="monotone" dataKey="median" stroke="#0284c7" strokeWidth={2} name="Median NDVI" />
                    <Line type="monotone" dataKey="max" stroke="#15803d" strokeDasharray="4 4" name="Max NDVI" />
                    <Line type="monotone" dataKey="min" stroke="#dc2626" strokeDasharray="4 4" name="Min NDVI" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {history.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-gray-200 text-slate-500 uppercase text-[10px]">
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
                <tbody>
                  {history.map((obs) => (
                    <tr key={obs.dt} className="border-b border-gray-100">
                      <td className="p-3 font-semibold text-slate-800">
                        {new Date(obs.dt * 1000).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="p-3">{obs.source || "—"} (z{obs.zoom ?? "—"})</td>
                      <td className="p-3 font-mono font-bold text-emerald-700">{obs.data?.mean?.toFixed(3) ?? "—"}</td>
                      <td className="p-3 font-mono">{obs.data?.median?.toFixed(3) ?? "—"}</td>
                      <td className="p-3 font-mono">
                        {obs.data?.min?.toFixed(3) ?? "—"} / {obs.data?.max?.toFixed(3) ?? "—"}
                      </td>
                      <td className="p-3 font-mono">
                        {obs.data?.p25?.toFixed(3) ?? "—"} / {obs.data?.p75?.toFixed(3) ?? "—"}
                      </td>
                      <td className="p-3 font-mono">
                        {obs.data?.std?.toFixed(3) ?? "—"} / {obs.data?.num ?? "—"}
                      </td>
                      <td className="p-3">
                        {obs.cl ?? "—"}% / {obs.dc ?? "—"}%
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
