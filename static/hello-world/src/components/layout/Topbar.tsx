import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Database,
  Info,
  Menu,
  Moon,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  XCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import {
  canOpenRoute,
  ROUTE_GROUP,
  ROUTE_TITLES,
  ROLE_LABELS,
} from '../../config/navigation';
import type { Navigate } from '../../hooks/useHashRoute';
import type { Notification, NotificationType, RouteKey } from '../../types';
import { cn } from '../../utils/cn';
import { relativeTime } from '../../utils/format';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Breadcrumbs } from '../ui/Breadcrumbs';
import { IconButton } from '../ui/Button';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { t } from '../../i18n';
import { localizeNotification } from '../../i18n/notifications';

type TopbarProps = {
  route: RouteKey;
  navigate: Navigate;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
};

const NOTIFICATION_META: Record<
  NotificationType,
  { icon: LucideIcon; className: string; dot: string }
> = {
  info: { icon: Info, className: 'border-info/20 bg-info-soft text-info', dot: 'bg-info' },
  success: {
    icon: CheckCircle2,
    className: 'border-success/20 bg-success-soft text-success',
    dot: 'bg-success',
  },
  warning: {
    icon: AlertTriangle,
    className: 'border-warning/20 bg-warning-soft text-warning',
    dot: 'bg-warning',
  },
  error: { icon: XCircle, className: 'border-danger/20 bg-danger-soft text-danger', dot: 'bg-danger' },
};

