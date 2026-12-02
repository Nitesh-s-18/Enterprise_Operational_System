import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Truck,
  Landmark,
  Factory,
  Bot,
  ShieldCheck,
  BarChart3,
  Users,
  Settings,
  LogOut,
  Bell,
  Menu,
  X,
  Briefcase,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Palette,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useGlassTheme } from '../context/ThemeContext.jsx';
import { useSocket, useSyncRefresh } from '../context/SocketContext.jsx';
import { api } from '../api/client.js';

const ROLE_BADGE = {
  ADMIN: 'Full System Control',
  MANAGER: 'Orders & ₹20k–₹60k Approvals',
  DIRECTOR: 'Executive Risk & ≥ ₹60k Approvals',
  VIEWER: 'Read-Only Observer',
};

const NAV_GROUPS = [
  {
    group: 'CORE WORKFLOW',
    collapsible: false,
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, tag: 'LIVE' },
      { to: '/orders', label: 'Orders & Flow', icon: ShoppingCart, tag: 'BOM', roles: ['ADMIN', 'MANAGER'] },
      { to: '/approvals', label: 'Approval Centre', icon: ShieldCheck, tag: 'HUMAN', roles: ['ADMIN', 'MANAGER', 'DIRECTOR'] },
      { to: '/agents', label: 'Agent Activity Log', icon: Bot, tag: '6 AI' },
      { to: '/architecture', label: 'Architecture & AI', icon: BookOpen, tag: 'DOCS' },
    ],
  },
  {
    group: 'DEPARTMENTS & ADMIN',
    collapsible: true,
    items: [
      { to: '/inventory', label: 'Inventory', icon: Package, tag: 'EOQ', roles: ['ADMIN', 'MANAGER'] },
      { to: '/procurement', label: 'Procurement', icon: Briefcase, tag: 'RFQ', roles: ['ADMIN', 'MANAGER'] },
      { to: '/transport', label: 'Transportation', icon: Truck, tag: 'FLEET', roles: ['ADMIN', 'MANAGER'] },
      { to: '/finance', label: 'Finance', icon: Landmark, tag: 'RISK', roles: ['ADMIN', 'DIRECTOR'] },
      { to: '/operations', label: 'Operations', icon: Factory, tag: 'GANTT', roles: ['ADMIN', 'MANAGER', 'DIRECTOR'] },
      { to: '/reports', label: 'AI Metrics', icon: BarChart3, tag: 'MAPE', roles: ['ADMIN', 'DIRECTOR', 'VIEWER'] },
      { to: '/users', label: 'Users & Depts', icon: Users, tag: 'RBAC', roles: ['ADMIN'] },
      { to: '/settings', label: 'Settings', icon: Settings, tag: 'CONF', roles: ['ADMIN'] },
    ],
  },
];

