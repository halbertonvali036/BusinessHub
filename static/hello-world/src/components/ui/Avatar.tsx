import type { CSSProperties } from 'react';
import { t } from '../../i18n';
import { avatarColor, cn, initials } from '../../utils/cn';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 text-[9px]',
  sm: 'h-7 w-7 text-[10px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-11 w-11 text-sm',
  xl: 'h-16 w-16 text-lg',
};

type AvatarProps = {
  name: string;
  size?: AvatarSize;
  status?: 'active' | 'onboarding' | 'on-leave';
  className?: string;
  /** Optional explicit colour; otherwise derived deterministically from name. */
  color?: string;
};

const STATUS_COLOR: Record<string, string> = {
  active: 'bg-success',
  onboarding: 'bg-info',
  'on-leave': 'bg-warning',
};

export function Avatar({ name, size = 'md', status, className, color }: AvatarProps) {
  const style: CSSProperties = { backgroundColor: color ?? avatarColor(name) };
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full font-semibold text-white ring-2 ring-surface',
          SIZE_CLASSES[size],
        )}
        style={style}
        aria-hidden="true"
      >
        {initials(name)}
      </span>
      {status ? (
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface',
            STATUS_COLOR[status] ?? 'bg-muted',
          )}
          title={t(status.replace('-', ' '))}
        />
      ) : null}
      <span className="sr-only">{name}</span>
    </span>
  );
}

type AvatarStackProps = {
  names: string[];
  max?: number;
  size?: AvatarSize;
  emptyLabel?: string;
};

export function AvatarStack({ names, max = 4, size = 'sm', emptyLabel = 'Unassigned' }: AvatarStackProps) {
  if (names.length === 0) {
    return <span className="text-xs text-muted">{t(emptyLabel)}</span>;
  }

  const visible = names.slice(0, max);
  const remaining = names.length - visible.length;

  return (
    <span className="flex items-center">
      <span className="flex -space-x-2">
        {visible.map((name) => (
          <Avatar key={name} name={name} size={size} className="ring-2 ring-surface" />
        ))}
      </span>
      {remaining > 0 ? (
        <span className="ml-2 text-2xs font-medium text-muted">+{remaining}</span>
      ) : null}
    </span>
  );
}
