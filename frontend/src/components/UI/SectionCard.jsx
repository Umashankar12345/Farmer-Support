import React from 'react';
import DataSourceBadge from './DataSourceBadge';

export default function SectionCard({ title, subtitle, source, action, children, className = '' }) {
  return (
    <section
      className={`bg-[#102C23] border border-[#20C997]/15 rounded-xl shadow-sm overflow-hidden ${className}`}
    >
      <header className="px-5 py-4 border-b border-[#20C997]/10 flex flex-wrap items-center justify-between gap-3 bg-[#102C23]">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-[#F4F7F2] tracking-tight font-['Manrope']">
              {title}
            </h2>
            {source && <DataSourceBadge source={source} />}
          </div>
          {subtitle && <p className="text-xs text-[#A4B5AA] mt-0.5">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}
