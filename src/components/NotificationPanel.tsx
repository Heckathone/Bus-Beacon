import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  BellRing,
  CheckCheck,
  Info,
  Navigation,
  Trash2,
  X,
} from 'lucide-react';
import type { TransitNotification } from '../types/transit';

interface NotificationPanelProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: TransitNotification[];
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

const TYPE_STYLES: Record<
  TransitNotification['type'],
  { icon: React.ElementType; color: string; bg: string }
> = {
  alert: {
    icon: BellRing,
    color: 'text-cyan-300',
    bg: 'bg-cyan-500/20',
  },
  arrival: {
    icon: Navigation,
    color: 'text-emerald-300',
    bg: 'bg-emerald-500/20',
  },
  route: {
    icon: Info,
    color: 'text-amber-300',
    bg: 'bg-amber-500/20',
  },
  system: {
    icon: Bell,
    color: 'text-sky-300',
    bg: 'bg-sky-500/20',
  },
};

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  isOpen,
  onClose,
  notifications,
  onMarkAllRead,
  onClearAll,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm"
          />

          {/* Slide-over Panel */}
          <motion.aside
            initial={{ opacity: 0, x: 360 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 360 }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            role="dialog"
            aria-modal="true"
            aria-label="Transit Notifications"
            className="fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col border-l border-cyan-500/20 bg-[#071124]/95 shadow-2xl backdrop-blur-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800/90 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                  <Bell className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Transit Notifications
                  </h2>
                  <p className="text-xs text-slate-400">
                    Live simulated alerts & advisories
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close notification panel"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/70 text-slate-400 transition-colors hover:border-cyan-400/50 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Actions bar */}
            <div className="flex items-center justify-between border-b border-slate-800/60 bg-slate-900/40 px-5 py-2.5 text-xs">
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 font-medium text-cyan-300 transition-colors hover:text-cyan-200"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center gap-1.5 font-medium text-slate-400 transition-colors hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear all
              </button>
            </div>

            {/* Notification List */}
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {notifications.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center text-center">
                  <Bell className="mb-3 h-8 w-8 text-slate-600" />
                  <p className="font-display text-sm font-semibold text-slate-300">
                    All caught up
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Smart destination alerts and bus updates will appear here.
                  </p>
                </div>
              ) : (
                notifications.map((item) => {
                  const style = TYPE_STYLES[item.type];
                  const Icon = style.icon;
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-xl border p-4 transition-colors ${
                        item.read
                          ? 'border-slate-800/80 bg-slate-900/40'
                          : 'border-cyan-400/35 bg-cyan-500/[0.08]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.bg} ${style.color}`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-white">
                              {item.title}
                            </h3>
                            {!item.read && (
                              <span className="h-2 w-2 rounded-full bg-cyan-400" />
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">
                            {item.message}
                          </p>
                          <p className="mt-2 font-mono text-[10px] text-slate-500">
                            {item.timestamp}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
