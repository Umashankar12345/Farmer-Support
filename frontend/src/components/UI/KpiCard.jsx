import React from 'react';
import DataSourceBadge from './DataSourceBadge';

export default function KpiCard({ title, value, subtitle, source, onClick }) {
  return (
    <div
      onClick={onClick}
      className={`bg-white border border-slate-200 rounded-xl p-4 shadow-sm transition-all ${
        onClick ? 'cursor-pointer hover:border-emerald-600/40 hover:shadow-md' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
          {title}
        </span>
        {source && <DataSourceBadge source={source} />}
      </div>
      <div className="text-2xl font-bold text-slate-900 tracking-tight truncate">
        {value ?? 'Data unavailable'}
      </div>
      {subtitle && (
        <div className="text-xs text-slate-500 mt-1 truncate">{subtitle}</div>
      )}
    </div>
  );
}
