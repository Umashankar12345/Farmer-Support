import React from 'react';
import DataSourceBadge from './DataSourceBadge';

export default function SectionCard({ title, subtitle, source, action, children, className = '' }) {
  return (
    <section className={`bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden ${className}`}>
      <header className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">{title}</h2>
            {source && <DataSourceBadge source={source} />}
          </div>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}
