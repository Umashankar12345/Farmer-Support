import React, { useState, useEffect, useMemo } from 'react';
import { Store, Search } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import DataSourceBadge from './UI/DataSourceBadge';
import EmptyState from './UI/EmptyState';
import { DATA_SOURCE } from '../constants/dataSource';

const DARK_TOOLTIP = {
  backgroundColor: '#092B20',
  borderColor: 'rgba(32, 201, 151, 0.3)',
  borderRadius: '10px',
  color: '#F4F7F2',
  fontSize: '12px',
};

export default function MarketExplorer() {
  const [prices, setPrices] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedState, setSelectedState] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sourceLabel, setSourceLabel] = useState('data.gov.in (AGMARKNET)');
  const [dataSource, setDataSource] = useState(DATA_SOURCE.UNAVAILABLE);

  useEffect(() => {
    let active = true;
    const fetchPrices = async () => {
      setLoading(true);
      setError('');
      try {
        const query = new URLSearchParams({ search: searchTerm, state: selectedState }).toString();
        const res = await fetch(`/api/market/prices?${query}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load mandi prices');
        if (active) {
          const list = Array.isArray(data.prices)
            ? data.prices
            : Array.isArray(data.records)
            ? data.records
            : [];
          setPrices(list);
          if (data.source) setSourceLabel(data.source);
          setDataSource(data.stale ? DATA_SOURCE.CACHED_API : DATA_SOURCE.LIVE_API);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to load live mandi prices.');
          setPrices([]);
          setDataSource(DATA_SOURCE.UNAVAILABLE);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchPrices();
    return () => {
      active = false;
    };
  }, [searchTerm, selectedState]);

  const districts = useMemo(
    () => Array.from(new Set(prices.map((p) => p.district).filter(Boolean))).sort(),
    [prices]
  );

  const filteredPrices = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return prices.filter((item) => {
      if (selectedDistrict && item.district !== selectedDistrict) return false;
      if (!q) return true;
      return (
        String(item.commodity || item.crop || '').toLowerCase().includes(q) ||
        String(item.market || item.mandi || '').toLowerCase().includes(q) ||
        String(item.state || '').toLowerCase().includes(q) ||
        String(item.district || '').toLowerCase().includes(q)
      );
    });
  }, [prices, searchTerm, selectedDistrict]);

  const chartData = filteredPrices.slice(0, 8).map((item) => ({
    name: String(item.commodity || item.crop || 'Crop').split('(')[0].trim().slice(0, 14),
    min: Number(item.minPrice ?? item.min_price ?? 0),
    modal: Number(item.modalPrice ?? item.modal_price ?? 0),
    max: Number(item.maxPrice ?? item.max_price ?? 0),
  }));

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#20C997]/15 border border-[#20C997]/30 flex items-center justify-center text-[#20C997]">
              <Store className="w-4 h-4" />
            </div>
            <h1 className="text-xl font-bold text-[#F4F7F2] font-['Manrope']">
              Mandi Market Intelligence
            </h1>
            <DataSourceBadge source={dataSource} />
          </div>
          <p className="text-xs text-[#A4B5AA] mt-1">
            Source: {sourceLabel} · Real-time wholesale commodity pricing across Indian APMCs
          </p>
        </div>
      </div>

      <div className="bg-[#102C23] p-4 rounded-xl border border-[#20C997]/15 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#A4B5AA] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search commodity, state, district, or mandi..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-10 pl-9 pr-4 border border-[#20C997]/25 bg-[#092B20] text-[#F4F7F2] rounded-lg text-xs focus:outline-none focus:border-[#20C997]"
          />
        </div>
        <select
          value={selectedState}
          onChange={(e) => {
            setSelectedState(e.target.value);
            setSelectedDistrict('');
          }}
          className="h-10 px-3 border border-[#20C997]/25 rounded-lg text-xs bg-[#092B20] text-[#F4F7F2]"
        >
          <option value="">All States</option>
          <option value="Punjab">Punjab</option>
          <option value="Haryana">Haryana</option>
          <option value="Rajasthan">Rajasthan</option>
          <option value="Gujarat">Gujarat</option>
          <option value="Maharashtra">Maharashtra</option>
          <option value="Madhya Pradesh">Madhya Pradesh</option>
          <option value="Uttar Pradesh">Uttar Pradesh</option>
          <option value="Bihar">Bihar</option>
        </select>
        <select
          value={selectedDistrict}
          onChange={(e) => setSelectedDistrict(e.target.value)}
          className="h-10 px-3 border border-[#20C997]/25 rounded-lg text-xs bg-[#092B20] text-[#F4F7F2]"
        >
          <option value="">All Districts</option>
          {districts.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>

      {!loading && !error && chartData.length > 0 && (
        <div className="bg-[#102C23] p-5 rounded-xl border border-[#20C997]/15">
          <h2 className="text-sm font-bold text-[#F4F7F2] mb-4">
            Commodity Price Comparison (Min / Modal / Max ₹ per Quintal)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(164,181,170,0.12)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                <YAxis tick={{ fontSize: 11, fill: '#A4B5AA' }} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Legend wrapperStyle={{ fontSize: '11px', color: '#A4B5AA' }} />
                <Bar dataKey="min" fill="#A4B5AA" name="Min (₹/qtl)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="modal" fill="#20C997" name="Modal (₹/qtl)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="max" fill="#B6D96B" name="Max (₹/qtl)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="bg-[#102C23] rounded-xl border border-[#20C997]/15 overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#20C997]">Fetching live AGMARKNET mandi data...</div>
        ) : error ? (
          <div className="p-8 text-center text-xs text-[#F06B72] bg-[#F06B72]/10">{error}</div>
        ) : filteredPrices.length === 0 ? (
          <div className="p-6">
            <EmptyState title="No mandi records found" description="Try clearing your state, district, or commodity filter." />
          </div>
        ) : (
          <table className="w-full text-left text-xs text-[#F4F7F2]">
            <thead className="bg-[#092B20] border-b border-[#20C997]/15 text-[10px] font-bold text-[#A4B5AA] uppercase">
              <tr>
                <th className="p-3.5">Commodity / Crop</th>
                <th className="p-3.5">Market / Mandi</th>
                <th className="p-3.5">District / State</th>
                <th className="p-3.5">Min (₹/Q)</th>
                <th className="p-3.5">Modal (₹/Q)</th>
                <th className="p-3.5">Max (₹/Q)</th>
                <th className="p-3.5">Arrival Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#20C997]/10">
              {filteredPrices.map((item, index) => {
                const minP = Number(item.minPrice ?? item.min_price ?? 0);
                const modalP = Number(item.modalPrice ?? item.modal_price ?? 0);
                const maxP = Number(item.maxPrice ?? item.max_price ?? 0);
                const dateStr = item.arrival_date || item.arrivalDate || item.date || '—';

                return (
                  <tr key={index} className="hover:bg-[#15382B]/50 transition">
                    <td className="p-3.5 font-bold text-[#F4F7F2]">
                      {item.commodity || item.crop || '—'}{' '}
                      {item.variety && <span className="text-[11px] font-normal text-[#A4B5AA]">({item.variety})</span>}
                    </td>
                    <td className="p-3.5 text-[#F4F7F2]">{item.market || '—'}</td>
                    <td className="p-3.5 text-[#A4B5AA]">
                      {[item.district, item.state].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="p-3.5 font-mono text-[#A4B5AA]">₹{Number.isFinite(minP) ? minP.toLocaleString('en-IN') : '0'}</td>
                    <td className="p-3.5 font-mono font-bold text-[#20C997]">₹{Number.isFinite(modalP) ? modalP.toLocaleString('en-IN') : '0'}</td>
                    <td className="p-3.5 font-mono text-[#B6D96B]">₹{Number.isFinite(maxP) ? maxP.toLocaleString('en-IN') : '0'}</td>
                    <td className="p-3.5 text-[#A4B5AA]">{dateStr}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
