import { useMemo } from 'react';
import { useBusinessHub } from '../context/BusinessHubContext';

/**
 * Chart colours derived from the active theme. Recharts needs concrete hex
 * values (CSS variables do not resolve inside SVG attributes reliably), so we
 * centralise the palette here.
 */
export function useChartTheme() {
  const { resolvedTheme } = useBusinessHub();
  const isDark = resolvedTheme === 'dark';

  return useMemo(
    () => ({
      isDark,
      grid: isDark ? '#22304a' : '#e8edf5',
      axis: isDark ? '#94a3b8' : '#64748b',
      tooltipBg: isDark ? '#0f1726' : '#ffffff',
      tooltipBorder: isDark ? '#22304a' : '#e2e8f0',
      palette: {
        brand: '#2563eb',
        indigo: '#6366f1',
        teal: '#0d9488',
        amber: '#d97706',
        rose: '#e11d48',
        sky: '#0ea5e9',
        slate: '#64748b',
        green: '#059669',
        purple: '#7c3aed',
      },
    }),
    [isDark],
  );
}
