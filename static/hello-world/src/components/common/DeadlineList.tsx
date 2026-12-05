import { CalendarDays, ClipboardList, Megaphone, Target } from 'lucide-react';
import type { Deadline } from '../../store/selectors';
import type { Navigate } from '../../hooks/useHashRoute';
import { cn } from '../../utils/cn';
import { daysUntil } from '../../utils/cn';
import { formatDate } from '../../utils/format';
import { t, tCount } from '../../i18n';

const KIND_ICONS = {
  task: ClipboardList,
  project: Target,
  campaign: Megaphone,
};

function deadlineTone(date: string): string {
  const days = daysUntil(date);
  if (days < 0) return 'bg-danger-soft text-danger border-danger/20';
  if (days <= 3) return 'bg-warning-soft text-warning border-warning/20';
  return 'bg-raised text-muted border-line';
}

function deadlineLabel(date: string): string {
  const days = daysUntil(date);
  if (days < 0) return tCount(Math.abs(days), '{count}d overdue', '{count}d overdue');
  if (days === 0) return t('Today');
  if (days === 1) return t('Tomorrow');
  return tCount(days, 'in {count}d', 'in {count}d');
}

export function DeadlineList({
  deadlines,
  navigate,
  emptyMessage = 'No deadlines in the next three weeks.',
}: {
  deadlines: Deadline[];
  navigate: Navigate;
  emptyMessage?: string;
}) {
  if (deadlines.length === 0) {
    return <p className="px-5 py-6 text-center text-xs text-muted">{t(emptyMessage)}</p>;
  }

  return (
    <ul className="divide-y divide-line">
      {deadlines.map((deadline) => {
        const Icon = KIND_ICONS[deadline.kind];
        return (
          <li key={`${deadline.kind}-${deadline.id}`}>
            <button
              type="button"
              onClick={() => {
                const route = deadline.route.replace('#/', '').split('?')[0];
                navigate(route as Parameters<Navigate>[0]);
              }}
              className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-raised/60"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-raised text-muted">
                <Icon size={14} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-ink">{deadline.title}</span>
                <span className="mt-0.5 flex items-center gap-1 text-2xs text-muted">
                  <CalendarDays size={10} aria-hidden="true" />
                  {formatDate(deadline.date, 'short')} · {deadline.subtitle}
                </span>
              </span>
              <span
                className={cn(
                  'shrink-0 rounded-md border px-1.5 py-0.5 text-2xs font-medium',
                  deadlineTone(deadline.date),
                )}
              >
                {deadlineLabel(deadline.date)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
