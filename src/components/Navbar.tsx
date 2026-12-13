import React from 'react';
import { Bell, Bus, Compass, Database, MapPin, Menu, Radio, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import type { BackendConnectionStatus } from '../services/transitApi';

interface NavbarProps {
  unreadCount: number;
  onToggleNotifications: () => void;
  onNavigate: (sectionId: string) => void;
  activeSection: string;
  connectionStatus?: BackendConnectionStatus;
}

const NAV_ITEMS = [
  { id: 'planner', label: 'Journey Planner', icon: Compass },
  { id: 'results', label: 'Live Buses', icon: Bus },
  { id: 'map-section', label: 'Live Map', icon: MapPin },
  { id: 'progress-section', label: 'Timeline & Alerts', icon: Radio },
  { id: 'catalog-review', label: 'Route Data', icon: Database },
];

export const Navbar: React.FC<NavbarProps> = ({
  unreadCount,
  onToggleNotifications,
  onNavigate,
  activeSection,
  connectionStatus = 'offline',
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const handleNavClick = (id: string) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-cyan-500/15 bg-[#050B16]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleNavClick('hero')}
          className="group flex items-center gap-3 text-left focus:outline-none"
        >
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-cyan-500 to-sky-400 p-[1px] shadow-lg shadow-cyan-500/25 transition-transform duration-300 group-hover:scale-105">
            <div className="flex h-full w-full items-center justify-center rounded-[11px] bg-[#061024]">
              <Bus className="h-5 w-5 text-cyan-400" />
            </div>
            <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400" />
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-extrabold tracking-tight text-white">
                BUS <span className="text-cyan-400">BEACON</span>
              </span>
              <span className="hidden rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-cyan-300 sm:inline-block">
                Kolkata Sim
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Smart Urban Transit Intelligence
            </p>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-cyan-500/15 text-cyan-300 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.28)]'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 text-cyan-400/80" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5">
          <div
            className={`hidden items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium lg:flex ${
              connectionStatus === 'connected'
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                : connectionStatus === 'reconnecting' ||
                  connectionStatus === 'connecting'
                ? 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                : 'border-slate-700 bg-slate-900/70 text-slate-300'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                connectionStatus === 'connected'
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : connectionStatus === 'reconnecting' ||
                    connectionStatus === 'connecting'
                  ? 'animate-pulse bg-amber-400'
                  : 'bg-slate-400'
              }`}
            />
            {connectionStatus === 'connected'
              ? 'WS Live • Simulated GPS'
              : connectionStatus === 'reconnecting'
              ? 'Reconnecting WS...'
              : connectionStatus === 'connecting'
              ? 'Connecting Backend...'
              : 'Local Fallback (Simulated)'}
          </div>

          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label="Toggle notifications"
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/70 text-slate-200 transition-all hover:border-cyan-400/50 hover:bg-slate-800 hover:text-cyan-300"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 px-1 text-[11px] font-bold text-slate-950 shadow-md shadow-cyan-500/40">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/70 text-slate-200 transition-colors hover:border-cyan-400/40 md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-t border-cyan-500/15 bg-[#060E1E]/95 backdrop-blur-xl md:hidden"
          >
            <div className="space-y-1 px-4 py-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-cyan-400" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
