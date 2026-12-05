import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ClipboardList,
  ListTodo,
  Megaphone,
  Search,
  Users,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import { canOpenRoute, NAV_ITEMS } from '../../config/navigation';
import type { Navigate } from '../../hooks/useHashRoute';
import type { RouteKey } from '../../types';
import { cn } from '../../utils/cn';
import { Modal } from '../ui/Modal';
import { t, tCount } from '../../i18n';

type PaletteResult = {
  id: string;
  label: string;
  meta: string;
  group: string;
  route: RouteKey;
  focus?: string;
  icon: LucideIcon;
};

type CommandPaletteProps = {
  open: boolean;
  onClose: () => void;
  navigate: Navigate;
};

export function CommandPalette({ open, onClose, navigate }: CommandPaletteProps) {
  const { state, role } = useBusinessHub();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const results = useMemo<PaletteResult[]>(() => {
    const normalized = query.trim().toLowerCase();

    const pageResults: PaletteResult[] = NAV_ITEMS.filter((item) => {
      if (!canOpenRoute(role, item.route)) return false;
      if (!normalized) return true;
      return `${item.label} ${item.description}`.toLowerCase().includes(normalized);
    }).map((item) => ({
      id: `page-${item.route}`,
      label: item.label,
      meta: item.description,
      group: 'Pages',
      route: item.route,
      icon: item.icon,
    }));

    if (!normalized) return pageResults.slice(0, 7);

    const campaignResults: PaletteResult[] = state.campaigns
      .filter((campaign) =>
        `${campaign.name} ${campaign.code} ${campaign.channel}`.toLowerCase().includes(normalized),
      )
      .slice(0, 4)
      .map((campaign) => ({
        id: campaign.id,
        label: campaign.name,
        meta: `${campaign.id} · ${campaign.channel}`,
        group: 'Campaigns',
        route: 'marketing',
        focus: campaign.id,
        icon: Megaphone,
      }));

    const peopleResults: PaletteResult[] = state.employees
      .filter((employee) => `${employee.name} ${employee.role}`.toLowerCase().includes(normalized))
      .slice(0, 4)
      .map((employee) => ({
        id: employee.id,
        label: employee.name,
        meta: employee.role,
        group: 'People',
        route: 'hr',
        focus: employee.id,
        icon: Users,
      }));

    const workflowResults: PaletteResult[] = state.workflows
      .filter((workflow) => `${workflow.name} ${workflow.code}`.toLowerCase().includes(normalized))
      .slice(0, 4)
      .map((workflow) => ({
        id: workflow.id,
        label: workflow.name,
        meta: `${workflow.code} · ${workflow.status.replace('-', ' ')}`,
        group: 'Workflows',
        route: 'workflows',
        focus: workflow.id,
        icon: Workflow,
      }));

    const projectResults: PaletteResult[] = state.projects
      .filter((project) => `${project.name} ${project.key}`.toLowerCase().includes(normalized))
      .slice(0, 3)
      .map((project) => ({
        id: project.id,
        label: project.name,
        meta: `${project.id} · ${project.key}`,
        group: 'Projects',
        route: 'operations',
        focus: project.id,
        icon: ClipboardList,
      }));

    const taskResults: PaletteResult[] = state.tasks
      .filter((task) => `${task.title} ${task.key}`.toLowerCase().includes(normalized))
      .slice(0, 3)
      .map((task) => ({
        id: task.id,
        label: task.title,
        meta: `${task.key} · ${task.status.replace('-', ' ')}`,
        group: 'Tasks',
        route: 'operations',
        focus: task.projectId,
        icon: ListTodo,
      }));

    const customerResults: PaletteResult[] = state.customers
      .filter((customer) => `${customer.name} ${customer.industry}`.toLowerCase().includes(normalized))
      .slice(0, 3)
      .map((customer) => ({
        id: customer.id,
        label: customer.name,
        meta: `${customer.industry} · ${customer.health}`,
        group: 'Customers',
        route: 'sales',
        focus: customer.id,
        icon: Building2,
      }));

    return [
      ...pageResults.slice(0, 3),
      ...campaignResults,
      ...peopleResults,
      ...workflowResults,
      ...projectResults,
      ...taskResults,
      ...customerResults,
    ].filter((item) => canOpenRoute(role, item.route)).slice(0, 14);
  }, [query, state, role]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const select = (result: PaletteResult) => {
    navigate(result.route, result.focus ? { focus: result.focus } : undefined);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("Search BusinessHub")}
      description={t("Jump to a page, campaign, person, project or task.")}
      size="lg"
      bodyClassName="p-0"
      initialFocusRef={inputRef}
    >
      <div className="border-b border-line p-3">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex((index) => Math.min(index + 1, results.length - 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((index) => Math.max(index - 1, 0));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                const result = results[activeIndex];
                if (result) select(result);
              }
            }}
            placeholder={t("Search pages, campaigns, people, projects…")}
            aria-label={t("Search workspace")}
            className="bh-input h-10 pl-9"
          />
        </div>
      </div>

      <div className="max-h-[50vh] overflow-y-auto p-2">
        {results.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-medium text-ink">{t("No matches")}</p>
            <p className="mt-1 text-xs text-muted">{t("Try a campaign name, employee or Jira task key.")}</p>
          </div>
        ) : (
          results.map((result, index) => {
            const Icon = result.icon;
            return (
              <button
                key={`${result.group}-${result.id}`}
                type="button"
                onClick={() => select(result)}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors',
                  index === activeIndex ? 'bg-brand-soft' : 'hover:bg-raised',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-md border',
                    index === activeIndex
                      ? 'border-brand/20 bg-surface text-brand'
                      : 'border-line bg-raised text-muted',
                  )}
                >
                  <Icon size={14} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-ink">{t(result.label)}</span>
                  <span className="block truncate text-2xs text-muted">{result.meta}</span>
                </span>
                <span className="shrink-0 text-2xs uppercase tracking-wide text-muted">
                  {t(result.group)}
                </span>
              </button>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between border-t border-line bg-raised/50 px-4 py-2 text-2xs text-muted">
        <span>{t("↑↓ navigate · ↵ open · esc close")}</span>
        <span>{tCount(results.length, '{count} result', '{count} results')}</span>
      </div>
    </Modal>
  );
}
