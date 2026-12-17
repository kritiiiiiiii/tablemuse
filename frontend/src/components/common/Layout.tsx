import { useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import {
  CalendarHeart,
  LayoutDashboard,
  Users,
  Upload,
  Grid2X2,
  SlidersHorizontal,
  Sparkles,
  ArrowLeftRight,
  History,
  FileDown,
  Home,
  Menu,
  X,
  Play,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { BRAND, COLORS } from "../../theme/tokens";
import { useWorkspace } from "../../hooks/useEventWorkspace";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: Home, end: true },
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/events", label: "Events", icon: CalendarHeart },
  { to: "/guests", label: "Guests", icon: Users, end: true },
  { to: "/guests/import", label: "CSV Import", icon: Upload },
  { to: "/tables", label: "Tables & Zones", icon: Grid2X2 },
  { to: "/constraints", label: "Constraints", icon: SlidersHorizontal },
  { to: "/seating", label: "Seating Chart", icon: Sparkles, end: true },
  { to: "/seating/edit", label: "Reassign Seats", icon: ArrowLeftRight },
  { to: "/arrangements", label: "Arrangements", icon: History },
  { to: "/export", label: "Validate & Export", icon: FileDown },
];

export function Layout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    events,
    activeEvent,
    selectEvent,
    runGenerate,
    busyAction,
    loadingWorkspace,
    errorBanner,
    clearError,
    toasts,
    dismissToast,
  } = useWorkspace();

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-6 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 shrink-0" style={{ color: COLORS.champagne }} />
          <span className="text-xl font-semibold tracking-tight text-white">
            {BRAND.name}
          </span>
        </div>
        <p className="text-xs mt-1 leading-relaxed" style={{ color: COLORS.iceBlue }}>
          {BRAND.tagline}
        </p>
      </div>

      <div className="px-4 py-3 border-b border-white/10">
        <label
          htmlFor="active-event-select"
          className="block text-[11px] uppercase tracking-wider font-medium mb-1.5"
          style={{ color: COLORS.iceBlue }}
        >
          Active Event
        </label>
        <select
          id="active-event-select"
          value={activeEvent?.event_id ?? ""}
          onChange={(e) => selectEvent(e.target.value || null)}
          className="w-full rounded-lg px-2.5 py-2 text-xs font-medium bg-white/10 text-white border border-white/20 focus:outline-none focus:ring-2"
        >
          {events.length === 0 && <option value="">No events yet</option>}
          {events.map((ev) => (
            <option key={ev.event_id} value={ev.event_id} className="text-slate-900">
              {ev.event_name}
            </option>
          ))}
        </select>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? "text-white shadow-sm"
                  : "text-slate-300 hover:text-white hover:bg-white/10"
              }`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: COLORS.glacierBlue } : undefined
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="px-5 py-3 border-t border-white/10 text-[11px] text-slate-300/80">
        {BRAND.team} · Local Demo Workspace
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: COLORS.frostWhite, color: COLORS.midnightNavy }}
    >
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen"
        style={{ backgroundColor: COLORS.midnightNavy }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="w-64 h-full shadow-xl"
            style={{ backgroundColor: COLORS.midnightNavy }}
          >
            <div className="flex justify-end p-2">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="sticky top-0 z-30 border-b px-4 sm:px-6 py-3 flex items-center justify-between gap-4 backdrop-blur-sm"
          style={{
            backgroundColor: "rgba(248, 250, 252, 0.92)",
            borderColor: COLORS.silver,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border bg-white"
              style={{ borderColor: COLORS.silver }}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">
                {activeEvent ? activeEvent.event_name : "No Event Selected"}
              </div>
              <div className="text-xs text-slate-500 truncate">
                {activeEvent
                  ? `${activeEvent.venue_name} · ${activeEvent.event_date}`
                  : "Create or load an event to begin planning"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {(loadingWorkspace || busyAction) && (
              <span className="text-xs font-medium text-slate-600 animate-pulse">
                {busyAction || "Syncing..."}
              </span>
            )}
            {activeEvent && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void runGenerate()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white shadow-sm transition-opacity disabled:opacity-60"
                style={{ backgroundColor: COLORS.glacierBlue }}
              >
                <Play className="w-3.5 h-3.5" />
                Generate Seating
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {errorBanner && (
            <div
              role="alert"
              className="mb-5 rounded-xl border px-4 py-3 flex items-start justify-between gap-3 bg-rose-50 border-rose-200 text-rose-900"
            >
              <div className="flex items-start gap-2.5 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={clearError}
                aria-label="Dismiss error"
                className="text-rose-700 hover:text-rose-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Floating Toasts */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-md flex items-start justify-between gap-3 text-sm ${
              toast.kind === "error"
                ? "bg-rose-50 border-rose-200 text-rose-900"
                : toast.kind === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className="flex items-start gap-2">
              {toast.kind === "error" ? (
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Close notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