function routeFromHref(href?: string): RouteKey | null {
  if (!href) return null;
  const cleaned = href.replace(/^#\/?/, '').split('?')[0];
  const known: RouteKey[] = [
    'overview',
    'workflows',
    'hr',
    'marketing',
    'sales',
    'finance',
    'operations',
    'ai',
    'settings',
  ];
  return (known as string[]).includes(cleaned) ? (cleaned as RouteKey) : null;
}

/**
 * Application top bar.
 *
 * Contains the breadcrumb trail, global search, theme control, notification
 * centre and the signed-in profile. Every control is a real action; nothing is
 * decorative.
 */
export function Topbar({ route, navigate, onOpenMenu, onOpenSearch }: TopbarProps) {
  const { state, dispatch, resolvedTheme, setThemeMode, viewer, role, accountId } = useBusinessHub();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const unread = state.notifications.filter((notification) => !notification.read).length;
  const displayName = viewer.displayName ?? state.settings.profile.name;
  const roleLabel = t(ROLE_LABELS[role]);

  // Close both popovers on route changes so they never float over a new page.
  useEffect(() => {
    setNotificationsOpen(false);
    setProfileOpen(false);
  }, [route]);

  useEffect(() => {
    if (!notificationsOpen && !profileOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notificationsOpen && !notificationRef.current?.contains(target)) setNotificationsOpen(false);
      if (profileOpen && !profileRef.current?.contains(target)) setProfileOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotificationsOpen(false);
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [notificationsOpen, profileOpen]);

  const openNotification = (notification: Notification) => {
    dispatch({ type: 'MARK_NOTIFICATION_READ', notificationId: notification.id });
    const target = routeFromHref(notification.route);
    if (target && canOpenRoute(role, target)) navigate(target);
    setNotificationsOpen(false);
  };

  const requestTheme = () => {
    setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark');
    setProfileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-xl supports-[backdrop-filter]:bg-surface/80">
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-5 lg:px-6">
        <IconButton
          label={t("Open navigation")}
          icon={Menu}
          onClick={onOpenMenu}
          className="lg:hidden"
        />

        <Breadcrumbs
          items={[{ label: ROUTE_GROUP[route] }, { label: ROUTE_TITLES[route] }]}
          navigate={navigate}
          className="hidden min-w-0 md:block"
        />
        <span className="truncate text-[13px] font-semibold text-ink md:hidden">
          {t(ROUTE_TITLES[route])}
        </span>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onOpenSearch}
            className="hidden h-9 w-48 items-center gap-2 rounded-lg border border-line bg-raised/60 px-3 text-xs text-muted transition-colors hover:border-brand/30 hover:bg-surface hover:text-ink xl:flex"
            aria-label={t("Search BusinessHub")}
          >
            <Search size={14} aria-hidden="true" />
            <span className="flex-1 text-left">{t("Search or jump to…")}</span>
            <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted">
              {t("⌘K")}
            </kbd>
          </button>

          <IconButton label={t("Search")} icon={Search} onClick={onOpenSearch} className="xl:hidden" />

          <span
            className="hidden items-center gap-1.5 rounded-full border border-line bg-raised/60 px-2.5 py-1 text-[10px] font-medium text-muted 2xl:inline-flex"
            title={state.meta.dataSource === 'demo'
              ? t('Fictional demo data stored in Forge SQL.')
              : t('Live workspace shared within this Jira installation.')}
          >
            <Database size={11} aria-hidden="true" />
            {state.meta.dataSource === 'demo' ? t("Fictional demo data") : t("Shared workspace")}
          </span>

          <LanguageSwitcher variant="compact" />

          <IconButton
            label={t(resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')}
            icon={resolvedTheme === 'dark' ? Sun : Moon}
            onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
          />

          <div className="relative" ref={notificationRef}>
            <IconButton
              label={unread > 0
                ? t('Notifications ({count} unread)', { count: unread })
                : t('Notifications')}
              icon={Bell}
              aria-haspopup="dialog"
              aria-expanded={notificationsOpen}
              onClick={() => {
                setNotificationsOpen((open) => !open);
                setProfileOpen(false);
              }}
            />
            {unread > 0 ? (
              <span className="pointer-events-none absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold text-white ring-2 ring-surface">
                {unread > 9 ? '9+' : unread}
              </span>
            ) : null}

            {notificationsOpen ? (
              <div
                role="dialog"
                aria-label={t("Notifications")}
                className="fixed inset-x-3 top-16 z-40 overflow-hidden rounded-xl border border-line bg-surface shadow-pop animate-fade-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[380px]"
              >
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                  <div>
                    <p className="text-[13px] font-semibold text-ink">{t("Notifications")}</p>
                    <p className="text-2xs text-muted">
                      {unread > 0
                        ? t('{count} unread', { count: unread })
                        : t('Everything is read')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'MARK_ALL_NOTIFICATIONS_READ' })}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-2xs font-medium text-brand transition-colors hover:bg-brand-soft disabled:opacity-50"
                    disabled={unread === 0}
                  >
                    <CheckCheck size={12} aria-hidden="true" />
                    {t("Mark all read")}
                  </button>
                </div>

                <div className="max-h-[min(420px,60vh)] overflow-y-auto">
                  {state.notifications.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-raised text-muted">
                        <BellOff size={16} aria-hidden="true" />
                      </span>
                      <p className="text-xs font-medium text-ink">{t("You are all caught up")}</p>
                      <p className="text-2xs text-muted">{t("New approvals, assignments and deliveries appear here.")}</p>
                    </div>
                  ) : (
                    state.notifications.map((notification) => {
                      const meta = NOTIFICATION_META[notification.type];
                      const Icon = meta.icon;
                      const copy = localizeNotification(notification);
                      return (
                        <button
                          key={notification.id}
                          type="button"
                          onClick={() => openNotification(notification)}
                          className={cn(
                            'flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left transition-colors last:border-0 hover:bg-raised',
                            !notification.read && 'bg-brand-soft/25',
                          )}
                        >
                          <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border', meta.className)}>
                            <Icon size={13} aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2">
                              <span className={cn('text-xs leading-5 text-ink', notification.read ? 'font-medium' : 'font-semibold')}>
                                {copy.title}
                              </span>
                              <span className="shrink-0 text-[10px] text-muted">
                                {relativeTime(notification.timestamp)}
                              </span>
                            </span>
                            <span className="mt-0.5 line-clamp-2 block text-2xs leading-4 text-muted">
                              {copy.message}
                            </span>
                          </span>
                          {!notification.read ? (
                            <span className={cn('mt-2 h-1.5 w-1.5 shrink-0 rounded-full', meta.dot)} aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="border-t border-line bg-raised/50 px-4 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      navigate(canOpenRoute(role, 'operations') ? 'operations' : 'overview');
                    }}
                    className="text-2xs font-medium text-brand hover:underline"
                  >
                    {t("Open the activity feed")}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <span className="mx-0.5 hidden h-6 w-px bg-line sm:block" aria-hidden="true" />

          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen((open) => !open);
                setNotificationsOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg p-1 pr-1.5 transition-colors hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:pr-2"
              aria-label={t("Open profile menu")}
              aria-haspopup="menu"
              aria-expanded={profileOpen}
            >
              <Avatar name={displayName} size="sm" />
              <span className="hidden min-w-0 text-left lg:block">
                <span className="block max-w-[130px] truncate text-xs font-medium text-ink">
                  {displayName}
                </span>
                <span className="block max-w-[130px] truncate text-[10px] text-muted">{roleLabel}</span>
              </span>
              <ChevronDown size={13} className="hidden text-muted lg:block" aria-hidden="true" />
            </button>

            {profileOpen ? (
              <div
                role="menu"
                aria-label={t("Profile menu")}
                className="absolute right-0 top-11 z-40 w-64 overflow-hidden rounded-xl border border-line bg-surface shadow-pop animate-fade-in"
              >
                <div className="border-b border-line px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={displayName} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">{displayName}</p>
                      <p className="truncate text-2xs text-muted">{accountId || t('Jira account')}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone="brand" dot>{roleLabel}</Badge>
                    <span className="text-[10px] text-muted">{t("Server-verified access")}</span>
                  </div>
                </div>

                <div className="p-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('settings');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-raised"
                  >
                    <Settings size={14} className="text-muted" aria-hidden="true" />
                    {t("Profile & workspace settings")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('settings');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-raised"
                  >
                    <Palette size={14} className="text-muted" aria-hidden="true" />
                    {t("Appearance & notifications")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={requestTheme}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-raised"
                  >
                    {resolvedTheme === 'dark' ? (
                      <Sun size={14} className="text-muted" aria-hidden="true" />
                    ) : (
                      <Moon size={14} className="text-muted" aria-hidden="true" />
                    )}
                    {t(resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')}
                    <Check size={12} className="ml-auto text-muted" aria-hidden="true" />
                  </button>
                </div>

                <p className="flex items-start gap-1.5 border-t border-line bg-raised/50 px-4 py-2.5 text-[10px] leading-4 text-muted">
                  <ShieldCheck size={11} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {t("Access and role changes are managed by a BusinessHub administrator.")}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
