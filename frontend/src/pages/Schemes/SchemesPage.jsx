import React, { useState, useEffect, useMemo } from 'react';
import { apiRequest } from '../../services/api';
import { DATA_SOURCE } from '../../constants/dataSource';

export default function SchemesPage() {
  const [schemes, setSchemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('All');

  useEffect(() => {
    const loadSchemes = async () => {
      try {
        setLoading(true);
        const res = await apiRequest('/schemes');
        setSchemes(res.schemes || []);
      } catch (err) {
        setError(err.message || 'Unable to load government schemes.');
      } finally {
        setLoading(false);
      }
    };
    loadSchemes();
  }, []);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(schemes.map((s) => s.category).filter(Boolean)))],
    [schemes]
  );

  const filteredSchemes = useMemo(() => {
    return schemes.filter((s) => {
      const q = search.toLowerCase();
      const matchSearch =
        s.name.toLowerCase().includes(q) ||
        (s.benefits || '').toLowerCase().includes(q) ||
        (s.eligibilityCriteria || '').toLowerCase().includes(q);
      const matchTab = activeTab === 'All' || s.category === activeTab;
      return matchSearch && matchTab;
    });
  }, [schemes, search, activeTab]);

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-[#d4e8d0] shadow-sm">
        <div>
          <h1 className="text-2xl font-black text-[#111] tracking-tight">Government Schemes & Subsidies</h1>
          <p className="text-[12px] text-[#555] font-bold mt-1 uppercase tracking-wider">
            Curated Official Reference ({DATA_SOURCE.STATIC_REFERENCE}) · Verify final deadlines on official portals
          </p>
        </div>
      </header>

      <div className="mb-6 flex flex-wrap items-center gap-4">
        <input
          type="text"
          placeholder="Search scheme name, benefit, or eligibility..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-[240px] px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:border-green-600"
        />
        <div className="flex flex-wrap gap-2">
          {categories.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                activeTab === tab
                  ? 'bg-[#14301f] text-[#5ee08a]'
                  : 'bg-white text-gray-600 border border-gray-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-gray-500 bg-white rounded-2xl border border-gray-200">
          Loading official scheme references...
        </div>
      ) : error ? (
        <div className="p-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-2xl">
          {error}
        </div>
      ) : filteredSchemes.length === 0 ? (
        <div className="p-10 text-center text-sm text-gray-500 bg-white rounded-2xl border border-gray-200">
          No schemes matched your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredSchemes.map((s) => (
            <div key={s.id} className="bg-white p-6 rounded-2xl border border-[#cde4c6] shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] font-black px-2 py-1 bg-green-50 text-green-700 rounded uppercase">
                    {s.category}
                  </span>
                  <span className="text-[10px] text-gray-400 font-semibold">
                    Verified: {s.lastVerifiedDate}
                  </span>
                </div>
                <h2 className="text-base font-black text-[#111] mb-2">{s.name}</h2>
                <p className="text-xs text-gray-700 font-semibold mb-3">{s.benefits}</p>
                <div className="bg-[#fbfcfa] p-3 rounded-xl border border-[#eef5ef] text-xs space-y-2 mb-4">
                  <div>
                    <strong className="text-gray-700">Eligibility:</strong>{' '}
                    <span className="text-gray-600">{s.eligibilityCriteria}</span>
                  </div>
                  <div>
                    <strong className="text-gray-700">Documents:</strong>{' '}
                    <span className="text-gray-600">{(s.requiredDocuments || []).join(', ')}</span>
                  </div>
                  <div>
                    <strong className="text-gray-700">Process:</strong>{' '}
                    <span className="text-gray-600">{s.applicationProcess}</span>
                  </div>
                </div>
              </div>
              <a
                href={s.officialSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center py-3 rounded-xl bg-[#14301f] text-white text-xs font-black uppercase tracking-wider hover:opacity-90"
              >
                Open Official Portal ↗
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
