import React from 'react';

export default function EmptyState({ title = 'Data unavailable', description, action }) {
  return (
    <div className="py-10 px-4 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/70">
      <div className="text-sm font-semibold text-slate-700">{title}</div>
      {description && (
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
