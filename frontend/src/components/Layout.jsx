import { useState, useEffect, useRef } from 'react';
import { NavLink, Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ArrowUpRight,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket, useSyncRefresh } from '../context/SocketContext.jsx';
import { api } from '../api/client.js';

const PRIMARY_NAV = [
  { to: '/', label: 'Home', public: true },
  { to: '/dashboard', label: 'Dashboard', roles: ['ADMIN', 'MANAGER', 'DIRECTOR', 'VIEWER'] },
  { to: '/orders', label: 'Orders', roles: ['ADMIN', 'MANAGER'] },
  { to: '/approvals', label: 'Approvals', roles: ['ADMIN', 'MANAGER', 'DIRECTOR'] },
  { to: '/agents', label: 'Agent Log', roles: ['ADMIN', 'MANAGER', 'DIRECTOR', 'VIEWER'] },
  { to: '/architecture', label: 'Architecture', public: true },
];

const MODULE_NAV = [
  { to: '/inventory', label: 'Inventory', roles: ['ADMIN', 'MANAGER'] },
  { to: '/procurement', label: 'Procurement', roles: ['ADMIN', 'MANAGER'] },
  { to: '/transport', label: 'Transportation', roles: ['ADMIN', 'MANAGER'] },
  { to: '/finance', label: 'Finance', roles: ['ADMIN', 'DIRECTOR'] },
  { to: '/operations', label: 'Operations', roles: ['ADMIN', 'MANAGER', 'DIRECTOR'] },
  { to: '/reports', label: 'AI Metrics', roles: ['ADMIN', 'DIRECTOR', 'VIEWER'] },
  { to: '/users', label: 'Users & Depts', roles: ['ADMIN'] },
  { to: '/settings', label: 'Settings', roles: ['ADMIN'] },
];

