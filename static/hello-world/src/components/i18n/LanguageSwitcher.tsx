import { Check, Globe2 } from 'lucide-react';
import { SUPPORTED_LOCALES, t } from '../../i18n';
import { useI18n } from '../../i18n/I18nProvider';
import { useBusinessHub } from '../../context/BusinessHubContext';
import { cn } from '../../utils/cn';

type LanguageSwitcherProps = {
  /** `compact` is used in the top bar; `full` is used on the Settings page. */
  variant?: 'compact' | 'full';
  className?: string;
};

/**
 * Accessible EN/TR language control.
 *
 * The compact variant is a two-button segmented control with native-language
 * labels (`English` / `Türkçe`) in the accessible name. The full variant adds a
 * short explanation and is used in Settings.
 */
export function LanguageSwitcher({ variant = 'compact', className }: LanguageSwitcherProps) {
  const { locale } = useI18n();
  const { dispatch, busy } = useBusinessHub();
  const setLanguage = (language: typeof locale) => {
    if (locale !== language) void dispatch({ type: 'UPDATE_SETTINGS', patch: { language } });
  };

  if (variant === 'full') {
    return (
      <div className={cn('space-y-2', className)} role="group" aria-label={t('Language')}>
        {SUPPORTED_LOCALES.map((option) => {
          const active = locale === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setLanguage(option.id)}
              disabled={busy}
              aria-pressed={active}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                active
                  ? 'border-brand/40 bg-brand-soft/50'
                  : 'border-line hover:border-brand/20 hover:bg-raised',
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                  active ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-muted',
                )}
              >
                {active ? <Check size={13} aria-hidden="true" /> : option.id.toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                 <span className="block text-xs font-semibold text-ink" lang={option.id}>{option.nativeLabel}</span>
                <span className="block text-2xs text-muted">
                  {option.id === 'en'
                     ? t('Default workspace language and number format.')
                     : t('Turkish interface, dates and number formats.')}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'inline-flex h-8 shrink-0 items-center rounded-lg border border-line bg-raised/60 p-0.5',
        className,
      )}
      role="group"
      aria-label={t('Language')}
    >
      <Globe2 size={13} className="mx-1 hidden text-muted sm:block" aria-hidden="true" />
      {SUPPORTED_LOCALES.map((option) => {
        const active = locale === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => setLanguage(option.id)}
            disabled={busy}
            aria-pressed={active}
            aria-label={`${option.nativeLabel} (${option.id.toUpperCase()})`}
            title={`${option.nativeLabel} (${option.id.toUpperCase()})`}
            className={cn(
              'h-7 rounded-md px-1.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/45',
              active ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {option.id.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