function BrandEmblem() {
  return (
    <svg width="30" height="30" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="nav-ag-grad" x1="4" y1="6" x2="36" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="55%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <path
        d="M20 4L35 31.5C35.8 33 34.7 34.8 33 34.8H23.2L17.6 24.8L22.5 16L14.3 30.8L11.8 34.8H7C5.3 34.8 4.2 33 5 31.5L20 4Z"
        fill="url(#nav-ag-grad)"
      />
    </svg>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const { glassTheme, setGlassTheme, samples } = useGlassTheme();
  const socketCtx = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [compactRail, setCompactRail] = useState(false);
  const [deptExpanded, setDeptExpanded] = useState(() =>
    ['/inventory', '/procurement', '/transport', '/finance', '/operations', '/reports', '/users', '/settings'].includes(
      window.location.pathname
    )
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const isCrystal = glassTheme === 'crystal';

  const fetchNotifications = async () => {
    try {
      const { data } = await api.get('/agents/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    fetchNotifications();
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

  const allItems = NAV_GROUPS.flatMap((g) => g.items);
  const currentTab = allItems.find((i) => i.to === location.pathname) || allItems[0];

  return (
    <div
      className="glass-shell min-h-screen flex relative overflow-x-hidden transition-colors duration-300"
      data-theme={glassTheme}
    >
      {/* Ambient Glassmorphism Background Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute -top-28 -left-24 w-[480px] h-[480px] rounded-full blur-[130px]"
          style={{ background: 'var(--g-orb-1)' }}
        />
        <div
          className="absolute bottom-[-120px] right-[-80px] w-[520px] h-[520px] rounded-full blur-[140px]"
          style={{ background: 'var(--g-orb-2)' }}
        />
      </div>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Floating Glass Side Tag/Tab Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 lg:sticky lg:top-3 lg:my-3 lg:ml-3 lg:h-[calc(100vh-1.5rem)] glass-panel lg:rounded-3xl flex flex-col transition-all duration-300 ${
          compactRail ? 'w-[86px]' : 'w-[270px]'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div
          className={`flex items-center justify-between px-4 h-16 border-b ${
            isCrystal ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <BrandEmblem />
            </div>
            {!compactRail && (
              <div className="min-w-0">
                <div className="font-bold text-base tracking-tight leading-none">
                  Agent<span className="text-indigo-400">Ops</span>
                </div>
                <div className="text-[10px] opacity-65 mt-1 tracking-wide uppercase">Control Dock</div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCompactRail((v) => !v)}
            title={compactRail ? 'Expand side tags' : 'Compact icon tags'}
            className={`hidden lg:flex p-1.5 rounded-xl border transition-colors ${
              isCrystal
                ? 'border-slate-900/10 hover:bg-white/60 text-slate-600'
                : 'border-white/10 hover:bg-white/10 text-slate-300'
            }`}
          >
            {compactRail ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <button className="lg:hidden opacity-70" onClick={() => setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Side Tag / Tab Pills */}
        <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto">
          {NAV_GROUPS.map((group) => {
            const visible = group.items.filter((it) => !it.roles || it.roles.includes(user?.role));
            if (!visible.length) return null;
            const isOpen = !group.collapsible || deptExpanded || compactRail;

            return (
              <div key={group.group} className="space-y-1.5">
                {!compactRail && (
                  group.collapsible ? (
                    <button
                      type="button"
                      onClick={() => setDeptExpanded((v) => !v)}
                      className="w-full flex items-center justify-between px-3 py-1 text-[10px] font-bold tracking-widest uppercase opacity-60 hover:opacity-100 transition-opacity"
                    >
                      <span>{group.group} ({visible.length})</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                  ) : (
                    <div className="px-3 text-[10px] font-bold tracking-widest uppercase opacity-50">
                      {group.group}
                    </div>
                  )
                )}

                {isOpen && (
                <div className="space-y-1">
                  {visible.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setSidebarOpen(false)}
                        title={compactRail ? `${item.label} [${item.tag}]` : undefined}
                        className={({ isActive }) =>
                          `group relative flex items-center ${
                            compactRail ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
                          } rounded-2xl text-xs font-medium border transition-all duration-200 ${
                            isActive
                              ? isCrystal
                                ? 'bg-indigo-600 text-white border-indigo-500 shadow-[0_8px_20px_rgba(79,70,229,0.28)]'
                                : 'bg-gradient-to-r from-indigo-600/85 via-violet-600/80 to-purple-600/75 text-white border-purple-300/35 shadow-[0_6px_20px_rgba(124,58,237,0.35)]'
                              : isCrystal
                                ? 'border-transparent hover:bg-white/65 hover:border-white text-slate-700 hover:translate-x-0.5'
                                : 'border-transparent hover:bg-white/10 hover:border-white/10 text-slate-300 hover:text-white hover:translate-x-0.5'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {/* Glowing Side Tab Indicator */}
                            {isActive && !compactRail && (
                              <span className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full bg-purple-300 shadow-[0_0_12px_rgba(216,180,254,0.9)]" />
                            )}

                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                  isActive
                                    ? 'bg-white/20 text-white'
                                    : isCrystal
                                      ? 'bg-indigo-500/10 text-indigo-600 group-hover:bg-indigo-500/20'
                                      : 'bg-white/8 text-slate-300 group-hover:bg-white/15 group-hover:text-white'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </span>
                              {!compactRail && <span className="truncate text-[13px]">{item.label}</span>}
                            </div>

                            {!compactRail && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider border ${
                                  isActive
                                    ? 'bg-white/20 text-white border-white/25'
                                    : isCrystal
                                      ? 'bg-slate-900/5 text-slate-600 border-slate-900/10'
                                      : 'bg-white/5 text-slate-400 border-white/10'
                                }`}
                              >
                                {item.tag}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Glass User Profile Pill */}
        <div
          className={`p-3 border-t ${isCrystal ? 'border-slate-900/10' : 'border-white/10'}`}
        >
          <div
            className={`flex items-center ${
              compactRail ? 'justify-center' : 'justify-between'
            } p-2.5 rounded-2xl border ${
              isCrystal ? 'bg-white/55 border-white/80' : 'bg-white/5 border-white/10'
            }`}
          >
            {!compactRail && (
              <div className="min-w-0 pr-2">
                <div className="text-xs font-semibold truncate">{user?.name}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="px-1.5 py-0.5 rounded-md bg-indigo-500/25 border border-indigo-400/30 text-[10px] font-bold text-indigo-300">
                    {user?.role}
                  </span>
                  <span className="text-[11px] opacity-65 truncate">{user?.department?.code || 'CORP'}</span>
                </div>
              </div>
            )}
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              title="Sign out"
              className={`p-2 rounded-xl transition-colors ${
                isCrystal
                  ? 'text-slate-600 hover:text-rose-600 hover:bg-rose-500/10'
                  : 'text-slate-300 hover:text-rose-300 hover:bg-rose-500/15'
              }`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Glass Workspace */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10 lg:py-3 lg:pr-3">
        {/* Floating Frosted Glass Top Bar with Sample Switcher */}
        <header className="glass-panel mx-3 mt-3 lg:mx-3 lg:mt-0 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-3 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-white/15"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-500/20 border border-indigo-400/30">
                <Sparkles className="w-3 h-3" />
                {currentTab?.tag || 'LIVE'}
              </span>
              <span className="text-sm font-semibold">{currentTab?.label || 'Dashboard'}</span>
              <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/10 border border-white/15">
                {user?.role} · {ROLE_BADGE[user?.role] || 'Workspace'}
              </span>
              <span
                className={`hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] border ${
                  socketCtx?.connected
                    ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-400'
                    : 'bg-amber-500/15 border-amber-400/30 text-amber-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${socketCtx?.connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                {socketCtx?.connected ? 'Real-Time Sync' : 'Reconnecting'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 relative">
            {/* Live Glassmorphism Sample Switcher */}
            <div
              className={`hidden sm:flex items-center gap-1 p-1 rounded-xl border ${
                isCrystal ? 'bg-white/60 border-white/80' : 'bg-black/25 border-white/10'
              }`}
              title="Choose Glassmorphism UI Sample"
            >
              <Palette className="w-3.5 h-3.5 mx-1.5 opacity-70" />
              {samples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setGlassTheme(s.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                    glassTheme === s.id
                      ? isCrystal
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white/18 text-white border border-white/20 shadow-sm'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${s.swatch}`} />
                  <span>{s.name}</span>
                </button>
              ))}
            </div>

            {/* Mobile compact sample selector */}
            <select
              value={glassTheme}
              onChange={(e) => setGlassTheme(e.target.value)}
              className="sm:hidden px-2 py-1 text-xs rounded-lg bg-white/10 border border-white/15"
              aria-label="Select glass theme"
            >
              {samples.map((s) => (
                <option key={s.id} value={s.id} className="text-slate-900">
                  {s.name}
                </option>
              ))}
            </select>

            {/* Notifications Bell */}
            <button
              onClick={() => {
                setNotifOpen((v) => !v);
                fetchNotifications();
              }}
              className={`relative p-2 rounded-xl border transition-colors ${
                isCrystal
                  ? 'bg-white/60 border-white/80 hover:bg-white'
                  : 'bg-white/10 border-white/10 hover:bg-white/15'
              }`}
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                className={`absolute right-0 top-12 w-80 rounded-2xl border shadow-2xl z-50 overflow-hidden backdrop-blur-2xl ${
                  isCrystal
                    ? 'bg-white/90 border-white text-slate-900'
                    : 'bg-[#14112a]/95 border-white/15 text-slate-100'
                }`}
              >
                <div
                  className={`px-4 py-2.5 border-b flex items-center justify-between ${
                    isCrystal ? 'border-slate-200 bg-slate-50/70' : 'border-white/10 bg-white/5'
                  }`}
                >
                  <span className="text-xs font-semibold uppercase tracking-wider">Notifications</span>
                  <button
                    onClick={() => setNotifOpen(false)}
                    className="text-xs opacity-70 hover:opacity-100"
                  >
                    Close
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-white/10">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-xs opacity-60 text-center">No notifications</div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n._id}
                        onClick={() => markRead(n)}
                        className={`w-full text-left px-4 py-3 transition-colors ${
                          isCrystal ? 'hover:bg-indigo-50/60' : 'hover:bg-white/10'
                        } ${n.isRead ? 'opacity-60' : 'bg-indigo-500/10'}`}
                      >
                        <div className="text-xs font-semibold">{n.title}</div>
                        <div className="text-xs opacity-75 mt-0.5">{n.message}</div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="glass-main flex-1 p-3 lg:p-5 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>

        {socketCtx?.liveToast && (
          <div className="fixed bottom-4 right-4 z-50 glass-panel rounded-2xl px-4 py-2.5 border border-indigo-400/30 shadow-2xl flex items-center gap-2.5 text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="font-mono font-semibold text-indigo-300">{socketCtx.liveToast.event}</span>
            <span className="opacity-80">synchronized across workspace</span>
          </div>
        )}
      </div>
    </div>
  );
}
