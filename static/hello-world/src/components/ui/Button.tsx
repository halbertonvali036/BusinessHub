import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { t, tNode } from '../../i18n';
import { cn } from '../../utils/cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'outline'
  | 'subtle';

export type ButtonSize = 'xs' | 'sm' | 'md';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-white shadow-[0_1px_0_rgba(255,255,255,0.14)_inset,0_8px_18px_-12px_rgba(79,70,229,0.9)] hover:bg-brand-strong active:bg-brand-strong disabled:bg-brand/55',
  secondary:
    'border border-line bg-surface text-ink shadow-[0_1px_2px_rgba(11,18,32,0.04)] hover:border-line-strong hover:bg-raised active:bg-raised',
  ghost: 'text-muted hover:bg-raised hover:text-ink',
  danger:
    'bg-danger text-white shadow-[0_8px_18px_-12px_rgba(212,46,58,0.9)] hover:bg-danger/90',
  outline: 'border border-brand/30 bg-transparent text-brand hover:bg-brand-soft',
  subtle: 'bg-brand-soft text-brand hover:bg-brand/15',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'h-7 gap-1.5 rounded-md px-2 text-2xs',
  sm: 'h-8 gap-1.5 rounded-md px-2.5 text-xs',
  md: 'h-9 gap-2 rounded-lg px-3.5 text-[13px]',
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  fullWidth?: boolean;
  children?: ReactNode;
};

/**
 * Primary action component. Every variant has an explicit focus ring and a
 * disabled state so keyboard and screen-reader users get consistent feedback.
 */
export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  fullWidth = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const iconSize = size === 'xs' ? 13 : size === 'sm' ? 14 : 15;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-[background-color,border-color,box-shadow,color] duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/45 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        'disabled:cursor-not-allowed disabled:opacity-60',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 size={iconSize} className="animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon size={iconSize} aria-hidden="true" />
      ) : null}
      {tNode(children)}
      {IconRight ? <IconRight size={iconSize} aria-hidden="true" /> : null}
    </button>
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  icon: LucideIcon;
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
};

/** Square, icon-only button with a mandatory accessible label. */
export function IconButton({
  label,
  icon: Icon,
  variant = 'ghost',
  size = 'sm',
  active = false,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const box = size === 'xs' ? 'h-6 w-6' : size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  return (
    <button
      type={type}
      aria-label={t(label)}
      title={t(label)}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg transition-colors duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/45 focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
        'disabled:cursor-not-allowed disabled:opacity-50',
        VARIANT_CLASSES[variant],
        box,
        active && 'bg-brand-soft text-brand',
        className,
      )}
      {...rest}
    >
      <Icon size={size === 'md' ? 17 : 15} aria-hidden="true" />
    </button>
  );
}
