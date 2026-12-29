import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title } from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import StatCard from '../Dashboard/components/StatCard';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title);

export default function Analytics() {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState(null);
  const [mandiPrices, setMandiPrices] = useState([]);

  useEffect(() => {
    // Fetch metrics
    fetch('/api/analytics/dashboard', {
      headers: { Authorization: `Bearer ${localStorage.getItem('token') || localStorage.getItem('krishi_jwt')}` }
    }).then(r => r.json()).then(setMetrics).catch(console.error);

    // Fetch market prices
    fetch('/api/market/prices')
      .then(r => r.json()).then(d => setMandiPrices(d.prices)).catch(console.error);
  }, []);

  const m = metrics?.metrics || {};
  const categories = metrics?.queryCategories || [];
  const chartData = {
    labels: categories.map(c => c.category),
    datasets: [{
      data: categories.map(c => c.count),
      backgroundColor: ['#20C997', '#B6D96B', '#F5B942', '#60A5FA', '#A78BFA', '#F06B72'],
      borderWidth: 0,
      hoverOffset: 12
    }]
  };

  return (
    <div className="flex-1 p-4 sm:p-6 flex flex-col max-w-6xl mx-auto w-full space-y-6">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F7F2] tracking-tight font-['Manrope']">Platform & Market Analytics</h1>
        <p className="text-xs text-[#A4B5AA] mt-1">Live MongoDB database telemetry & AGMARKNET market feed</p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Registered Farmers', val: m.totalUsers ?? '—', sub: 'MongoDB Users' },
          { label: 'AI Queries Logged', val: m.totalQueries ?? '—', sub: 'MongoDB Queries' },
          { label: 'Disease Scans', val: m.totalDiagnoses ?? '—', sub: 'MongoDB Diagnoses' },
          { label: 'Registered Fields', val: m.totalFields ?? '—', sub: 'MongoDB Fields' },
        ].map((item) => (
          <div key={item.label} className="bg-[#102C23] border border-[#20C997]/20 rounded-2xl p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A4B5AA]">{item.label}</p>
            <p className="text-2xl font-bold text-[#F4F7F2] mt-2">{item.val}</p>
            <p className="text-[11px] text-[#20C997] mt-1">{item.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#102C23] p-6 rounded-2xl border border-[#20C997]/20 flex flex-col items-center">
          <h3 className="w-full text-xs font-bold text-[#A4B5AA] uppercase tracking-widest mb-6">Query Distribution</h3>
          {categories.length === 0 ? (
            <div className="py-16 text-center text-xs text-[#A4B5AA]">No categorized AI queries recorded in MongoDB yet.</div>
          ) : (
            <>
              <div className="w-56 h-56">
                <Doughnut
                  data={chartData}
                  options={{ cutout: '72%', plugins: { legend: { display: false } } }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 mt-6 w-full">
                {categories.map((c, i) => (
                  <div key={i} className="flex items-center justify-between bg-[#15382B] px-3 py-1.5 rounded-lg text-xs">
                    <span className="flex items-center gap-2 text-[#F4F7F2]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: chartData.datasets[0].backgroundColor[i % 6] }}></span>
                      {c.category}
                    </span>
                    <span className="font-mono text-[#20C997]">{c.count}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="bg-[#102C23] p-6 rounded-2xl border border-[#20C997]/20">
          <h3 className="text-xs font-bold text-[#A4B5AA] uppercase tracking-widest mb-4">Live Mandi Prices (AGMARKNET)</h3>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {(mandiPrices || []).length === 0 ? (
              <div className="py-12 text-center text-xs text-[#A4B5AA]">Mandi prices currently unavailable.</div>
            ) : (
              (mandiPrices || []).slice(0, 6).map((p, i) => (
                <div key={i} className="flex justify-between items-center p-3 bg-[#15382B] rounded-xl border border-[#20C997]/15">
                  <div>
                    <p className="text-sm font-bold text-[#F4F7F2]">{p.crop || p.commodity} <span className="text-xs font-normal text-[#A4B5AA]">({p.variety || p.variant || 'Standard'})</span></p>
                    <p className="text-[11px] text-[#A4B5AA]">{p.mandi || p.market}{p.state ? `, ${p.state}` : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold font-mono text-[#20C997]">{p.price || `₹${Number(p.modalPrice || 0).toLocaleString('en-IN')}`}</p>
                    <p className="text-[10px] text-[#A4B5AA]">{p.arrivalDate || 'Live'}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          <button onClick={() => navigate('/market-explorer')} className="w-full mt-5 py-2.5 bg-[#20C997] text-[#071B16] text-xs font-bold uppercase rounded-xl hover:bg-[#1ab688] transition-all">
            View All Mandi Markets
          </button>
        </div>
      </div>
    </div>
  );
}
