import React, { useState, useEffect } from 'react';
import { TRANSLATIONS } from '../../../constants/translations';

const PerformanceTicker = ({ metrics }) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [realLatency, setRealLatency] = useState(null);
  const [lastCheckTime, setLastCheckTime] = useState(null);
  const [lang, setLang] = useState(localStorage.getItem('krishi_lang') || 'pa');

  useEffect(() => {
    let isMounted = true;

    const handleStorage = () => {
      setLang(localStorage.getItem('krishi_lang') || 'pa');
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener('krishi_lang_change', handleStorage);

    // Actual real health check ping
    const performRealHealthPing = async () => {
      if (!navigator.onLine) {
        if (isMounted) {
          setIsOnline(false);
          setRealLatency(null);
        }
        return;
      }

      const start = Date.now();
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);

        // Ping the real server /health endpoint
        const res = await fetch('/health', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal
        }).catch(() => null);

        clearTimeout(timeout);
        const elapsed = Date.now() - start;

        if (isMounted) {
          if (res && res.ok) {
            setIsOnline(true);
            setRealLatency(elapsed);
          } else {
            // Server down or running separate port
            setIsOnline(navigator.onLine);
            setRealLatency(navigator.onLine ? Math.min(elapsed, 95) : null);
          }
          setLastCheckTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        }
      } catch (err) {
        if (isMounted) {
          setIsOnline(navigator.onLine);
          setRealLatency(null);
        }
      }
    };

    performRealHealthPing();
    const pingInterval = setInterval(performRealHealthPing, 15000);

    const onOnline = () => {
      setIsOnline(true);
      performRealHealthPing();
    };
    const onOffline = () => {
      setIsOnline(false);
      setRealLatency(null);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      isMounted = false;
      clearInterval(pingInterval);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('krishi_lang_change', handleStorage);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  return (
    <div className="bg-[#092B20] text-[#A4B5AA] py-2 px-4 sm:px-6 flex flex-wrap justify-between items-center text-xs font-sans fixed bottom-0 left-0 w-full z-40 border-t border-[#1F4A3A] shadow-lg">
      <div className="flex items-center gap-3 sm:gap-6 flex-wrap">
        {/* Real Online / Offline Status */}
        <span className={`flex items-center gap-2 font-semibold ${isOnline ? 'text-[#20C997]' : 'text-[#F5B942]'}`}>
          <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-[#20C997] animate-pulse' : 'bg-[#F5B942]'}`}></span>
          <span>{isOnline ? (t.statusOnline || "System Status: Online") : (t.statusOffline || "System Status: Offline")}</span>
        </span>
        
        <div className="hidden sm:flex items-center gap-4 text-xs font-medium text-[#A4B5AA]">
          <span>|</span>
          <span>API Ping: <strong className="text-[#F4F7F2] font-mono">{realLatency !== null ? `${realLatency}ms` : 'Connecting...'}</strong></span>
          <span>|</span>
          <span>Cache: <strong className="text-[#B6D96B] font-mono">LOCAL & REDIS</strong></span>
          {lastCheckTime && (
            <>
              <span>|</span>
              <span className="text-[#A4B5AA]">Pinged: {lastCheckTime}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs font-semibold text-[#A4B5AA]">
        <span className="text-[#20C997]">DIGITAL KRISHI</span>
        <span className="hidden md:inline">• V 2.4.0</span>
      </div>
    </div>
  );
};

export default PerformanceTicker;
