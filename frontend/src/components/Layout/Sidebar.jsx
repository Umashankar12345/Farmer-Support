import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Bot,
  Tractor,
  Sprout,
  RefreshCw,
  IdCard,
  CloudSun,
  Satellite,
  ScanLine,
  TrendingUp,
  Store,
  Wallet,
  Calculator,
  BarChart3,
  Landmark,
  Bug,
  Users,
  WifiOff,
  ShieldCheck,
  X,
} from 'lucide-react';

const ADMIN_ROLES = ['Officer', 'Admin', 'Expert'];

const Sidebar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleToggle = () => setMobileOpen((prev) => !prev);
    const handleClose = () => setMobileOpen(false);
    window.addEventListener('toggle-mobile-sidebar', handleToggle);
    window.addEventListener('close-mobile-sidebar', handleClose);
    return () => {
      window.removeEventListener('toggle-mobile-sidebar', handleToggle);
      window.removeEventListener('close-mobile-sidebar', handleClose);
    };
  }, []);

  const getUserRole = () => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return u.role || localStorage.getItem('user_role') || 'Farmer';
    } catch {
      return 'Farmer';
    }
  };

  const isAdmin = ADMIN_ROLES.includes(getUserRole());

  const navGroups = [
    {
      title: 'OVERVIEW',
      items: [
        { label: 'Dashboard', path: '/', icon: LayoutDashboard },
        { label: 'AI Farming Assistant', path: '/query', icon: Bot },
      ],
    },
    {
      title: 'FARM MANAGEMENT',
      items: [
        { label: 'My Farms', path: '/farms', icon: Tractor },
        { label: 'Crop Management', path: '/crop-rec', icon: Sprout },
        { label: 'Crop Rotation', path: '/onboard', icon: RefreshCw },
        { label: 'Farm Passport', path: '/passport', icon: IdCard },
      ],
    },
    {
      title: 'INTELLIGENCE',
      items: [
        { label: 'Weather Intelligence', path: '/weather', icon: CloudSun },
        { label: 'Satellite & NDVI', path: '/ndvi', icon: Satellite },
        { label: 'Crop Disease Detection', path: '/disease', icon: ScanLine },
        { label: 'Yield Prediction', path: '/yield', icon: TrendingUp },
        { label: 'Mandi Market Intel', path: '/market-explorer', icon: Store },
      ],
    },
    {
      title: 'FINANCIAL MANAGEMENT',
      items: [
        { label: 'Expense Tracking', path: '/farms?section=expenses', icon: Wallet },
        { label: 'Farm ROI', path: '/roi', icon: Calculator },
        { label: 'Financial Analytics', path: '/analytics', icon: BarChart3 },
      ],
    },
    {
      title: 'SERVICES',
      items: [
        { label: 'Government Schemes', path: '/schemes', icon: Landmark },
        { label: 'Pest Alerts', path: '/pest', icon: Bug },
        { label: 'Farmer Community', path: '/community', icon: Users },
        { label: 'Offline Queue', path: '/offline', icon: WifiOff },
      ],
    },
    ...(isAdmin
      ? [
          {
            title: 'ADMINISTRATION',
            items: [{ label: 'Admin Dashboard', path: '/admin', icon: ShieldCheck }],
          },
        ]
      : []),
  ];

  const renderLinks = () => (
    <div className="p-4 space-y-5">
      {navGroups.map((group) => (
        <div key={group.title}>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-[#A4B5AA]/70">
            {group.title}
          </div>
          <nav className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const currentFull = `${location.pathname}${location.search}`;
              const activeMatch = item.path.includes('?')
                ? currentFull === item.path
                : location.pathname === item.path && !location.search.includes('section=expenses');
              return (
                <NavLink
                  key={`${group.title}-${item.label}`}
                  to={item.path}
                  className={() =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      activeMatch
                        ? 'bg-[#20C997]/15 text-[#20C997] border border-[#20C997]/30 font-semibold'
                        : 'text-[#A4B5AA] hover:bg-[#102C23] hover:text-[#F4F7F2] border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <aside className="hidden md:block saas-sidebar">{renderLinks()}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" onClick={() => setMobileOpen(false)}>
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" />
          <aside
            className="relative w-72 max-w-[85vw] h-full bg-[#092B20] text-[#F4F7F2] overflow-y-auto z-10 border-r border-[#20C997]/20 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#20C997]/15 flex items-center justify-between">
              <span
                onClick={() => navigate('/')}
                className="text-sm font-bold tracking-tight cursor-pointer font-['Manrope']"
              >
                Digital Krishi Officer
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded bg-[#102C23] text-[#A4B5AA] hover:text-[#F4F7F2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderLinks()}
          </aside>
        </div>
      )}
    </>
  );
};

export default Sidebar;
