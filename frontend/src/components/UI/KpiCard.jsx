import React from 'react';
import DataSourceBadge from './DataSourceBadge';

export default function KpiCard({ title, value, subtitle, source, icon: Icon, onClick }) {
  return (
    <div
      onClick={onClick}
      className={`bg-[#102C23] border border-[#20C997]/15 rounded-xl p-4 shadow-sm transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:bg-[#15382B] hover:border-[#20C997]/40' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          {Icon && (
            <div className="w-7 h-7 rounded-lg bg-[#15382B] border border-[#20C997]/20 flex items-center justify-center text-[#20C997] flex-shrink-0">
              <Icon className="w-3.5 h-3.5" />
            </div>
          )}
          <span className="text-[11px] font-semibold text-[#A4B5AA] uppercase tracking-wider truncate">
            {title}
          </span>
        </div>
        {source && <DataSourceBadge source={source} />}
      </div>
      <div className="text-2xl font-bold text-[#F4F7F2] tracking-tight truncate font-['Manrope']">
        {value ?? 'Data unavailable'}
      </div>
      {subtitle && (
        <div className="text-xs text-[#A4B5AA] mt-1.5 truncate">{subtitle}</div>
      )}
    </div>
  );
}
