import React, { useState, useEffect, useRef } from 'react';
import { Bot, Mic, Send, Volume2, Plus, Sparkles, RotateCcw } from 'lucide-react';
import { queryAPI } from '../../services/api';
import { speakText } from '../../services/speechService';
import DataSourceBadge from '../../components/UI/DataSourceBadge';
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
  const [lastFailedQuery, setLastFailedQuery] = useState('');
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
    setLastFailedQuery('');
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
      setLastFailedQuery(queryText);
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
    setError('');
    setLastFailedQuery('');
    localStorage.setItem('krishi_ai_history', JSON.stringify(initial));
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#20C997]/15 border border-[#20C997]/30 flex items-center justify-center text-[#20C997]">
              <Bot className="w-4 h-4" />
            </div>
            <h1 className="text-xl font-bold text-[#F4F7F2] tracking-tight font-['Manrope']">
              AI Farming Assistant
            </h1>
            <DataSourceBadge source={DATA_SOURCE.AI_GENERATED} />
          </div>
          <p className="text-xs text-[#A4B5AA] mt-1">
            Grounded in ICAR & government agricultural documents via RAG vector retrieval
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="h-9 px-3 text-xs font-semibold bg-[#102C23] border border-[#20C997]/25 rounded-lg text-[#F4F7F2]"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={clearHistory}
            className="h-9 px-3 rounded-lg border border-[#20C997]/25 bg-[#102C23] hover:bg-[#15382B] text-xs font-semibold text-[#F4F7F2] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-[#20C997]" />
            <span>New Session</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-4">
          <div className="bg-[#102C23] border border-[#20C997]/15 rounded-xl p-4 shadow-sm">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#A4B5AA] mb-3 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#B6D96B]" />
              <span>Suggested Questions</span>
            </h2>
            <div className="space-y-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  disabled={loading}
                  className="w-full text-left p-2.5 rounded-lg border border-[#20C997]/15 bg-[#092B20] hover:bg-[#15382B] hover:border-[#20C997]/40 text-xs text-[#F4F7F2] font-medium transition-colors disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#102C23] border border-[#20C997]/15 rounded-xl p-4 shadow-sm">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#A4B5AA] mb-2">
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
                    className="text-xs text-[#A4B5AA] hover:text-[#20C997] truncate py-1 px-2 rounded hover:bg-[#15382B] cursor-pointer"
                  >
                    • {m.text}
                  </div>
                ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 bg-[#102C23] border border-[#20C997]/15 rounded-xl shadow-sm flex flex-col h-[calc(100vh-225px)] min-h-[420px]">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl p-4 text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#20C997] text-[#071B16] font-medium'
                      : 'bg-[#092B20] border border-[#20C997]/20 text-[#F4F7F2]'
                  }`}
                >
                  <div className="whitespace-pre-line">{msg.text}</div>

                  {msg.role === 'ai' && (msg.provider || (msg.sources && msg.sources.length > 0)) && (
                    <div className="mt-3 pt-2.5 border-t border-[#20C997]/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A4B5AA]">
                      <div className="flex flex-wrap items-center gap-2">
                        {msg.provider && (
                          <span className="px-2 py-0.5 rounded bg-[#20C997]/15 text-[#20C997] border border-[#20C997]/30 font-semibold uppercase text-[10px]">
                            Provider: {msg.provider}
                          </span>
                        )}
                        {msg.ragUsed && (
                          <span className="px-2 py-0.5 rounded bg-[#B6D96B]/15 text-[#B6D96B] border border-[#B6D96B]/30 font-semibold text-[10px]">
                            RAG Grounded
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(msg.text, language)}
                        className="text-[#20C997] font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Listen</span>
                      </button>
                    </div>
                  )}

                  {msg.role === 'ai' && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 text-[11px] text-[#A4B5AA]">
                      <strong className="text-[#F4F7F2]">Sources:</strong> {msg.sources.join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-[#092B20] border border-[#20C997]/20 rounded-xl px-4 py-3 text-xs text-[#20C997] inline-flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#20C997] animate-ping" />
                  <span>Retrieving RAG knowledge & generating AI advisory...</span>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="mx-5 mb-2 p-3 rounded-lg bg-[#F06B72]/15 border border-[#F06B72]/35 text-xs text-[#F06B72] flex items-center justify-between gap-2">
              <span>{error}</span>
              {lastFailedQuery && (
                <button
                  type="button"
                  onClick={() => handleSend(lastFailedQuery)}
                  className="px-2.5 py-1 rounded bg-[#F06B72]/20 hover:bg-[#F06B72]/30 text-[#F4F7F2] font-semibold inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          <div className="p-4 border-t border-[#20C997]/15 bg-[#092B20] flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleRecording}
              className={`h-10 px-3.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                isRecording
                  ? 'bg-[#F06B72] text-white border-[#F06B72] animate-pulse'
                  : 'bg-[#102C23] text-[#F4F7F2] border-[#20C997]/25 hover:bg-[#15382B]'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{isRecording ? 'Listening...' : 'Voice'}</span>
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask about crops, irrigation, soil, pests, or schemes..."
              className="flex-1 h-10 px-3.5 text-xs sm:text-sm bg-[#102C23] border border-[#20C997]/25 rounded-lg text-[#F4F7F2] focus:outline-none focus:border-[#20C997]"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              className="h-10 px-5 rounded-lg bg-[#20C997] hover:bg-[#18b083] text-[#071B16] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
