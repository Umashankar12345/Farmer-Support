import React, { useState, useEffect, useRef } from 'react';
import { queryAPI } from '../../services/api';
import { speakText } from '../../services/speechService';
import DataSourceBadge from '../../components/ui/DataSourceBadge';
import { DATA_SOURCE } from '../../constants/dataSource';

const SUGGESTED_QUESTIONS = [
  'How do I manage Yellow Rust in wheat without overusing fungicides?',
  'What is the critical irrigation schedule (CRI stage) for wheat?',
  'How can I save irrigation water in paddy cultivation (AWD method)?',
  'What soil pH range is ideal and how does the Soil Health Card scheme help?',
  'What are the eligibility criteria and benefits of PM-KISAN and PMFBY?',
];

const LANGUAGES = [
  { code: 'en', bcp47: 'en-IN', label: 'English' },
  { code: 'hi', bcp47: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { code: 'pa', bcp47: 'pa-IN', label: 'ਪੰਜਾਬੀ (Punjabi)' },
];

export default function AIQuery() {
  const [language, setLanguage] = useState(localStorage.getItem('krishi_lang') || 'en');
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem('krishi_ai_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [
      {
        role: 'ai',
        text: 'Namaste. I am your Digital Krishi Officer AI. Ask about crops, irrigation, soil health, pests, or government schemes—answers are grounded in verified agricultural knowledge documents.',
        provider: null,
        sources: [],
      },
    ];
  });

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem('krishi_ai_history', JSON.stringify(messages.slice(-20)));
    } catch {}
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const langCfg = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = langCfg.bcp47;

    recognition.onstart = () => setIsRecording(true);
    recognition.onend = () => setIsRecording(false);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput(transcript);
    };
    recognition.onerror = (event) => {
      setIsRecording(false);
      setError(
        event.error === 'not-allowed'
          ? 'Microphone permission denied. Please enable microphone access or type your question.'
          : `Voice recognition error: ${event.error}`
      );
    };

    recognitionRef.current = recognition;
  }, [language]);

  const toggleRecording = () => {
    setError('');
    if (!recognitionRef.current) {
      setError('Speech recognition is not supported in this browser. Please type your question.');
      return;
    }
    if (isRecording) recognitionRef.current.stop();
    else recognitionRef.current.start();
  };

  const handleSend = async (textOverride) => {
    const queryText = (textOverride ?? input).trim();
    if (!queryText || loading) return;

    setError('');
    const nextHistory = [...messages, { role: 'user', text: queryText }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      const loc = JSON.parse(localStorage.getItem('farmer_location') || '{}');
      const farmContext = {
        location: loc.district && loc.state ? `${loc.district}, ${loc.state}` : user.location || 'India',
        crops: user.crop ? [user.crop] : [],
      };

      const result = await queryAPI.askAI({
        query: queryText,
        farmContext,
        language,
        chatHistory: messages,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: result.response,
          provider: result.provider || 'AI',
          ragUsed: Boolean(result.ragUsed),
          sources: result.sources || [],
        },
      ]);
    } catch (err) {
      setError(err.message || 'AI advisory service is currently unavailable.');
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = () => {
    const initial = [
      {
        role: 'ai',
        text: 'Started a new advisory session. Ask any agricultural question below.',
        provider: null,
        sources: [],
      },
    ];
    setMessages(initial);
    localStorage.setItem('krishi_ai_history', JSON.stringify(initial));
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              AI Farming Assistant
            </h1>
            <DataSourceBadge source={DATA_SOURCE.AI_GENERATED} />
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Grounded in ICAR & government agricultural documents via RAG vector retrieval
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="h-9 px-3 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={clearHistory}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            New Session
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Suggested Questions & Session Info */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Suggested Questions
            </h2>
            <div className="space-y-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  disabled={loading}
                  className="w-full text-left p-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 text-xs text-slate-700 font-medium transition-colors disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Recent Queries ({messages.filter((m) => m.role === 'user').length})
            </h2>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {messages
                .filter((m) => m.role === 'user')
                .slice(-6)
                .reverse()
                .map((m, idx) => (
                  <div
                    key={idx}
                    onClick={() => setInput(m.text)}
                    className="text-xs text-slate-600 truncate py-1 px-2 rounded hover:bg-slate-50 cursor-pointer"
                  >
                    • {m.text}
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* Right Column: Conversation Workspace */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm flex flex-col h-[calc(100vh-220px)] min-h-[420px]">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl p-4 text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#064E3B] text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="whitespace-pre-line">{msg.text}</div>

                  {msg.role === 'ai' && (msg.provider || (msg.sources && msg.sources.length > 0)) && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <div className="flex flex-wrap items-center gap-2">
                        {msg.provider && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold uppercase text-[10px]">
                            Provider: {msg.provider}
                          </span>
                        )}
                        {msg.ragUsed && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-semibold text-[10px]">
                            RAG Grounded
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(msg.text, language)}
                        className="text-emerald-700 font-semibold hover:underline"
                      >
                        Listen
                      </button>
                    </div>
                  )}

                  {msg.role === 'ai' && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 text-[11px] text-slate-500">
                      <strong>Sources:</strong> {msg.sources.join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500">
                  Retrieving RAG knowledge & generating AI advisory...
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="mx-5 mb-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="p-4 border-t border-slate-200 bg-slate-50/70 flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleRecording}
              className={`h-10 px-3.5 rounded-lg text-xs font-semibold border transition-colors ${
                isRecording
                  ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {isRecording ? 'Listening...' : 'Voice'}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask about crops, irrigation, soil, pests, or schemes..."
              className="flex-1 h-10 px-3.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#059669]"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              className="h-10 px-5 rounded-lg bg-[#059669] hover:bg-[#064E3B] text-white text-xs font-semibold disabled:opacity-50 transition-colors"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
