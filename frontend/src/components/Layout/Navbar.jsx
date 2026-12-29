import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import NotificationPanel from '../Notifications/NotificationPanel';

const QUICK_ROUTES = [
  { label: 'Dashboard', path: '/' },
  { label: 'AI Farming Assistant', path: '/query' },
  { label: 'My Farms', path: '/farms' },
  { label: 'Weather Intelligence', path: '/weather' },
  { label: 'Satellite & NDVI Monitoring', path: '/ndvi' },
  { label: 'Crop Disease Detection', path: '/disease' },
  { label: 'Mandi Market Intelligence', path: '/market-explorer' },
  { label: 'Yield Prediction', path: '/yield' },
  { label: 'Farm ROI', path: '/roi' },
  { label: 'Government Schemes', path: '/schemes' },
  { label: 'Pest Alerts', path: '/pest' },
  { label: 'Farm Passport', path: '/passport' },
];

const Navbar = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [lang, setLang] = useState(localStorage.getItem('krishi_lang') || 'en');

  const isGuest = localStorage.getItem('guest_mode') === 'true';

  useEffect(() => {
    const syncLang = () => setLang(localStorage.getItem('krishi_lang') || 'en');
    window.addEventListener('krishi_lang_change', syncLang);
    return () => window.removeEventListener('krishi_lang_change', syncLang);
  }, []);

  const handleLangChange = (nextLang) => {
    setLang(nextLang);
    localStorage.setItem('krishi_lang', nextLang);
    window.dispatchEvent(new Event('krishi_lang_change'));
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('krishi_jwt');
    localStorage.removeItem('guest_mode');
    localStorage.removeItem('user_role');
    navigate('/welcome');
  };

  const getUserInfo = () => {
    try {
      if (isGuest) return { name: 'Visitor Mode', role: 'Guest', initials: 'GU' };
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name || 'Farmer';
      const initials = fullName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      return { name: fullName, role: u.role || 'Farmer', initials: initials || 'KS' };
    } catch {
      return { name: 'Farmer', role: 'Farmer', initials: 'KS' };
    }
  };

  const userInfo = getUserInfo();
  const filteredRoutes = search.trim()
    ? QUICK_ROUTES.filter((r) => r.label.toLowerCase().includes(search.toLowerCase()))
    : [];

  return (
    <>
      <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-4 flex-shrink-0 z-40">
        {/* Left: Mobile menu toggle + Brand */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('toggle-mobile-sidebar'))}
            className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            aria-label="Toggle navigation"
          >
            ☰
          </button>
          <div
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-[#064E3B] text-white flex items-center justify-center font-bold text-sm tracking-tight">
              DK
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-slate-900 tracking-tight">
                Digital Krishi Officer
              </div>
              <div className="text-[11px] font-medium text-slate-500 hidden sm:block">
                Enterprise Farm Intelligence
              </div>
            </div>
          </div>
        </div>

        {/* Center: Search */}
        <div className="relative flex-1 max-w-md hidden sm:block">
          <input
            type="text"
            value={search}
            onFocus={() => setShowSearchResults(true)}
            onBlur={() => setTimeout(() => setShowSearchResults(false), 180)}
            onChange={(e) => {
              setSearch(e.target.value);
              setShowSearchResults(true);
            }}
            placeholder="Search modules (NDVI, Mandi, Weather, Schemes)..."
            className="w-full h-9 pl-3.5 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#059669] focus:bg-white"
          />
          {showSearchResults && filteredRoutes.length > 0 && (
            <div className="absolute left-0 right-0 top-11 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50">
              {filteredRoutes.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onMouseDown={() => {
                    navigate(item.path);
                    setSearch('');
                    setShowSearchResults(false);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-[#064E3B]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Language, Notifications, Profile, Auth */}
        <div className="flex items-center gap-2.5">
          <select
            value={lang}
            onChange={(e) => handleLangChange(e.target.value)}
            aria-label="Language selector"
            className="h-9 px-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-[#059669]"
          >
            <option value="en">EN</option>
            <option value="hi">हिन्दी</option>
            <option value="pa">ਪੰਜਾਬੀ</option>
          </select>

          <button
            type="button"
            onClick={() => setIsNotifOpen(true)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Alerts
          </button>

          <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="w-8 h-8 rounded-full bg-emerald-100 text-[#064E3B] flex items-center justify-center text-xs font-bold">
              {userInfo.initials}
            </div>
            <div className="leading-tight">
              <div className="text-xs font-semibold text-slate-900">{userInfo.name}</div>
              <div className="text-[10px] font-medium text-slate-500">{userInfo.role}</div>
            </div>
          </div>

          {isGuest ? (
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('guest_mode');
                navigate('/login');
              }}
              className="h-9 px-3.5 rounded-lg bg-[#059669] hover:bg-[#064E3B] text-white text-xs font-semibold transition-colors"
            >
              Sign In
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 text-xs font-semibold transition-colors"
            >
              Sign Out
            </button>
          )}
        </div>
      </header>

      <NotificationPanel isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
    </>
  );
};

export default Navbar;
