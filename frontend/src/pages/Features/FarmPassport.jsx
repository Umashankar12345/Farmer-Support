import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../services/api';
import { DATA_SOURCE } from '../../constants/dataSource';
import './Features.css';

const FarmPassport = () => {
  const [fields, setFields] = useState([]);
  const [selectedField, setSelectedField] = useState(null);
  const [ndviObservation, setNdviObservation] = useState(null);
  const [ndviStatus, setNdviStatus] = useState(DATA_SOURCE.UNAVAILABLE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadPassport = async () => {
      try {
        setLoading(true);
        const res = await apiRequest('/fields');
        const list = res.fields || [];
        setFields(list);
        if (list.length > 0) {
          setSelectedField(list[0]);
        }
      } catch (err) {
        setError(err.message || 'Unable to load farm passport');
      } finally {
        setLoading(false);
      }
    };
    loadPassport();
  }, []);

  useEffect(() => {
    if (!selectedField?._id) return;
    const loadNdvi = async () => {
      try {
        const res = await apiRequest(`/satellite/ndvi/${selectedField._id}`);
        const latest = res.history && res.history.length > 0 ? res.history[res.history.length - 1] : null;
        setNdviObservation(latest);
        setNdviStatus(latest ? DATA_SOURCE.LIVE_API : DATA_SOURCE.UNAVAILABLE);
      } catch {
        setNdviObservation(null);
        setNdviStatus(DATA_SOURCE.UNAVAILABLE);
      }
    };
    loadNdvi();
  }, [selectedField]);

  if (loading) {
    return <div className="features-root f-page p-8 text-center text-sm text-gray-500">Loading Digital Farm Passport...</div>;
  }

  if (error) {
    return <div className="features-root f-page p-8 text-center text-sm text-red-600">{error}</div>;
  }

  if (!selectedField) {
    return (
      <div className="features-root f-page">
        <div className="page-hdr">
          <div>
            <div className="page-title">🆔 Digital Farm Passport</div>
            <div className="page-sub">Verified farm identity backed by MongoDB & AgroMonitoring</div>
          </div>
        </div>
        <div className="f-card p-8 text-center text-sm text-gray-600">
          No farm registered yet. Add a farm in <strong>My Farms</strong> to generate your Digital Farm Passport.
        </div>
      </div>
    );
  }

  const latestMean = ndviObservation?.data?.mean;

  return (
    <div className="features-root f-page">
      <div className="page-hdr">
        <div>
          <div className="page-title">🆔 Digital Farm Passport</div>
          <div className="page-sub">Source: {DATA_SOURCE.DATABASE} · Satellite: {ndviStatus}</div>
        </div>
        {fields.length > 1 && (
          <select
            value={selectedField._id}
            onChange={(e) => setSelectedField(fields.find((f) => f._id === e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-gray-300 bg-white font-semibold"
          >
            {fields.map((f) => (
              <option key={f._id} value={f._id}>{f.fieldName}</option>
            ))}
          </select>
        )}
      </div>

      <div className="g21">
        <div className="passport">
          <div className="pp-header">
            <div>
              <div className="pp-id">FARM PASSPORT · ID: {selectedField._id}</div>
              <div className="pp-name">{selectedField.fieldName} ({selectedField.cropName})</div>
              <div className="pp-loc">📍 {selectedField.location || 'Location not set'}</div>
            </div>
            <div className="pp-qr">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(`FarmPassport_${selectedField._id}`)}`}
                alt="QR Code"
                style={{ width: '60px', height: '60px', borderRadius: '4px', border: '2px solid white' }}
              />
            </div>
          </div>
          <div style={{ height: '1px', background: 'rgba(255,255,255,.1)', marginBottom: '14px' }}></div>
          <div className="pp-grid">
            <div className="pp-stat"><div className="pp-stat-lbl">Area</div><div className="pp-stat-val">{selectedField.areaHectares} Hectares</div></div>
            <div className="pp-stat"><div className="pp-stat-lbl">Current Crop</div><div className="pp-stat-val">{selectedField.cropName}</div></div>
            <div className="pp-stat">
              <div className="pp-stat-lbl">NDVI Score</div>
              <div className="pp-stat-val" style={{ color: latestMean != null ? '#86efac' : '#cbd5e1' }}>
                {latestMean != null ? latestMean.toFixed(3) : 'Unavailable'}
              </div>
            </div>
            <div className="pp-stat">
              <div className="pp-stat-lbl">Polygon ID</div>
              <div className="pp-stat-val">{selectedField.agroPolygonId ? 'Registered' : 'Not Registered'}</div>
            </div>
            <div className="pp-stat"><div className="pp-stat-lbl">Soil Type</div><div className="pp-stat-val">{selectedField.soilType}</div></div>
            <div className="pp-stat">
              <div className="pp-stat-lbl">Soil pH</div>
              <div className="pp-stat-val">{selectedField.lastSoilTestResults?.pH ?? 'Not Tested'}</div>
            </div>
            <div className="pp-stat"><div className="pp-stat-lbl">Irrigation</div><div className="pp-stat-val">{selectedField.irrigationType}</div></div>
            <div className="pp-stat">
              <div className="pp-stat-lbl">Sowing Date</div>
              <div className="pp-stat-val">{selectedField.sowingDate ? new Date(selectedField.sowingDate).toLocaleDateString('en-IN') : '—'}</div>
            </div>
          </div>
          <div className="pp-timeline" style={{ marginTop: '14px' }}>
            <div className="ct" style={{ color: 'rgba(255,255,255,.5)', marginBottom: '8px' }}>Activity Log</div>
            {selectedField.actionLogs && selectedField.actionLogs.length > 0 ? (
              selectedField.actionLogs.map((ev, i) => (
                <div key={i} className="pp-event">
                  <div className="pp-ev-dot" style={{ background: '#22c55e' }}></div>
                  <div>
                    <div className="pp-ev-title">{ev.type}: {ev.description}</div>
                    <div className="pp-ev-date">{new Date(ev.date).toLocaleDateString('en-IN')}</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-300">No field activity logs recorded yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FarmPassport;
