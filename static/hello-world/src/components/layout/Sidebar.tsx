import {
  ArrowRight,
  ChevronsLeft,
  ChevronsRight,
  Database,
  Settings,
  Workflow,
  X,
} from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import {
  canOpenRoute,
  NAV_GROUPS,
  NAV_ITEMS,
  ROLE_LABELS,
} from '../../config/navigation';
import type { Navigate } from '../../hooks/useHashRoute';
import type { RouteKey } from '../../types';
import { cn } from '../../utils/cn';
import { BrandMark, BrandName } from '../brand/BrandMark';
import { Avatar } from '../ui/Avatar';
import { Tooltip } from '../ui/Tooltip';
import { t, tCount } from '../../i18n';

export const SIDEBAR_WIDTH = { expanded: 264, collapsed: 78 } as const;

type SidebarProps = {
  open: boolean;
  collapsed: boolean;
  onClose: () => void;
  onToggleCollapse: () => void;
  route: RouteKey;
  navigate: Navigate;
};

/**
 * Primary navigation rail.
 *
 * On desktop the rail can collapse to an icon-only strip; the preference is
 * persisted by the shell. On mobile it stays a full drawer so labels remain
 * readable at 375px.
 */
export function Sidebar({
  open,
  collapsed,
  onClose,
  onToggleCollapse,
  route,
  navigate,
}: SidebarProps) {
  const { state, viewer, role } = useBusinessHub();
  const pendingApprovals = state.budgetRequests.filter((request) => request.status === 'pending').length;
  const activeWorkflows = state.workflows.filter(
    (workflow) => workflow.status !== 'completed' && workflow.status !== 'rejected',
  ).length;
  const overdueTasks = state.tasks.filter(
    (task) => task.status !== 'done' && new Date(task.dueDate) < new Date(),
  ).length;

  const counts: Partial<Record<RouteKey, number>> = {
    workflows: activeWorkflows,
    finance: pendingApprovals,
    operations: overdueTasks,
  };

  const displayName = viewer.displayName ?? state.settings.profile.name;
  const roleLabel = t(ROLE_LABELS[role]);

  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}

      <aside
        aria-label={t("Main navigation")}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-white/5 bg-sidebar text-slate-300',
          'transition-[transform,width] duration-200 ease-out lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
          collapsed ? 'lg:w-[78px]' : 'lg:w-[264px]',
        )}
      >
        {/* Brand */}
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-white/[0.07]',
            collapsed ? 'gap-3 px-4 lg:justify-center lg:px-0' : 'gap-2.5 px-4',
          )}
        >
          <BrandMark size={34} />
          <BrandName className={cn('flex-1', collapsed && 'lg:hidden')} />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
            aria-label={t("Close navigation")}
          >
            <X size={16} />
          </button>
        </div>

        {/* Desktop collapse control sits on the rail edge. */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={t(collapsed ? 'Expand navigation' : 'Collapse navigation')}
          aria-expanded={!collapsed}
          title={t(collapsed ? 'Expand navigation' : 'Collapse navigation')}
          className={cn(
            'absolute -right-3 top-[92px] z-10 hidden h-6 w-6 items-center justify-center rounded-full',
            'border border-white/10 bg-sidebar-raised text-slate-400 shadow-lg transition-colors',
            'hover:border-indigo-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 lg:flex',
          )}
        >
          {collapsed ? <ChevronsRight size={13} /> : <ChevronsLeft size={13} />}
        </button>

        {/* Workspace identity */}
        {!collapsed ? (
          <div className="px-3 pt-3">
            <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-white/[0.035] px-3 py-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-300">
                <Database size={13} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-2xs font-semibold text-slate-100">{state.settings.orgName}</p>
                <p className="truncate text-[10px] text-slate-500">
                  {state.meta.dataSource === 'demo' ? t('Fictional demo data') : t('Shared Jira workspace')}
                </p>
              </div>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" title={t("Connected")} aria-hidden="true" />
            </div>
          </div>
        ) : (
          <div className="hidden justify-center pt-3 lg:flex">
            <Tooltip label={`${state.settings.orgName} · ${state.meta.dataSource === 'demo' ? t('Demo data') : t('Shared workspace')}`}>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.035] text-indigo-300">
                <Database size={14} aria-hidden="true" />
              </span>
            </Tooltip>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4">
          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group.id && canOpenRoute(role, item.route));
            if (!items.length) return null;
            return (
              <div key={group.id} className="mb-4 last:mb-0">
                {!collapsed ? (
                  <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                    {t(group.label)}
                  </p>
                ) : (
                  <p className="mx-auto mb-1.5 hidden h-px w-7 bg-white/10 lg:block" aria-hidden="true" />
                )}
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const active = route === item.route;
                    const count = counts[item.route];
                    const Icon = item.icon;

                    const button = (
                      <button
                        type="button"
                        onClick={() => {
                          navigate(item.route);
                          onClose();
                        }}
                        aria-current={active ? 'page' : undefined}
                        aria-label={collapsed ? t(item.label) : undefined}
                        title={collapsed ? t(item.label) : undefined}
                        className={cn(
                          'group relative flex w-full items-center rounded-lg text-left text-[13px] font-medium transition-colors duration-150',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50',
                          collapsed ? 'h-10 justify-center px-0 lg:px-0' : 'gap-2.5 px-3 py-2',
                          active
                            ? 'bg-white/[0.075] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                            : 'text-slate-400 hover:bg-white/[0.045] hover:text-slate-100',
                        )}
                      >
                        {active ? (
                          <span
                            className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-indigo-400"
                            aria-hidden="true"
                          />
                        ) : null}
                        <Icon
                          size={16}
                          className={cn(
                            'shrink-0',
                            active ? 'text-indigo-300' : 'text-slate-500 group-hover:text-slate-300',
                          )}
                          aria-hidden="true"
                        />
                        {!collapsed ? (
                          <>
                            <span className="min-w-0 flex-1 truncate">{t(item.label)}</span>
                            {count && count > 0 ? (
                              <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                                {count}
                              </span>
                            ) : null}
                          </>
                        ) : count && count > 0 ? (
                          <span
                            className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-indigo-400 ring-2 ring-sidebar"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );

                    return (
                      <li key={item.route}>
                        {collapsed ? <Tooltip label={t(item.label)}>{button}</Tooltip> : button}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Workflow callout */}
        {!collapsed && pendingApprovals > 0 && canOpenRoute(role, 'finance') ? (
          <div className="px-3 pb-3">
            <button
              type="button"
              onClick={() => {
                navigate('finance');
                onClose();
              }}
              className="w-full rounded-lg border border-indigo-400/20 bg-indigo-500/10 p-3 text-left transition-colors hover:bg-indigo-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
            >
              <div className="flex items-center gap-2">
                <Workflow size={13} className="text-indigo-300" aria-hidden="true" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-indigo-200">
                  {t("Workflow queue")}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-medium text-white">
                {tCount(pendingApprovals, '{count} approval waiting', '{count} approvals waiting')}
              </p>
              <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-indigo-300">
                {t("Review Finance queue")} <ArrowRight size={11} aria-hidden="true" />
              </span>
            </button>
          </div>
        ) : null}

        {/* User */}
        <div className={cn('shrink-0 border-t border-white/[0.07]', collapsed ? 'hidden p-2 lg:block' : 'p-3')}>
          {collapsed ? (
            <div className="hidden justify-center lg:flex">
              <Tooltip label={`${displayName} · ${roleLabel}`}>
                <button
                  type="button"
                  onClick={() => {
                    navigate('settings');
                    onClose();
                  }}
                  className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                  aria-label={t('Open settings for {name}', { name: displayName })}
                >
                  <Avatar name={displayName} size="sm" />
                </button>
              </Tooltip>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                navigate('settings');
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
            >
              <Avatar name={displayName} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-white">{displayName}</span>
                <span className="block truncate text-[10px] text-slate-400">{roleLabel}</span>
              </span>
              <Settings size={15} className="shrink-0 text-slate-500" aria-hidden="true" />
            </button>
          )}
          {!collapsed ? (
            <p className="px-1.5 pt-2 text-[10px] leading-4 text-slate-500">
              {t("Signed in through Jira · Access is server-verified")}
            </p>
          ) : null}
        </div>
      </aside>
    </>
  );
}
