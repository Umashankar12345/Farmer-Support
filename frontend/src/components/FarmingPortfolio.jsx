import React, { useState, useEffect } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, ReferenceLine } from "recharts";
import { portfolioAPI, apiRequest } from '../services/api';
import { fetchLiveWeatherData } from '../services/realWeatherService';

function getAdvisoryText(decision, rainPct, lang) {
  if (decision === 'SKIP') {
    return {
      en: `${rainPct}% rain expected tomorrow. Skip tonight’s irrigation cycle to save diesel and groundwater.`,
      pa: `ਕੱਲ੍ਹ ${rainPct}% ਮੀਂਹ ਦੀ ਉਮੀਦ ਹੈ। ਡੀਜ਼ਲ ਅਤੇ ਪਾਣੀ ਬਚਾਉਣ ਲਈ ਅੱਜ ਰਾਤ ਦੀ ਸਿੰਚਾਈ ਛੱਡੋ।`,
      hi: `कल ${rainPct}% बारिश की संभावना है। डीजल और भूजल बचाने के लिए आज रात सिंचाई टालें।`
    }[lang];
  }
  if (decision === 'BUFFER') {
    return {
      en: `Moderate ${rainPct}% rain probability or moisture-sensitive stage. Apply a 50% light buffer irrigation.`,
      pa: `${rainPct}% ਮੀਂਹ ਦੀ ਸੰਭਾਵਨਾ ਜਾਂ ਨਾਜ਼ੁਕ ਅਵਸਥਾ। 50% ਹਲਕੀ ਸਿੰਚਾਈ ਕਰੋ।`,
      hi: `${rainPct}% बारिश की संभावना या संवेदनशील चरण। 50% हल्की सिंचाई करें।`
    }[lang];
  }
  return {
    en: `Low rainfall probability (${rainPct}%) or high crop water demand. Irrigate normally on schedule.`,
    pa: `ਮੀਂਹ ਦੀ ਘੱਟ ਸੰਭਾਵਨਾ (${rainPct}%)। ਨਿਰਧਾਰਤ ਸਮੇਂ ਅਨੁਸਾਰ ਆਮ ਸਿੰਚਾਈ ਕਰੋ।`,
    hi: `बारिश की कम संभावना (${rainPct}%)। निर्धारित समय के अनुसार सामान्य सिंचाई करें।`
  }[lang];
}

function computeLocalDecision(rainPct, cropStage, soilType) {
  let effectiveThreshold = 60;
  if (cropStage === 'Flowering' || cropStage === 'Grain Filling') effectiveThreshold += 10;
  if (soilType === 'Sandy Loam') effectiveThreshold += 10;
  if (soilType === 'Clay Loam') effectiveThreshold -= 10;

  if (rainPct >= effectiveThreshold) return 'SKIP';
  if (rainPct >= effectiveThreshold - 25) return 'BUFFER';
  return 'IRRIGATE';
}

