import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, Globe, LogOut, LogIn, Menu, Sprout } from 'lucide-react';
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
      <header className="h-16 bg-[#092B20] border-b border-[#20C997]/15 px-4 md:px-6 flex items-center justify-between gap-4 flex-shrink-0 z-40">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('toggle-mobile-sidebar'))}
            className="md:hidden p-2 rounded-lg border border-[#20C997]/25 bg-[#102C23] text-[#F4F7F2] hover:bg-[#15382B]"
            aria-label="Toggle navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div onClick={() => navigate('/')} className="flex items-center gap-2.5 cursor-pointer">
            <div className="w-9 h-9 rounded-lg bg-[#20C997]/15 border border-[#20C997]/35 text-[#20C997] flex items-center justify-center">
              <Sprout className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-[#F4F7F2] tracking-tight font-['Manrope']">
                Digital Krishi Officer
              </div>
              <div className="text-[11px] font-medium text-[#A4B5AA] hidden sm:block">
                Precision Agriculture Platform
              </div>
            </div>
          </div>
        </div>

        <div className="relative flex-1 max-w-md hidden sm:block">
          <Search className="w-3.5 h-3.5 text-[#A4B5AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
            className="w-full h-9 pl-9 pr-3 text-xs bg-[#102C23] border border-[#20C997]/20 rounded-lg text-[#F4F7F2] placeholder-[#A4B5AA]/70 focus:outline-none focus:border-[#20C997]"
          />
          {showSearchResults && filteredRoutes.length > 0 && (
            <div className="absolute left-0 right-0 top-11 bg-[#102C23] border border-[#20C997]/25 rounded-xl shadow-2xl py-1.5 z-50">
              {filteredRoutes.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onMouseDown={() => {
                    navigate(item.path);
                    setSearch('');
                    setShowSearchResults(false);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-[#F4F7F2] hover:bg-[#15382B] hover:text-[#20C997]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex items-center">
            <Globe className="w-3.5 h-3.5 text-[#A4B5AA] absolute left-2.5 pointer-events-none" />
            <select
              value={lang}
              onChange={(e) => handleLangChange(e.target.value)}
              aria-label="Language selector"
              className="h-9 pl-7 pr-2.5 text-xs font-semibold bg-[#102C23] border border-[#20C997]/20 rounded-lg text-[#F4F7F2] focus:outline-none focus:border-[#20C997]"
            >
              <option value="en">EN</option>
              <option value="hi">हिन्दी</option>
              <option value="pa">ਪੰਜਾਬੀ</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIsNotifOpen(true)}
            className="h-9 px-3 rounded-lg border border-[#20C997]/20 bg-[#102C23] text-xs font-semibold text-[#F4F7F2] hover:bg-[#15382B] inline-flex items-center gap-1.5"
          >
            <Bell className="w-3.5 h-3.5 text-[#20C997]" />
            <span className="hidden sm:inline">Alerts</span>
          </button>

          <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-[#20C997]/15">
            <div className="w-8 h-8 rounded-full bg-[#20C997]/20 border border-[#20C997]/40 text-[#20C997] flex items-center justify-center text-xs font-bold">
              {userInfo.initials}
            </div>
            <div className="leading-tight">
              <div className="text-xs font-semibold text-[#F4F7F2]">{userInfo.name}</div>
              <div className="text-[10px] font-medium text-[#A4B5AA]">{userInfo.role}</div>
            </div>
          </div>

          {isGuest ? (
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('guest_mode');
                navigate('/login');
              }}
              className="h-9 px-3.5 rounded-lg bg-[#20C997] hover:bg-[#18b083] text-[#071B16] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3 rounded-lg border border-[#20C997]/20 bg-[#102C23] hover:bg-[#F06B72]/15 hover:text-[#F06B72] hover:border-[#F06B72]/40 text-[#F4F7F2] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          )}
        </div>
      </header>

      <NotificationPanel isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
    </>
  );
};

export default Navbar;
