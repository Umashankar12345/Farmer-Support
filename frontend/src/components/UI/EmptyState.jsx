import React from 'react';
import { Database } from 'lucide-react';

export default function EmptyState({ title = 'Data unavailable', description, action }) {
  return (
    <div className="py-10 px-4 text-center border border-dashed border-[#20C997]/25 rounded-xl bg-[#092B20]/60">
      <div className="w-9 h-9 rounded-lg bg-[#15382B] border border-[#20C997]/20 flex items-center justify-center text-[#20C997] mx-auto mb-3">
        <Database className="w-4 h-4" />
      </div>
      <div className="text-sm font-semibold text-[#F4F7F2]">{title}</div>
      {description && (
        <p className="text-xs text-[#A4B5AA] mt-1 max-w-md mx-auto">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
