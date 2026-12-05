import { ChevronRight, Home } from 'lucide-react';
import type { RouteKey } from '../../types';
import type { Navigate } from '../../hooks/useHashRoute';
import { t } from '../../i18n';

type Crumb = {
  label: string;
  route?: RouteKey;
};

type BreadcrumbsProps = {
  items: Crumb[];
  navigate: Navigate;
  className?: string;
};

/**
 * Breadcrumb navigation for the application top bar.
 *
 * The final crumb is the current page and is not interactive. Earlier crumbs
 * are real links, so the trail always performs an action the user expects.
 */
export function Breadcrumbs({ items, navigate, className }: BreadcrumbsProps) {
  return (
    <nav aria-label={t("Breadcrumb")} className={className}>
      <ol className="flex min-w-0 items-center gap-1.5">
        <li className="flex items-center">
          <button
            type="button"
            onClick={() => navigate('overview')}
            aria-label={t("BusinessHub overview")}
            className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-2xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <Home size={12} aria-hidden="true" />
            <span className="hidden sm:inline">{t("BusinessHub")}</span>
          </button>
        </li>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
              <ChevronRight size={12} className="shrink-0 text-muted/60" aria-hidden="true" />
              {last || !item.route ? (
                <span aria-current="page" className="truncate text-2xs font-semibold text-ink">
                  {t(item.label)}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate(item.route as RouteKey)}
                  className="truncate rounded px-1 py-0.5 text-2xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  {t(item.label)}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
