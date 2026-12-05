import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useBusinessHub } from '../../context/BusinessHubContext';
import { t } from '../../i18n';
import type { ToastVariant } from '../../types';
import { cn } from '../../utils/cn';

const TOAST_STYLES: Record<
  ToastVariant,
  { icon: typeof CheckCircle2; iconClass: string; barClass: string }
> = {
  success: { icon: CheckCircle2, iconClass: 'text-success', barClass: 'bg-success' },
  error: { icon: XCircle, iconClass: 'text-danger', barClass: 'bg-danger' },
  warning: { icon: AlertTriangle, iconClass: 'text-warning', barClass: 'bg-warning' },
  info: { icon: Info, iconClass: 'text-info', barClass: 'bg-info' },
};

/**
 * Transient feedback for actions. Toasts are complementary to the persistent
 * notification centre — they confirm what just happened without replacing the
 * audit-style activity feed.
 */
export function ToastViewport() {
  const { toasts, dismissToast } = useBusinessHub();

  if (toasts.length === 0) return null;

  return createPortal(
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.variant];
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto relative flex gap-3 overflow-hidden rounded-lg border border-line bg-surface p-3.5 shadow-pop animate-slide-in-right"
          >
            <span className={cn('absolute inset-y-0 left-0 w-1', style.barClass)} aria-hidden="true" />
            <Icon size={18} className={cn('mt-0.5 shrink-0', style.iconClass)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{t(toast.title)}</p>
              {toast.description ? (
                <p className="mt-0.5 text-xs leading-5 text-muted">{t(toast.description)}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="shrink-0 rounded p-1 text-muted transition-colors hover:bg-raised hover:text-ink"
              aria-label={t("Dismiss notification")}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
