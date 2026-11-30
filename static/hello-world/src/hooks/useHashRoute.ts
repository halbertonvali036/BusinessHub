import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RouteKey } from '../types';

const ROUTE_KEYS: RouteKey[] = [
  'overview',
  'workflows',
  'hr',
  'marketing',
  'sales',
  'finance',
  'operations',
  'ai',
  'settings',
];

export type Navigate = (route: RouteKey, params?: Record<string, string>) => void;

type ParsedHash = {
  route: RouteKey;
  params: URLSearchParams;
  raw: string;
};

function parseHash(hash: string): ParsedHash {
  const raw = hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const route = (ROUTE_KEYS as string[]).includes(pathPart)
    ? (pathPart as RouteKey)
    : 'overview';

  return {
    route,
    params: new URLSearchParams(queryPart),
    raw,
  };
}

/**
 * Hash-based routing.
 *
 * Forge Custom UI is served inside an iframe, so history-based routing would
 * fight with the host. Hash routes are self-contained, survive reloads and work
 * identically in local development.
 */
export function useHashRoute() {
  const [parsed, setParsed] = useState<ParsedHash>(() => parseHash(window.location.hash));

  useEffect(() => {
    const handleChange = () => setParsed(parseHash(window.location.hash));
    window.addEventListener('hashchange', handleChange);
    return () => window.removeEventListener('hashchange', handleChange);
  }, []);

  const navigate = useCallback<Navigate>((route, params) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    const nextHash = `#/${route}${query ? `?${query}` : ''}`;
    if (window.location.hash === nextHash) return;
    window.location.hash = nextHash;
  }, []);

  const focusId = useMemo(() => parsed.params.get('focus') ?? undefined, [parsed.params]);

  return {
    route: parsed.route,
    params: parsed.params,
    focusId,
    navigate,
  };
}
