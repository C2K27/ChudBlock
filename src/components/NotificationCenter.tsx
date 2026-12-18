import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CheckCheck, RefreshCw, Settings, Trash2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { NotificationItem, NotificationKind } from '../types/chudblock';
import { SegmentedControl, TACTICAL_EASE } from './MotionControls';

interface NotificationCenterProps {
  notifications: NotificationItem[];
  notificationsEnabled: boolean;
  liveUpdatesEnabled: boolean;
  checkingUpdates: boolean;
  lastCheckedAt: string | null;
  onCheckNow: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onSelectNotification: (item: NotificationItem) => void;
  onOpenSettings: () => void;
}

const KIND_META: Record<NotificationKind, { label: string; colorClass: string }> = {
  update: { label: 'Update', colorClass: 'text-emerald-400' },
  subscription: { label: 'Subscription', colorClass: 'text-sky-400' },
  rule: { label: 'Rule', colorClass: 'text-zinc-300' },
  warning: { label: 'Notice', colorClass: 'text-amber-400' },
};

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Not yet checked';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - parsed) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  notificationsEnabled,
  liveUpdatesEnabled,
  checkingUpdates,
  lastCheckedAt,
  onCheckNow,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
  onSelectNotification,
  onOpenSettings,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications]
  );

  const visibleItems = useMemo(
    () => (filter === 'unread' ? notifications.filter((item) => !item.read) : notifications),
    [notifications, filter]
  );

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleRowClick = (item: NotificationItem) => {
    if (!item.read) {
      onMarkRead(item.id);
    }
    if (item.targetView) {
      onSelectNotification(item);
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <motion.button
        type="button"
        whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        className={`relative inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors ${
          open
            ? 'bg-[#18181B] border-white/[0.2] text-white'
            : 'bg-transparent border-white/[0.08] text-zinc-400 hover:text-zinc-100 hover:border-white/[0.16]'
        }`}
      >
        <Bell className="w-3.5 h-3.5 shrink-0" />
        {unreadCount > 0 && (
          <span className="font-mono tabular-nums text-[11px] font-semibold text-amber-400 leading-none">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Notifications and live updates"
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: -6, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -4, scale: 0.98 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.01 : 0.15,
              ease: TACTICAL_EASE,
            }}
            style={{ transformOrigin: 'top right' }}
            className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[60px] sm:top-full sm:mt-2 sm:w-[376px] z-50 rounded-xl border border-white/[0.1] bg-[#141417] shadow-2xl shadow-black/60 overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Notifications</div>
                <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                  {notificationsEnabled
                    ? liveUpdatesEnabled
                      ? 'Live updates active'
                      : 'Manual updates only'
                    : 'Notifications muted'}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onCheckNow}
                  disabled={checkingUpdates}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-white/[0.1] bg-[#18181B] text-[11px] font-medium text-zinc-200 hover:text-white hover:border-white/25 transition-colors disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${checkingUpdates ? 'animate-spin' : ''}`}
                  />
                  <span>{checkingUpdates ? 'Checking' : 'Check now'}</span>
                </button>
              </div>
            </div>

            {/* Filter & Mark All Read Bar */}
            <div className="px-4 py-2 border-b border-white/[0.06] bg-[#101012] flex items-center justify-between gap-2">
              <SegmentedControl
                layoutId="notif-drawer-filter"
                ariaLabel="Filter notifications"
                options={[
                  { id: 'all', label: 'All', count: notifications.length },
                  { id: 'unread', label: 'Unread', count: unreadCount },
                ]}
                value={filter}
                onChange={setFilter}
              />

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark read</span>
                </button>
              )}
            </div>

            {/* Notification List */}
            <div className="max-h-[340px] overflow-y-auto divide-y divide-white/[0.06]">
              {visibleItems.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2.5">
                  <p className="text-xs text-zinc-400">
                    {filter === 'unread'
                      ? 'No unread notifications.'
                      : 'No notifications yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={onCheckNow}
                    disabled={checkingUpdates}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white transition-colors disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${checkingUpdates ? 'animate-spin' : ''}`}
                    />
                    <span>Check for updates</span>
                  </button>
                </div>
              ) : (
                visibleItems.map((item) => {
                  const meta = KIND_META[item.kind];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleRowClick(item)}
                      className={`w-full text-left px-4 py-3 hover:bg-white/[0.03] transition-colors flex items-start gap-2.5 ${
                        item.read ? 'opacity-65' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                          item.read ? 'bg-transparent' : 'bg-amber-400'
                        }`}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-medium ${meta.colorClass}`}>
                            {meta.label}
                          </span>
                          <span className="font-mono tabular-nums text-zinc-500 shrink-0">
                            {formatRelativeTime(item.timestamp)}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-zinc-100 leading-snug">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-zinc-400 leading-relaxed break-words">
                          {item.detail}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 border-t border-white/[0.08] bg-[#101012] flex items-center justify-between gap-2 text-[11px]">
              <span className="text-zinc-500 font-mono tabular-nums truncate">
                Last check · {formatRelativeTime(lastCheckedAt)}
              </span>

              <div className="flex items-center gap-3 shrink-0">
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="inline-flex items-center gap-1 text-zinc-500 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onOpenSettings();
                    setOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-zinc-300 hover:text-white font-medium transition-colors"
                >
                  <Settings className="w-3 h-3" />
                  <span>Settings</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