export function Layout() {
  const { user, loading, logout } = useAuth();
  const socketCtx = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [modulesOpen, setModulesOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const modulesRef = useRef(null);

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/agents/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    if (user && !loading) {
      fetchNotifications();
    } else if (!user) {
      setNotifications([]);
    }
  }, [user, loading]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (modulesRef.current && !modulesRef.current.contains(e.target)) {
        setModulesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useSyncRefresh(
    ['notification:created', 'approval:requested', 'approval:approved', 'approval:rejected', 'finance:anomaly', 'inventory:shortage', 'operations:updated'],
    fetchNotifications
  );

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markRead = async (n) => {
    try {
      await api.patch(`/agents/notifications/${n._id}/read`);
      setNotifications((prev) => prev.map((item) => (item._id === n._id ? { ...item, isRead: true } : item)));
      if (n.link) {
        setNotifOpen(false);
        navigate(n.link);
      }
    } catch {
      // ignore
    }
  };

  const visiblePrimary = PRIMARY_NAV.filter((item) => {
    if (item.public) return true;
    if (!user) return false;
    return !item.roles || item.roles.includes(user.role);
  });

  const visibleModules = user
    ? MODULE_NAV.filter((item) => !item.roles || item.roles.includes(user.role))
    : [];

  const isModuleRouteActive = visibleModules.some((m) => m.to === location.pathname);
  const isFullBleedPage = location.pathname === '/' || location.pathname === '/login';

  return (
    <div className="min-h-screen flex flex-col bg-[#eaecf0] text-slate-900">
      {/* Website-Style Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)]">
        {/* Top route transition shimmer bar */}
        <div
          key={`bar-${location.pathname}`}
          className="h-[2.5px] w-full bg-gradient-to-r from-[#1d75b8] via-sky-400 to-[#1d75b8] animate-nav-progress pointer-events-none"
        />

        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-1.5 shrink-0 group">
            <span className="text-2xl font-extrabold tracking-tight text-slate-900 transition-transform duration-200 group-hover:scale-[1.02]">
              Agent<span className="text-[#1d75b8]">Ops</span>
            </span>
            <span className="text-[11px] font-semibold text-[#1d75b8] -mt-3">AI</span>
          </Link>

          {/* Center Horizontal Nav Links with animated underline hover & active state */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-7">
            {visiblePrimary.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative py-2 text-sm font-medium transition-all duration-200 after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-full after:rounded-full after:bg-[#1d75b8] after:transition-transform after:duration-200 after:origin-center ${
                    isActive
                      ? 'text-[#1d75b8] font-semibold after:scale-x-100'
                      : 'text-slate-600 hover:text-slate-900 after:scale-x-0 hover:after:scale-x-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            {visibleModules.length > 0 && (
              <div className="relative" ref={modulesRef}>
                <button
                  type="button"
                  onClick={() => setModulesOpen((v) => !v)}
                  className={`relative inline-flex items-center gap-1 py-2 text-sm font-medium transition-all duration-200 after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-full after:rounded-full after:bg-[#1d75b8] after:transition-transform after:duration-200 ${
                    isModuleRouteActive
                      ? 'text-[#1d75b8] font-semibold after:scale-x-100'
                      : 'text-slate-600 hover:text-slate-900 after:scale-x-0 hover:after:scale-x-100'
                  }`}
                >
                  <span>Modules</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${modulesOpen ? 'rotate-180' : ''}`} />
                </button>

                {modulesOpen && (
                  <div className="animate-dropdown-in absolute left-0 top-11 w-52 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 z-50">
                    {visibleModules.map((mod) => (
                      <NavLink
                        key={mod.to}
                        to={mod.to}
                        onClick={() => setModulesOpen(false)}
                        className={({ isActive }) =>
                          `block px-4 py-2 text-sm transition-all duration-150 ${
                            isActive
                              ? 'bg-sky-50 text-[#1d75b8] font-semibold translate-x-0.5'
                              : 'text-slate-700 hover:bg-slate-50 hover:translate-x-0.5'
                          }`
                        }
                      >
                        {mod.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )}
          </nav>

          {/* Right Action / Auth Area */}
          <div className="flex items-center gap-2.5 relative">
            {user ? (
              <>
                <span
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200/80"
                  title={socketCtx?.connected ? 'Socket.IO Real-Time Sync Connected' : 'Connecting...'}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      socketCtx?.connected ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  <span className="font-semibold text-slate-900">{user.role}</span>
                </span>

                <button
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    fetchNotifications();
                  }}
                  className="relative p-2 rounded-full text-slate-600 hover:bg-slate-100 border border-slate-200 transition-transform active:scale-95"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#1d75b8] hover:bg-[#165e96] text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0"
                >
                  <span>Sign Out</span>
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-sm font-semibold bg-[#1d75b8] hover:bg-[#165e96] text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0"
              >
                <span>Sign In</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            )}

            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            {notifOpen && user && (
              <div className="animate-dropdown-in absolute right-0 top-12 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                  <span className="text-xs font-semibold text-slate-700 uppercase">Notifications</span>
                  <button
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-slate-500 hover:text-slate-700"
                  >
                    Close
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">No notifications</div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n._id}
                        onClick={() => markRead(n)}
                        className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                          n.isRead ? 'opacity-65' : 'bg-sky-50/40'
                        }`}
                      >
                        <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                        <div className="text-xs text-slate-600 mt-0.5">{n.message}</div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        {mobileOpen && (
          <div className="animate-dropdown-in md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {[...visiblePrimary, ...visibleModules].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive ? 'bg-sky-50 text-[#1d75b8] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            {user && (
              <button
                onClick={() => {
                  setMobileOpen(false);
                  logout();
                  navigate('/login');
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                Sign Out ({user.role})
              </button>
            )}
          </div>
        )}
      </header>

      {/* Body replaced cleanly via Outlet with smooth page transition & layered soft-gray contrast */}
      <main className="flex-1 w-full bg-[#eaecf0]">
        {isFullBleedPage ? (
          <div key={location.pathname} className="animate-page-enter w-full">
            <Outlet />
          </div>
        ) : (
          <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-6">
            <div
              key={location.pathname}
              className="animate-page-enter bg-[#f5f6f8] border border-white/80 rounded-3xl shadow-[0_8px_32px_rgba(15,23,42,0.05)] p-4 sm:p-6 lg:p-8"
            >
              <Outlet />
            </div>
          </div>
        )}
      </main>

      {socketCtx?.liveToast && user && (
        <div className="fixed bottom-4 right-4 z-50 bg-white border border-slate-200 shadow-lg rounded-full px-4 py-2 flex items-center gap-2 text-xs text-slate-700 animate-dropdown-in">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
          <span className="font-mono font-semibold text-[#1d75b8]">{socketCtx.liveToast.event}</span>
          <span>synced</span>
        </div>
      )}
    </div>
  );
}
