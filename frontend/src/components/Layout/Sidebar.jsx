import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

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

  const userRole = getUserRole();
  const isAdmin = ADMIN_ROLES.includes(userRole);

  const navGroups = [
    {
      title: 'OVERVIEW',
      items: [
        { label: 'Dashboard', path: '/' },
        { label: 'AI Farming Assistant', path: '/query' },
      ],
    },
    {
      title: 'FARM MANAGEMENT',
      items: [
        { label: 'My Farms', path: '/farms' },
        { label: 'Crop Management', path: '/crop-rec' },
        { label: 'Crop Rotation', path: '/onboard' },
        { label: 'Farm Passport', path: '/passport' },
      ],
    },
    {
      title: 'INTELLIGENCE',
      items: [
        { label: 'Weather Intelligence', path: '/weather' },
        { label: 'Satellite & NDVI Monitoring', path: '/ndvi' },
        { label: 'Crop Disease Detection', path: '/disease' },
        { label: 'Yield Prediction', path: '/yield' },
        { label: 'Mandi Market Intelligence', path: '/market-explorer' },
      ],
    },
    {
      title: 'FINANCIAL MANAGEMENT',
      items: [
        { label: 'Expense Tracking', path: '/farms' },
        { label: 'Farm ROI', path: '/roi' },
        { label: 'Financial Analytics', path: '/analytics' },
      ],
    },
    {
      title: 'SERVICES',
      items: [
        { label: 'Government Schemes', path: '/schemes' },
        { label: 'Pest Alerts', path: '/pest' },
        { label: 'Farmer Community', path: '/community' },
        { label: 'Offline Queue', path: '/offline' },
      ],
    },
    ...(isAdmin
      ? [
          {
            title: 'ADMINISTRATION',
            items: [{ label: 'Admin Dashboard', path: '/admin' }],
          },
        ]
      : []),
  ];

  const renderLinks = () => (
    <div className="p-4 space-y-5">
      {navGroups.map((group) => (
        <div key={group.title}>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-300/80">
            {group.title}
          </div>
          <nav className="space-y-0.5">
            {group.items.map((item) => (
              <NavLink
                key={`${group.title}-${item.label}`}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `block px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#059669] text-white font-semibold shadow-sm'
                      : 'text-emerald-100/85 hover:bg-emerald-900/60 hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:block saas-sidebar">
        {renderLinks()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          onClick={() => setMobileOpen(false)}
        >
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" />
          <aside
            className="relative w-72 max-w-[85vw] h-full bg-[#064E3B] text-white overflow-y-auto z-10 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-emerald-800 flex items-center justify-between">
              <span
                onClick={() => navigate('/')}
                className="text-sm font-bold tracking-tight cursor-pointer"
              >
                Digital Krishi Officer
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="px-2 py-1 rounded bg-emerald-900 text-xs text-emerald-100"
              >
                Close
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
