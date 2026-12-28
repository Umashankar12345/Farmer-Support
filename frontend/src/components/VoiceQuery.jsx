import React, { useState, useEffect, useRef } from "react";
import { speakText } from "../services/speechService";

const VOICE_LANGS = [
  { code: "en", bcp47: "en-IN", label: "English" },
  { code: "hi", bcp47: "hi-IN", label: "हिन्दी" },
  { code: "pa", bcp47: "pa-IN", label: "ਪੰਜਾਬੀ" },
];

export default function VoiceQuery({ onTelemetryUpdate }) {
  const [isListening, setIsListening] = useState(false);
  const [language, setLanguage] = useState("hi");
  const [transcript, setTranscript] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [error, setError] = useState("");
  const [tokensPerSec, setTokensPerSec] = useState(0);
  const [speechSupported, setSpeechSupported] = useState(true);
  const recognitionRef = useRef(null);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return;
    }

    const langObj = VOICE_LANGS.find((l) => l.code === language) || VOICE_LANGS[0];
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = langObj.bcp47;

    recognition.onresult = (event) => {
      const text = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join("");
      setTranscript(text);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      setError(
        event.error === "not-allowed"
          ? "Microphone permission denied. Please enable microphone access or type your question."
          : `Voice input error: ${event.error}`
      );
    };

    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
  }, [language]);

  const toggleListening = () => {
    setError("");
    if (!recognitionRef.current) {
      setError("Speech recognition is not supported in this browser. Type your question below.");
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setTranscript("");
      recognitionRef.current.start();
      setIsListening(true);
    }
  };

  const processVoiceQuery = async () => {
    if (!transcript.trim()) return;

    const startTime = performance.now();
    setError("");
    setAiResponse("Analyzing agronomic query...");

    try {
      const response = await fetch("/api/ai/groq-query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: transcript, language }),
      });

      const data = await response.json();
      if (!response.ok || !data.answer) {
        throw new Error(data.error || "AI service unavailable");
      }

      const endTime = performance.now();
      const totalTimeSec = Math.max(0.1, (endTime - startTime) / 1000);
      const estimatedTokens = data.answer.split(" ").length * 1.33;
      const tps = (estimatedTokens / totalTimeSec).toFixed(1);

      setTokensPerSec(tps);
      setAiResponse(data.answer);
      speakText(data.answer, language);

      if (onTelemetryUpdate) {
        onTelemetryUpdate({
          latencyMs: Math.round(endTime - startTime),
          tokensPerSec: tps,
          aiModel: data.provider || "AI Assistant",
        });
      }
    } catch (err) {
      setAiResponse("");
      setError(err.message || "Failed to process voice query. Check network connection.");
    }
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
      <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
        <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
          🎙️ Hands-Free Voice Advisory
        </h3>
        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 font-semibold text-slate-700"
          >
            {VOICE_LANGS.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
          {tokensPerSec > 0 && (
            <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
              {tokensPerSec} tokens/sec
            </span>
          )}
        </div>
      </div>

      <div className="flex gap-2 mb-3">
        <button
          onClick={toggleListening}
          disabled={!speechSupported}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 disabled:opacity-40 ${
            isListening
              ? "bg-rose-500 text-white animate-pulse"
              : "bg-emerald-600 hover:bg-emerald-700 text-white"
          }`}
        >
          {isListening ? "🛑 Listening..." : "🎤 Speak Query"}
        </button>

        <button
          onClick={processVoiceQuery}
          disabled={!transcript.trim() || isListening}
          className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-40"
        >
          Ask AI
        </button>
      </div>

      <textarea
        rows={2}
        value={transcript}
        onChange={(e) => setTranscript(e.target.value)}
        placeholder="Click Speak or type your question (e.g., Wheat irrigation schedule in Rajasthan)"
        className="w-full text-xs bg-slate-50 p-3 rounded-xl text-slate-700 border border-slate-100 mb-2 focus:outline-none focus:border-emerald-500"
      />

      {error && (
        <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-xs text-rose-700 mb-2">
          {error}
        </div>
      )}

      {aiResponse && (
        <div className="bg-emerald-50/50 border border-emerald-200 p-3 rounded-xl text-xs text-slate-700">
          <div className="flex items-center justify-between mb-1">
            <strong>AI Response:</strong>
            <button
              type="button"
              onClick={() => speakText(aiResponse, language)}
              className="text-[11px] font-bold text-emerald-700 hover:underline"
            >
              🔊 Listen
            </button>
          </div>
          {aiResponse}
        </div>
      )}
    </div>
  );
}
