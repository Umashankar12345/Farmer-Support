import React from 'react';

const BADGE_STYLES = {
  LIVE_API: 'bg-[#20C997]/15 text-[#20C997] border-[#20C997]/30',
  CACHED_API: 'bg-[#F5B942]/15 text-[#F5B942] border-[#F5B942]/30',
  AI_GENERATED: 'bg-[#B6D96B]/15 text-[#B6D96B] border-[#B6D96B]/30',
  DATABASE: 'bg-[#15382B] text-[#F4F7F2] border-[#20C997]/25',
  STATIC_REFERENCE: 'bg-sky-400/15 text-sky-300 border-sky-400/30',
  DEMO_ONLY: 'bg-purple-400/15 text-purple-300 border-purple-400/30',
  UNAVAILABLE: 'bg-[#F06B72]/15 text-[#F06B72] border-[#F06B72]/30',
};

const LABELS = {
  LIVE_API: 'Live API',
  CACHED_API: 'Cached (Stale)',
  AI_GENERATED: 'AI Grounded',
  DATABASE: 'Database',
  STATIC_REFERENCE: 'Official Ref',
  DEMO_ONLY: 'Demo Only',
  UNAVAILABLE: 'Unavailable',
};

export default function DataSourceBadge({ source = 'UNAVAILABLE', className = '' }) {
  const style = BADGE_STYLES[source] || BADGE_STYLES.UNAVAILABLE;
  const label = LABELS[source] || source;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border whitespace-nowrap ${style} ${className}`}
    >
      {label}
    </span>
  );
}
