import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell, BellRing, Check, CheckCheck, Info, Navigation, Trash2, X,
  BusFront, Route, Activity,
} from 'lucide-react';
import type { TransitNotification } from '../types/transit';

interface NotificationPanelProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: TransitNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

const TYPE_STYLES: Record<TransitNotification['type'], { icon: React.ElementType; label: string }> = {
  alert: { icon: BellRing, label: 'Journey alert' },
  arrival: { icon: Navigation, label: 'Bus arrival' },
  route: { icon: Route, label: 'Route update' },
  system: { icon: Info, label: 'System update' },
};

function notificationIcon(title: string, type: TransitNotification['type']) {
  const text = title.toLowerCase();
  if (text.includes('bus') || text.includes('arrival')) return BusFront;
  if (text.includes('gps') || text.includes('telemetry')) return Activity;
  return TYPE_STYLES[type].icon;
}

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  isOpen, onClose, notifications, onMarkRead, onMarkAllRead, onClearAll,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const unreadCount = notifications.filter((item) => !item.read).length;

  return (
    <AnimatePresence>
      {isOpen && <>
        <motion.button
          type="button" aria-label="Close notifications" onClick={onClose}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="notification-backdrop"
        />
        <motion.aside
          initial={{ opacity: 0, x: 380 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 380 }}
          transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          role="dialog" aria-modal="true" aria-label="Transit Notifications"
          className="notification-panel"
        >
          <header className="notification-header">
            <div className="notification-heading-icon"><Bell size={19}/></div>
            <div className="notification-heading-copy">
              <h2>Transit Notifications</h2>
              <p>Live alerts and advisories</p>
            </div>
            <button type="button" className="notification-close" onClick={onClose} aria-label="Close notification panel"><X size={18}/></button>
          </header>
          <div className="notification-actions">
            <span>{unreadCount ? `${unreadCount} unread` : 'All caught up'}</span>
            <div>
              <button type="button" onClick={onMarkAllRead} disabled={!unreadCount}><CheckCheck size={14}/>Mark all as read</button>
              <button type="button" onClick={onClearAll} disabled={!notifications.length}><Trash2 size={14}/>Clear all</button>
            </div>
          </div>
          <div className="notification-list" aria-live="polite">
            {!notifications.length ? (
              <div className="notification-empty"><span><Bell size={25}/></span><strong>You're all caught up</strong><p>Transit alerts and account updates will appear here.</p></div>
            ) : notifications.map((item) => {
              const Icon = notificationIcon(item.title, item.type);
              return <motion.article layout key={item.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`notification-card ${item.read ? 'is-read' : 'is-unread'}`}>
                <div className="notification-type-icon"><Icon size={17}/></div>
                <div className="notification-card-copy">
                  <div className="notification-card-title"><strong>{item.title}</strong>{!item.read && <span className="notification-unread-dot" aria-label="Unread"/>}</div>
                  <p>{item.message}</p>
                  <div className="notification-card-meta"><span>{item.timestamp}</span><span>{TYPE_STYLES[item.type].label}</span></div>
                  {!item.read && <button type="button" className="notification-mark-read" onClick={() => onMarkRead(item.id)}><Check size={13}/>Mark as read</button>}
                </div>
              </motion.article>;
            })}
          </div>
          <footer className="notification-footnote">Operational alerts are shown only when received. Simulated GPS updates are labelled as simulated.</footer>
        </motion.aside>
      </>}
    </AnimatePresence>
  );
};
