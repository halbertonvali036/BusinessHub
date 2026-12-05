import { useId } from 'react';
import { t } from '../../i18n';
import { cn } from '../../utils/cn';

type ToggleProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
};

/** Accessible switch built on a native button with role="switch". */
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
}: ToggleProps) {
  const id = useId();

  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      {label ? (
        <div className="min-w-0">
          <label htmlFor={id} className="block cursor-pointer text-sm font-medium text-ink">
            {t(label)}
          </label>
          {description ? <p className="mt-0.5 text-xs leading-5 text-muted">{t(description)}</p> : null}
        </div>
      ) : null}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label ? t(label) : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
          checked ? 'bg-brand' : 'bg-line',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-150',
            checked ? 'translate-x-[1.125rem]' : 'translate-x-0.5',
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
