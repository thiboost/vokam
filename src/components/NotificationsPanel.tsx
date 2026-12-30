import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  Calendar,
  CheckCheck,
  ClipboardCheck,
  Megaphone,
  MessageSquare,
  UserPlus,
  X,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { markNotificationRead } from '../lib/extendedService';
import { formatShortTime } from '../lib/validation';
import { useLanguage } from '../contexts/LanguageContext';
import type { NavTab, NotificationItem, NotificationKind } from '../types';

interface NotificationsPanelProps {
  userId: string;
  onNavigateTab: (tab: NavTab, courseId?: string) => void;
}

function toMillis(ts?: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function getKindMeta(
  kind: NotificationKind,
  title = '',
  lang: 'fr' | 'en' = 'fr'
): {
  label: string;
  target: NavTab;
  Icon: React.FC<{ className?: string }>;
} {
  const en = lang === 'en';
  switch (kind) {
    case 'assignment':
      return { label: en ? 'Homework' : 'Devoir', target: 'assignments', Icon: ClipboardCheck };
    case 'submission':
      return { label: en ? 'Submission' : 'Rendu', target: 'assignments', Icon: ClipboardCheck };
    case 'graded':
      return { label: en ? 'Graded' : 'Correction', target: 'assignments', Icon: CheckCheck };
    case 'session':
      return { label: en ? 'Session' : 'Séance', target: 'calendar', Icon: Calendar };
    case 'announcement':
      return { label: en ? 'Announcement' : 'Annonce', target: 'messages', Icon: Megaphone };
    case 'invite':
      return {
        label: en ? 'Invite' : 'Invitation',
        target: title.toLowerCase().includes('visio') ? 'video' : 'messages',
        Icon: UserPlus,
      };
    default:
      return { label: en ? 'Alert' : 'Notification', target: 'overview', Icon: MessageSquare };
  }
}

export function NotificationsPanel({
  userId,
  onNavigateTab,
}: NotificationsPanelProps) {
  const { lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [directItems, setDirectItems] = useState<NotificationItem[]>([]);
  const [globalItems, setGlobalItems] = useState<NotificationItem[]>([]);
  const [seenBroadcastIds, setSeenBroadcastIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(`vokam_seen_ntf_${userId}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!userId) {
      setSeenBroadcastIds([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`vokam_seen_ntf_${userId}`);
      setSeenBroadcastIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setSeenBroadcastIds([]);
    }
  }, [userId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!userId) return;
    const path = 'notifications';

    const directQ = query(
      collection(db, path),
      where('recipientId', '==', userId),
      limit(25)
    );
    const globalQ = query(
      collection(db, path),
      where('recipientId', '==', 'all'),
      limit(25)
    );

    const unsubDirect = onSnapshot(
      directQ,
      (snap) => {
        setDirectItems(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationItem, 'id'>),
          }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );

    const unsubGlobal = onSnapshot(
      globalQ,
      (snap) => {
        setGlobalItems(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationItem, 'id'>),
          }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );

    return () => {
      unsubDirect();
      unsubGlobal();
    };
  }, [userId]);

  const items = useMemo(() => {
    const map = new Map<string, NotificationItem>();
    for (const item of [...directItems, ...globalItems]) {
      if (item.recipientId === 'all' && item.actorId === userId) continue;
      map.set(item.id, item);
    }
    return Array.from(map.values())
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      .slice(0, 30);
  }, [directItems, globalItems, userId]);

  const isUnread = (item: NotificationItem): boolean => {
    if (item.recipientId === 'all') {
      return !seenBroadcastIds.includes(item.id);
    }
    return !item.isRead;
  };

  const unreadCount = items.filter(isUnread).length;

  const markBroadcastSeen = (ids: string[]) => {
    if (ids.length === 0) return;
    setSeenBroadcastIds((prev) => {
      const next = Array.from(new Set([...prev, ...ids])).slice(-100);
      try {
        window.localStorage.setItem(`vokam_seen_ntf_${userId}`, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleOpenItem = (item: NotificationItem) => {
    const meta = getKindMeta(item.kind, item.title, lang);
    if (item.recipientId === 'all') {
      markBroadcastSeen([item.id]);
    } else if (!item.isRead) {
      void markNotificationRead(item);
    }
    setOpen(false);
    onNavigateTab(meta.target, item.courseId || undefined);
  };

  const handleMarkAllRead = () => {
    const broadcastIds = items.filter((i) => i.recipientId === 'all').map((i) => i.id);
    markBroadcastSeen(broadcastIds);
    items
      .filter((i) => i.recipientId !== 'all' && !i.isRead)
      .forEach((i) => {
        void markNotificationRead(i);
      });
  };

  return (
    <>
      <button
        type="button"
        aria-label={
          unreadCount > 0
            ? t(`Notifications (${unreadCount} non lues)`, `Notifications (${unreadCount} unread)`)
            : t('Notifications', 'Notifications')
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="relative inline-flex items-center justify-center gap-2 h-9 sm:h-10 min-w-[36px] sm:min-w-[40px] px-2 sm:px-3 rounded-lg border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#152D4A] text-[#0C2340] dark:text-[#F0F9FF] hover:border-[#0284C7] dark:hover:border-[#38BDF8] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
      >
        <Bell className="w-4 h-4 shrink-0" />
        <span className="hidden lg:inline text-xs font-semibold">
          {t('Notifications', 'Notifications')}
        </span>
        {unreadCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-md bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#071324] text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-stretch sm:justify-end animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={t('Notifications', 'Notifications')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full sm:w-[400px] sm:max-w-[92vw] max-h-[85dvh] sm:max-h-screen bg-white dark:bg-[#0E2038] rounded-t-3xl sm:rounded-none sm:border-l border-t sm:border-t-0 border-[#BAE6FD] dark:border-[#1E3A5F] flex flex-col overflow-hidden pb-safe animate-modal-pop">
            <div className="w-10 h-1 bg-[#BAE6FD] dark:bg-[#1E3A5F] rounded-full mx-auto mt-2.5 sm:hidden" />

            <div className="px-5 py-4 border-b border-[#BAE6FD] dark:border-[#1E3A5F] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold font-display text-[#0C2340] dark:text-[#F0F9FF]">
                  {t('Notifications', 'Notifications')}
                </h2>
                <p className="text-xs text-[#476282] dark:text-[#93B4D8] tabular-nums">
                  {unreadCount > 0
                    ? t(
                        `${unreadCount} non lue${unreadCount > 1 ? 's' : ''}`,
                        `${unreadCount} unread`
                      )
                    : t('Tout est à jour', 'All caught up')}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8] hover:underline px-2 py-1 cursor-pointer whitespace-nowrap"
                  >
                    {t('Tout lire', 'Mark all read')}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t('Fermer', 'Close')}
                  onClick={() => setOpen(false)}
                  className="w-9 h-9 flex items-center justify-center rounded-lg text-[#476282] dark:text-[#93B4D8] hover:bg-[#E0F2FE] dark:hover:bg-[#152D4A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#BAE6FD] dark:divide-[#1E3A5F]">
              {items.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Bell className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t('Aucune notification pour le moment', 'No notifications yet')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t(
                      'Vous serez prévenu dès qu’un devoir, une correction, une séance ou une annonce est publié.',
                      'You will be notified when homework, feedback, sessions or announcements are posted.'
                    )}
                  </p>
                </div>
              ) : (
                items.map((item) => {
                  const meta = getKindMeta(item.kind, item.title, lang);
                  const unread = isUnread(item);
                  const Icon = meta.Icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenItem(item)}
                      className={`w-full text-left px-5 py-4 hover:bg-[#F0F9FF] dark:hover:bg-[#152D4A] transition-colors flex items-start gap-3 cursor-pointer ${
                        unread ? 'bg-[#E0F2FE]/70 dark:bg-[#38BDF8]/10' : 'bg-transparent'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          unread
                            ? 'bg-[#0284C7] dark:bg-[#38BDF8]/20 text-[#38BDF8]'
                            : 'bg-[#E0F2FE] dark:bg-[#152D4A] text-[#476282] dark:text-[#93B4D8]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {meta.label}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {formatShortTime(item.createdAt)}
                          </span>
                        </div>
                        <p
                          className={`text-sm mt-0.5 ${
                            unread
                              ? 'font-semibold text-slate-900 dark:text-white'
                              : 'font-medium text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {item.title}
                        </p>
                        {item.body && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                            {item.body}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>,
          document.body
        )}
    </>
  );
}
