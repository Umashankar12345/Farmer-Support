import React, { useState } from 'react';
import { apiRequest } from '../../../services/api';
import { DATA_SOURCE } from '../../../constants/dataSource';

export default function CropRotationPlanner({ farm }) {
  const [analyzing, setAnalyzing] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [error, setError] = useState('');

  const soilType = farm?.soilType || 'Mixed';
  const currentCrop = farm?.crop || farm?.cropName || 'Unknown';
  const location = farm?.location || 'India';

  const generateSuggestion = async () => {
    try {
      setAnalyzing(true);
      setError('');
      const month = new Date().toLocaleDateString('en-IN', { month: 'long' });
      const data = await apiRequest('/query/ask', 'POST', {
        query: `Recommend the best next crop rotation after ${currentCrop} in ${soilType} soil for ${location} (current month: ${month}). Give a concise crop choice and agronomic reason without inventing chemical dosages.`,
        farmContext: { crop: currentCrop, soilType, location, seasonMonth: month },
        language: 'en',
      });
      setSuggestion({
        recommendation: data.response,
        provider: data.provider || 'AI',
        ragUsed: Boolean(data.ragUsed),
        sources: data.sources || [],
      });
    } catch (err) {
      setSuggestion(null);
      setError(err.message || 'AI rotation service unavailable.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-[#14301f] to-[#1a402a] p-6 rounded-3xl text-white shadow-xl relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-green-500 opacity-10 -mr-16 -mt-16 rounded-full"></div>

      <div className="flex justify-between items-center mb-6 relative z-10">
        <h3 className="text-[14px] font-black uppercase tracking-widest flex items-center gap-2">
          <span>🤖</span> AI Rotation Planner
        </h3>
        <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-white/10 text-green-200 uppercase">
          {DATA_SOURCE.AI_GENERATED}
        </span>
      </div>

      <div className="mb-6 relative z-10">
        <div className="flex gap-4">
          <div className="flex-1 bg-white/10 backdrop-blur-sm p-3 rounded-xl border border-white/10">
            <div className="text-[8px] font-black text-green-300 uppercase tracking-widest mb-1">Soil Type</div>
            <div className="text-sm font-bold">{soilType}</div>
          </div>
          <div className="flex-1 bg-white/10 backdrop-blur-sm p-3 rounded-xl border border-white/10">
            <div className="text-[8px] font-black text-green-300 uppercase tracking-widest mb-1">Last Crop</div>
            <div className="text-sm font-bold">{currentCrop}</div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-950/60 border border-red-400/40 text-xs text-red-200">
          {error}
        </div>
      )}

      {analyzing ? (
        <div className="flex flex-col items-center justify-center py-6">
          <div className="w-8 h-8 border-2 border-green-400 border-t-transparent rounded-full animate-spin mb-3"></div>
          <div className="text-[10px] font-black uppercase tracking-widest text-green-300 animate-pulse">
            Querying Agronomic AI...
          </div>
        </div>
      ) : suggestion ? (
        <div className="bg-white/10 backdrop-blur-sm p-4 rounded-2xl border border-green-400/30 space-y-2">
          <div className="flex justify-between items-center">
            <div className="text-[10px] font-black text-green-300 uppercase tracking-widest">
              AI Rotation Advisory ({suggestion.provider})
            </div>
            <button
              type="button"
              onClick={generateSuggestion}
              className="text-[10px] font-bold text-green-200 hover:underline"
            >
              Regenerate
            </button>
          </div>
          <p className="text-xs text-green-50 leading-relaxed whitespace-pre-line">
            {suggestion.recommendation}
          </p>
          {suggestion.sources.length > 0 && (
            <div className="text-[10px] text-green-300/80 pt-1">
              Sources: {suggestion.sources.join(', ')}
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={generateSuggestion}
          className="w-full py-4 bg-green-500 hover:bg-green-400 text-gray-900 font-black uppercase tracking-widest text-[11px] rounded-xl transition-all shadow-lg shadow-green-500/20"
        >
          Generate Season Plan
        </button>
      )}
    </div>
  );
}