export default function FarmingPortfolio() {
  const [data, setData] = useState({ activeFieldsCount: 0, farms: [], soilTrends: [], actionableTasks: [] });
  const [loading, setLoading] = useState(true);
  const [showLogModal, setShowLogModal] = useState(false);
  const [activeFarmForLog, setActiveFarmForLog] = useState(null);
  const [logForm, setLogForm] = useState({ type: 'Irrigation', description: '' });

  // Register New Farm modal state (persisted to MongoDB via /api/fields/register)
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerError, setRegisterError] = useState('');
  const [registerSaving, setRegisterSaving] = useState(false);
  const [registerForm, setRegisterForm] = useState({
    name: '',
    location: '',
    acres: '',
    currentCrop: 'Wheat',
    soilType: 'Loamy',
    irrigationType: 'Tube-well',
    sowingDate: new Date().toISOString().split('T')[0]
  });

  // Live weather state
  const [weatherInfo, setWeatherInfo] = useState({
    loading: true,
    rainProb: 0,
    condition: 'Checking...',
    station: ''
  });

  // JalRakshak Smart Irrigation Trigger state
  const [advLang, setAdvLang] = useState('en');
  const [showRainCheck, setShowRainCheck] = useState(false);
  const [rainCheckResult, setRainCheckResult] = useState(null);

  // Live Simulator state
  const [simRain, setSimRain] = useState(0);
  const [simStage, setSimStage] = useState('Vegetative');
  const [simSoil, setSimSoil] = useState('Alluvial Loam');
  const [simDecision, setSimDecision] = useState('IRRIGATE');
  const [simNote, setSimNote] = useState('');
  const [simSource, setSimSource] = useState('Live API (/api/irrigation/advise)');
  const [simLoading, setSimLoading] = useState(false);

  const loadData = () => {
    portfolioAPI.getPortfolio()
      .then((resData) => {
        setData({
          activeFieldsCount: resData.activeFieldsCount || 0,
          farms: Array.isArray(resData.farms) ? resData.farms : [],
          soilTrends: Array.isArray(resData.soilTrends) ? resData.soilTrends : [],
          actionableTasks: Array.isArray(resData.actionableTasks) ? resData.actionableTasks : []
        });
        setLoading(false);
        if (resData.farms && resData.farms.length > 0) {
          const firstFarm = resData.farms[0];
          localStorage.setItem('activeFarmContext', JSON.stringify({
            farmName: firstFarm.name,
            crop: firstFarm.currentCrop,
            location: firstFarm.location,
            cropStage: firstFarm.cropStage,
            soilNPK: firstFarm.soilMetrics,
            lastAction: firstFarm.actionLogs?.length > 0 ? firstFarm.actionLogs[firstFarm.actionLogs.length - 1].description : "No recent actions"
          }));
        }
      })
      .catch((err) => {
        console.error("Error loading portfolio:", err);
        setData({ activeFieldsCount: 0, farms: [], soilTrends: [], actionableTasks: [] });
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();

    // Load real live weather forecast for user's saved location
    let savedLoc = { state: 'Punjab', district: 'Ludhiana' };
    try {
      const raw = localStorage.getItem('farmer_location');
      if (raw) savedLoc = JSON.parse(raw);
    } catch {}

    fetchLiveWeatherData(savedLoc.state || 'Punjab', savedLoc.district || 'Ludhiana', savedLoc.isGps ? { lat: savedLoc.lat, lon: savedLoc.lon, label: savedLoc.village } : null)
      .then((w) => {
        const tomorrow = w.daily && w.daily[1] ? w.daily[1] : (w.daily && w.daily[0]);
        const tomorrowRain = tomorrow ? (parseInt(tomorrow.rainProb, 10) || 0) : 0;
        const tomorrowCond = tomorrow?.desc?.en || tomorrow?.condition?.en || w.condition?.en || 'Clear';
        setWeatherInfo({
          loading: false,
          rainProb: tomorrowRain,
          condition: tomorrowCond,
          station: w.station || `${savedLoc.district || savedLoc.state} Station`
        });
        setSimRain(tomorrowRain);
        setSimDecision(computeLocalDecision(tomorrowRain, 'Vegetative', 'Alluvial Loam'));
      })
      .catch(() => {
        setWeatherInfo({ loading: false, rainProb: 0, condition: 'Unavailable', station: '' });
      });
  }, []);

  const runIrrigationAdvise = async (rainPct, cropStage, soilType) => {
    const localDecision = computeLocalDecision(rainPct, cropStage, soilType);
    setSimDecision(localDecision);
    setSimLoading(true);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch('/api/irrigation/advise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rain_probability: rainPct, crop_stage: cropStage, soil_type: soilType }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const raw = (json.decision || json.action || json.status || '').toUpperCase();
        if (raw.includes('SKIP')) setSimDecision('SKIP');
        else if (raw.includes('BUFFER') || raw.includes('LIGHT') || raw.includes('50')) setSimDecision('BUFFER');
        else if (raw.includes('IRRIGATE')) setSimDecision('IRRIGATE');
        if (json.advisory || json.message) setSimNote(json.advisory || json.message);
        setSimSource('Live API (/api/irrigation/advise)');
      } else {
        setSimNote('');
        setSimSource('AI Local Fallback');
      }
    } catch {
      setSimNote('');
      setSimSource('AI Local Fallback');
    } finally {
      setSimLoading(false);
    }
  };

  const handleRegisterFarm = async (e) => {
    e.preventDefault();
    setRegisterError('');
    if (!registerForm.name.trim() || !registerForm.acres || !registerForm.sowingDate) {
      setRegisterError('Farm Name, Area (Acres), and Sowing Date are required.');
      return;
    }
    setRegisterSaving(true);
    try {
      await apiRequest('/fields/register', 'POST', {
        name: registerForm.name.trim(),
        location: registerForm.location.trim() || 'India',
        acres: parseFloat(registerForm.acres),
        soilType: registerForm.soilType,
        irrigationType: registerForm.irrigationType,
        crop: registerForm.currentCrop,
        sowingDate: registerForm.sowingDate
      });
      setRegisterForm({
        name: '',
        location: '',
        acres: '',
        currentCrop: 'Wheat',
        soilType: 'Loamy',
        irrigationType: 'Tube-well',
        sowingDate: new Date().toISOString().split('T')[0]
      });
      setShowRegisterModal(false);
      loadData();
    } catch (err) {
      setRegisterError(err.message || 'Failed to register farm. Please sign in and try again.');
    } finally {
      setRegisterSaving(false);
    }
  };

  const handleLogAction = async (e) => {
    e.preventDefault();
    if (!activeFarmForLog) return;
    try {
      await portfolioAPI.logAction(activeFarmForLog, logForm);
      setShowLogModal(false);
      setLogForm({ type: 'Irrigation', description: '' });
      loadData();
    } catch (err) {
      console.error("Error logging action:", err);
    }
  };

  const handleTaskStatus = async (fieldId, taskId, status) => {
    try {
      await portfolioAPI.updateTask(fieldId, taskId, { status });
      loadData();
    } catch (err) {
      console.error("Error updating task:", err);
    }
  };

  const getStatusBadge = (decision) => {
    if (decision === 'SKIP') {
      return {
        label: '🟢 SKIP IRRIGATION',
        cls: 'bg-emerald-100 text-emerald-900 border-emerald-300'
      };
    }
    if (decision === 'BUFFER') {
      return {
        label: '🟡 LIGHT BUFFER (50%)',
        cls: 'bg-amber-100 text-amber-900 border-amber-300'
      };
    }
    return {
      label: '🔴 IRRIGATE NORMALLY',
      cls: 'bg-red-100 text-red-900 border-red-300'
    };
  };

  if (loading) return <div className="p-6 text-emerald-50 font-semibold">Loading Portfolio Data...</div>;

  const activeBadge = getStatusBadge(simDecision);
  const realFarms = data.farms || [];
  const totalAcres = realFarms.reduce((sum, f) => sum + (parseFloat(f.areaAcres) || 0), 0).toFixed(1);
  const totalActionLogs = realFarms.reduce((sum, f) => sum + (f.actionLogs?.length || 0), 0);
  const irrigationModes = [...new Set(realFarms.map((f) => f.irrigationType).filter(Boolean))];

  return (
    <div className="max-w-[1400px] mx-auto px-3 sm:px-5 lg:px-8 pb-16 space-y-6 font-sans">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-emerald-950 tracking-tight">
            🌾 My Farming Portfolio
          </h1>
          <p className="text-xs sm:text-sm text-emerald-700 font-bold uppercase tracking-wider mt-0.5">
            Managing {realFarms.length} Registered {realFarms.length === 1 ? 'Field' : 'Fields'} • Real-Time Portfolio &amp; JalRakshak AI
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowRegisterModal(true)}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold shadow-sm transition cursor-pointer"
        >
          + REGISTER NEW FARM
        </button>
      </div>

      {/* 1. TOP KPI SUMMARY ROW (REAL DATA FROM MONGODB & OPEN-METEO) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">Active Farms</span>
            <span className="text-xl">🚜</span>
          </div>
          <div className="text-xl font-black text-slate-900">
            {realFarms.length} {realFarms.length === 1 ? 'Field' : 'Fields'} ({totalAcres} Acres)
          </div>
          <p className="text-xs font-semibold text-emerald-700 mt-1">
            {realFarms.length > 0 ? 'Synced with MongoDB Field Registry' : 'No fields registered yet'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">Field Actions Logged</span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
              Live DB
            </span>
          </div>
          <div className="text-xl font-black text-slate-900">{totalActionLogs} {totalActionLogs === 1 ? 'Action' : 'Actions'}</div>
          <p className="text-xs font-semibold text-emerald-700 mt-1">
            {data.actionableTasks.length} pending AI task {data.actionableTasks.length === 1 ? 'trigger' : 'triggers'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">Irrigation Setup</span>
            <span className="text-xl">💧</span>
          </div>
          <div className="text-xl font-black text-slate-900">
            {irrigationModes.length > 0 ? irrigationModes.join(', ') : 'Not Configured'}
          </div>
          <p className="text-xs font-semibold text-amber-700 mt-1">
            {realFarms.length > 0 ? 'Based on registered field profiles' : 'Register a farm to configure irrigation'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">Tomorrow&apos;s Forecast</span>
            <span className="text-xl">🌧️</span>
          </div>
          <div className="text-xl font-black text-slate-900">
            {weatherInfo.loading ? 'Loading...' : `${weatherInfo.rainProb}% Rain (${weatherInfo.condition})`}
          </div>
          <p className="text-xs font-semibold text-blue-700 mt-1">
            {weatherInfo.station ? `Live Open-Meteo • ${weatherInfo.station}` : 'Live Open-Meteo Weather'}
          </p>
        </div>
      </div>

      {/* Real Farm Cards (from MongoDB) */}
      {realFarms.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {realFarms.map((farm) => (
            <div key={farm.id} className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-sm relative">
              <button
                onClick={() => { setActiveFarmForLog(farm.id); setShowLogModal(true); }}
                className="absolute top-4 right-4 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 px-3 py-1 text-xs font-bold rounded-lg shadow-sm border border-emerald-200"
              >
                + Log Action
              </button>
              <div className="flex justify-between items-start mb-2 mt-1 pr-24">
                <div>
                  <h3 className="font-bold text-lg text-gray-800">{farm.name}</h3>
                  <p className="text-xs text-gray-500">{farm.location} • {farm.areaAcres} Acres • {farm.soilType}</p>
                </div>
                <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-bold">
                  {farm.cropStage}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-4 gap-2 text-center bg-emerald-50/70 p-3 rounded-xl text-xs font-medium border border-emerald-100">
                <div><span className="block text-gray-500">Crop</span><span className="text-gray-900 font-bold">{farm.currentCrop}</span></div>
                <div><span className="block text-gray-500">N</span><span className="text-emerald-700 font-bold">{farm.soilMetrics?.N}</span></div>
                <div><span className="block text-gray-500">P</span><span className="text-emerald-700 font-bold">{farm.soilMetrics?.P}</span></div>
                <div><span className="block text-gray-500">K</span><span className="text-emerald-700 font-bold">{farm.soilMetrics?.K}</span></div>
              </div>

              {farm.actionLogs && farm.actionLogs.length > 0 && (
                <div className="mt-3 text-[11px] text-gray-500 italic border-t border-emerald-100 pt-2">
                  Last Action: {farm.actionLogs[farm.actionLogs.length - 1].description}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Soil Health Chart + JalRakshak Smart Irrigation Trigger Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-emerald-200 shadow-sm">
          <h2 className="text-sm font-extrabold text-emerald-900 uppercase tracking-wide mb-4">
            Soil Health Trends (Recorded Soil Tests vs Target)
          </h2>
          {data.soilTrends.length === 0 ? (
            <div className="h-64 w-full flex flex-col items-center justify-center text-center bg-emerald-50/50 rounded-xl border border-dashed border-emerald-300 p-6">
              <span className="text-3xl mb-2">🧪</span>
              <p className="text-sm font-bold text-emerald-950">No soil test data recorded yet</p>
              <p className="text-xs text-slate-600 mt-1">
                Real soil NPK readings from your registered fields will appear here once soil tests are recorded.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.soilTrends}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" stroke="#64748b" />
                  <YAxis stroke="#64748b" />
                  <Tooltip />
                  <Legend />
                  <ReferenceLine y={60} label="Target N" stroke="#10b981" strokeDasharray="3 3" />
                  <Line type="monotone" dataKey="N" stroke="#10b981" strokeWidth={2.5} name="Actual N" />
                  <Line type="monotone" dataKey="targetN" stroke="#10b981" strokeWidth={1} strokeDasharray="3 3" name="Target N (Optimum)" />
                  <Line type="monotone" dataKey="P" stroke="#3b82f6" strokeWidth={2} name="Actual P" />
                  <Line type="monotone" dataKey="K" stroke="#f59e0b" strokeWidth={2} name="Actual K" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* JalRakshak Smart Irrigation Trigger Card */}
        <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-sm flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-extrabold text-emerald-950 uppercase tracking-wide">
                Awaiting Action (JalRakshak AI)
              </h2>
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                LIVE TRIGGER
              </span>
            </div>

            {/* Status Pill */}
            <div className="mb-3">
              <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-black border ${activeBadge.cls}`}>
                {activeBadge.label}
              </span>
            </div>

            {/* Language Toggle */}
            <div className="inline-flex rounded-xl bg-emerald-50 p-1 border border-emerald-200 mb-3">
              {[
                { code: 'en', label: 'English' },
                { code: 'pa', label: 'ਪੰਜਾਬੀ' },
                { code: 'hi', label: 'हिंदी' }
              ].map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setAdvLang(l.code)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    advLang === l.code
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-emerald-900 hover:bg-emerald-100'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            {/* Live Farmer Advisory */}
            <div className="p-3.5 rounded-xl bg-emerald-50/90 border border-emerald-200 text-xs sm:text-sm font-semibold text-emerald-950 leading-relaxed">
              {simNote && advLang === 'en' ? simNote : getAdvisoryText(simDecision, simRain, advLang)}
            </div>

            {/* Simulate 6:00 AM Did It Rain Check */}
            <div className="mt-3">
              <button
                type="button"
                onClick={() => {
                  setShowRainCheck((prev) => !prev);
                  setRainCheckResult(null);
                }}
                className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-sm transition"
              >
                🌦️ Simulate 6:00 AM &apos;Did It Rain?&apos; Check
              </button>

              {showRainCheck && (
                <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-emerald-200 space-y-2">
                  <p className="text-[11px] font-bold text-slate-700">6:00 AM Village Verification Prompt:</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRainCheckResult('rained')}
                      className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold"
                    >
                      1 - Yes, It Rained
                    </button>
                    <button
                      type="button"
                      onClick={() => setRainCheckResult('missed')}
                      className="py-1.5 px-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-extrabold"
                    >
                      2 - No, Missed Village
                    </button>
                  </div>
                </div>
              )}

              {rainCheckResult === 'rained' && (
                <div className="mt-2.5 p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950 text-xs font-bold">
                  ✅ Confirmed! Rainwater absorbed — irrigation skipped for this cycle.
                </div>
              )}

              {rainCheckResult === 'missed' && (
                <div className="mt-2.5 p-3 rounded-xl bg-red-50 border-2 border-red-400 text-red-900 text-xs font-extrabold animate-pulse">
                  🚨 URGENT RECOVERY IRRIGATION: Rain missed your village! Schedule immediate recovery irrigation in the next available feeder slot.
                </div>
              )}
            </div>
          </div>

          {/* Pending DB Tasks (if any) */}
          {data.actionableTasks.length > 0 && (
            <div className="space-y-2 border-t border-emerald-100 pt-3">
              {data.actionableTasks.map((task) => (
                <div key={task.id} className="flex items-center justify-between p-2.5 border border-amber-200 bg-amber-50 rounded-xl text-xs">
                  <div className="pr-2">
                    <span className="text-[10px] bg-amber-200 text-amber-800 px-1.5 py-0.5 rounded font-bold mb-1 inline-block">
                      {task.type} • {task.priority}
                    </span>
                    <p className="text-amber-900 font-medium">{task.message}</p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button onClick={() => handleTaskStatus(task.fieldId, task.id, 'done')} className="px-2.5 py-1 text-[10px] bg-green-600 text-white font-bold rounded">Done</button>
                    <button onClick={() => handleTaskStatus(task.fieldId, task.id, 'snoozed')} className="px-2.5 py-1 text-[10px] border border-gray-300 text-gray-600 bg-white font-bold rounded">Snooze</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. REGISTERED FARMS (REAL DB) & LIVE SIMULATOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Registered Farms Table */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-emerald-950 uppercase tracking-wide">
              Registered Farms &amp; Irrigation Schedule
            </h2>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              {realFarms.length} Active {realFarms.length === 1 ? 'Plot' : 'Plots'}
            </span>
          </div>

          {realFarms.length === 0 ? (
            <div className="p-8 text-center bg-emerald-50/50 rounded-xl border border-dashed border-emerald-300">
              <p className="text-sm font-bold text-emerald-950">No farms registered in your account yet.</p>
              <p className="text-xs text-slate-600 mt-1 mb-4">
                Click &quot;+ REGISTER NEW FARM&quot; to save a real field to MongoDB.
              </p>
              <button
                type="button"
                onClick={() => setShowRegisterModal(true)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl"
              >
                + Register Your First Farm
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr>
                    <th className="p-3">Farm Name</th>
                    <th className="p-3">Crop &amp; Stage</th>
                    <th className="p-3">Soil Type</th>
                    <th className="p-3">Irrigation Type</th>
                    <th className="p-3">AI Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100">
                  {realFarms.map((farm) => {
                    const rowDecision = computeLocalDecision(weatherInfo.rainProb, farm.cropStage, farm.soilType);
                    const badge = getStatusBadge(rowDecision);
                    return (
                      <tr key={farm.id}>
                        <td className="p-3 font-bold text-slate-900">{farm.name} ({farm.areaAcres} Ac)</td>
                        <td className="p-3 font-semibold text-slate-700">{farm.currentCrop} • {farm.cropStage}</td>
                        <td className="p-3 text-slate-600">{farm.soilType}</td>
                        <td className="p-3 font-semibold text-emerald-900">{farm.irrigationType}</td>
                        <td className="p-3">
                          <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Test Rain Tomorrow Scenario Live Simulator */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-extrabold text-emerald-950 uppercase tracking-wide">
              Test Rain Tomorrow Scenario
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
              {simLoading ? 'Syncing...' : simSource}
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                <span>Rain Probability Tomorrow</span>
                <span className="text-emerald-700 font-black">{simRain}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={simRain}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSimRain(val);
                  runIrrigationAdvise(val, simStage, simSoil);
                }}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Crop Stage</label>
                <select
                  value={simStage}
                  onChange={(e) => {
                    setSimStage(e.target.value);
                    runIrrigationAdvise(simRain, e.target.value, simSoil);
                  }}
                  className="w-full p-2 text-xs font-semibold"
                >
                  <option value="Vegetative">Vegetative</option>
                  <option value="Flowering">Flowering</option>
                  <option value="Grain Filling">Grain Filling</option>
                  <option value="Ripening">Ripening</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Soil Type</label>
                <select
                  value={simSoil}
                  onChange={(e) => {
                    setSimSoil(e.target.value);
                    runIrrigationAdvise(simRain, simStage, e.target.value);
                  }}
                  className="w-full p-2 text-xs font-semibold"
                >
                  <option value="Alluvial Loam">Alluvial Loam</option>
                  <option value="Sandy Loam">Sandy Loam</option>
                  <option value="Clay Loam">Clay Loam</option>
                  <option value="Black Cotton">Black Cotton</option>
                </select>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-extrabold uppercase text-emerald-800">AI Irrigation Decision</span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${activeBadge.cls}`}>
                  {activeBadge.label}
                </span>
              </div>
              <p className="text-xs font-semibold text-emerald-950">
                {getAdvisoryText(simDecision, simRain, advLang)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => runIrrigationAdvise(simRain, simStage, simSoil)}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition"
            >
              ⚡ Run Live AI Advise
            </button>
          </div>
        </div>
      </div>

      {/* Register New Farm Modal (persists to MongoDB) */}
      {showRegisterModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-2xl shadow-2xl border border-emerald-200 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-black text-emerald-950">🌾 Register New Farm</h2>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold text-lg"
              >
                ✕
              </button>
            </div>
            {registerError && (
              <div className="mb-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                {registerError}
              </div>
            )}
            <form onSubmit={handleRegisterFarm} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Farm Name *</label>
                <input
                  type="text"
                  required
                  className="w-full p-2.5 text-sm"
                  placeholder="e.g. East Canal Plot"
                  value={registerForm.name}
                  onChange={(e) => setRegisterForm({ ...registerForm, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    className="w-full p-2.5 text-sm"
                    placeholder="e.g. Ludhiana, Punjab"
                    value={registerForm.location}
                    onChange={(e) => setRegisterForm({ ...registerForm, location: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Area (Acres) *</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    className="w-full p-2.5 text-sm"
                    placeholder="e.g. 4.0"
                    value={registerForm.acres}
                    onChange={(e) => setRegisterForm({ ...registerForm, acres: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Crop *</label>
                  <select
                    className="w-full p-2.5 text-sm"
                    value={registerForm.currentCrop}
                    onChange={(e) => setRegisterForm({ ...registerForm, currentCrop: e.target.value })}
                  >
                    <option value="Wheat">Wheat</option>
                    <option value="Paddy">Paddy</option>
                    <option value="Mustard">Mustard</option>
                    <option value="Maize">Maize</option>
                    <option value="Cotton">Cotton</option>
                    <option value="Sugarcane">Sugarcane</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Sowing Date *</label>
                  <input
                    type="date"
                    required
                    className="w-full p-2.5 text-sm"
                    value={registerForm.sowingDate}
                    onChange={(e) => setRegisterForm({ ...registerForm, sowingDate: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Soil Type</label>
                  <select
                    className="w-full p-2.5 text-sm"
                    value={registerForm.soilType}
                    onChange={(e) => setRegisterForm({ ...registerForm, soilType: e.target.value })}
                  >
                    <option value="Loamy">Loamy</option>
                    <option value="Sandy">Sandy</option>
                    <option value="Clay">Clay</option>
                    <option value="Black">Black</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Irrigation Type</label>
                  <select
                    className="w-full p-2.5 text-sm"
                    value={registerForm.irrigationType}
                    onChange={(e) => setRegisterForm({ ...registerForm, irrigationType: e.target.value })}
                  >
                    <option value="Tube-well">Tube-well</option>
                    <option value="Canal">Canal</option>
                    <option value="Drip">Drip</option>
                    <option value="Rainfed">Rainfed</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-4 py-2 text-slate-600 border border-slate-300 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={registerSaving}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs"
                >
                  {registerSaving ? 'Saving...' : 'Save & Register Farm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showLogModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl shadow-lg w-96">
            <h2 className="text-lg font-bold mb-4">Log Field Action</h2>
            <form onSubmit={handleLogAction}>
              <div className="mb-4">
                <label className="block text-xs font-bold text-gray-700 mb-1">Action Type</label>
                <select className="w-full border rounded p-2 text-sm" value={logForm.type} onChange={e => setLogForm({...logForm, type: e.target.value})}>
                  <option value="Irrigation">Irrigation</option>
                  <option value="Fertilizer">Fertilizer</option>
                  <option value="Pest Control">Pest Control</option>
                  <option value="Harvest">Harvest</option>
                </select>
              </div>
              <div className="mb-4">
                <label className="block text-xs font-bold text-gray-700 mb-1">Description</label>
                <input type="text" required className="w-full border rounded p-2 text-sm" placeholder="e.g. Watered 2 hours via drip" value={logForm.description} onChange={e => setLogForm({...logForm, description: e.target.value})} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowLogModal(false)} className="px-4 py-2 text-gray-600 border rounded text-sm">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white font-bold rounded text-sm">Save Log</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
