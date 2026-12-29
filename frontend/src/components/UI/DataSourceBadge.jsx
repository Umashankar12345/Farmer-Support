import React from 'react';

const BADGE_STYLES = {
  LIVE_API: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CACHED_API: 'bg-amber-50 text-amber-800 border-amber-200',
  AI_GENERATED: 'bg-teal-50 text-teal-800 border-teal-200',
  DATABASE: 'bg-slate-100 text-slate-700 border-slate-200',
  STATIC_REFERENCE: 'bg-blue-50 text-blue-800 border-blue-200',
  DEMO_ONLY: 'bg-purple-50 text-purple-800 border-purple-200',
  UNAVAILABLE: 'bg-rose-50 text-rose-700 border-rose-200',
};

const LABELS = {
  LIVE_API: 'Live API',
  CACHED_API: 'Cached (Stale)',
  AI_GENERATED: 'AI Generated',
  DATABASE: 'Database',
  STATIC_REFERENCE: 'Official Reference',
  DEMO_ONLY: 'Demo Only',
  UNAVAILABLE: 'Unavailable',
};

export default function DataSourceBadge({ source = 'UNAVAILABLE', className = '' }) {
  const style = BADGE_STYLES[source] || BADGE_STYLES.UNAVAILABLE;
  const label = LABELS[source] || source;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border ${style} ${className}`}
    >
      {label}
    </span>
  );
}
