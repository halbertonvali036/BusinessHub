import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { ThemeMode, Toast, ToastVariant, WorkspaceState } from '../types';
import { repository, RepositoryError } from '../services/repository';
import type { WorkspaceCommand, WorkspaceRole, WorkspaceSession } from '../services/repository';
import { getForgeViewer } from '../services/forge';
import type { ForgeViewer } from '../services/forge';
import { uid } from '../utils/cn';
import { BrandMark } from '../components/brand/BrandMark';
import { Button } from '../components/ui/Button';
import { setLocale, t } from '../i18n';

type LoadStatus = 'loading' | 'ready' | 'error';

type BusinessHubContextValue = {
  state: WorkspaceState;
  status: LoadStatus;
  dispatch: (action: WorkspaceCommand) => Promise<boolean>;
  actor: { id: string; name: string };
  role: WorkspaceRole;
  accountId: string;
  busy: boolean;
  refreshWorkspace: () => Promise<void>;
  toast: (title: string, variant?: ToastVariant, description?: string) => void;
  toasts: Toast[];
  dismissToast: (id: string) => void;
  themeMode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setThemeMode: (mode: ThemeMode) => void;
  viewer: ForgeViewer;
  savedAt: string | null;
};

const BusinessHubContext = createContext<BusinessHubContextValue | null>(null);

function useSystemDark(): boolean {
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  return systemDark;
}

function AppSplash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
      <div className="flex flex-col items-center text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 shadow-card ring-1 ring-line">
          <BrandMark size={40} />
        </span>
        <p className="mt-4 text-base font-semibold tracking-tight text-ink">{t("BusinessHub")}</p>
        <p className="mt-1 text-xs text-muted">{t("One Workspace. Every Department.")}</p>
        <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted">
          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
          {t("Loading shared workspace…")}
        </span>
      </div>
    </div>
  );
}

function AppLoadError({ message, onRetry, onSetup }: { message: string; onRetry: () => void; onSetup?: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
      <div className="bh-card w-full max-w-md p-6 text-center">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-danger">
          <AlertTriangle size={20} aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-base font-semibold text-ink">{t("Could not load the workspace")}</h1>
        {/* The message may be an English fallback or a resolver message, so it
            is translated at render time like other error paragraphs. */}
        <p className="mt-1 text-sm leading-6 text-muted">{t(message)}</p>
        <Button variant="primary" className="mt-5" onClick={onRetry}>
          {t("Try again")}
        </Button>
        {onSetup && <Button className="ml-2 mt-5" onClick={onSetup}>{t("Initialize as Jira administrator")}</Button>}
      </div>
    </div>
  );
}

/**
 * Application provider.
 *
 * Responsibilities:
 *  - fetch a permission-filtered view from Forge
 *  - replace it with server-confirmed state after each command
 *  - apply the theme to <html> and follow the OS preference in "system" mode
 *  - expose toast feedback and the Forge viewer identity
 */
export function BusinessHubProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [session, setSession] = useState<WorkspaceSession | null>(null);
  const sessionRef = useRef<WorkspaceSession | null>(null);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ForgeViewer>({ isForge: false });
  const systemDark = useSystemDark();
  const toastTimers = useRef<number[]>([]);

  const themeMode: ThemeMode = state?.settings.theme ?? 'light';
  const resolvedTheme: 'light' | 'dark' =
    themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;

  const adopt = useCallback((next: WorkspaceSession) => {
    if (sessionRef.current && sessionRef.current.revision > next.revision) return;
    sessionRef.current = next;
    setLocale(next.workspace.settings.language ?? 'en');
    setSession(next);
    setState(next.workspace);
    setSavedAt(new Date().toISOString());
    setStatus('ready');
  }, []);

  const reportLoad = useCallback((reason: unknown) => {
    sessionRef.current = null;
    setSession(null);
    setState(null);
    setError(reason instanceof RepositoryError ? reason.message : 'Could not connect to the BusinessHub workspace.');
    setErrorCode(reason instanceof RepositoryError ? reason.code : 'UNAVAILABLE');
    setStatus('error');
  }, []);

  // Load the workspace (and the real Forge viewer identity when available).
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);

    repository
      .load()
      .then((loaded) => {
        if (cancelled) return;
        adopt(loaded);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        reportLoad(loadError);
      });

    void getForgeViewer().then((forgeViewer) => {
      if (!cancelled) setViewer(forgeViewer);
    });

    return () => {
      cancelled = true;
    };
  }, [reloadToken, adopt, reportLoad]);

  // Returning to this tab fetches decisions made by other users.
  useEffect(() => {
    if (status !== 'ready') return;
    const refresh = () => {
      if (document.visibilityState !== 'visible' || writing.current) return;
      void repository.load().then(adopt).catch((reason) => {
        if (reason instanceof RepositoryError && ['FORBIDDEN', 'NO_ACCESS'].includes(reason.code)) reportLoad(reason);
      });
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [status, adopt, reportLoad]);

  // Apply theme classes to the document root.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  // Clear toast timers on unmount.
  useEffect(() => {
    const timers = toastTimers.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback(
    (title: string, variant: ToastVariant = 'success', description?: string) => {
      const id = uid('TOAST');
      setToasts((previous) => [...previous.slice(-3), { id, title, variant, description }]);
      const timer = window.setTimeout(() => {
        setToasts((previous) => previous.filter((item) => item.id !== id));
      }, 4800);
      toastTimers.current.push(timer);
    },
    [],
  );

  const dispatch = useCallback(async (action: WorkspaceCommand) => {
    if (writing.current || !sessionRef.current) return false;
    writing.current = true;
    setBusy(true);
    try {
      adopt(await repository.mutate(action, sessionRef.current.revision));
      return true;
    } catch (reason) {
      toast('Change not confirmed', 'error', reason instanceof RepositoryError ? reason.message :
        'The connection was interrupted. Refresh and check the record before submitting it again.');
      try {
        adopt(await repository.load());
      } catch (refreshError) {
        if (refreshError instanceof RepositoryError && ['NO_ACCESS', 'FORBIDDEN'].includes(refreshError.code)) {
          reportLoad(refreshError);
        }
      }
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }, [adopt, reportLoad, toast]);

  const refreshWorkspace = useCallback(async () => {
    try {
      adopt(await repository.load());
    } catch (reason) {
      if (reason instanceof RepositoryError && ['NO_ACCESS', 'FORBIDDEN'].includes(reason.code)) reportLoad(reason);
      throw reason;
    }
  }, [adopt, reportLoad]);

  const setThemeMode = useCallback((theme: ThemeMode) => {
    void dispatch({ type: 'UPDATE_SETTINGS', patch: { theme } });
  }, [dispatch]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  const actor = useMemo(
    () => ({ id: session?.accountId ?? '', name: state?.settings.profile.name ?? 'Jira user' }),
    [session?.accountId, state?.settings.profile.name],
  );

  const value = useMemo<BusinessHubContextValue | null>(() => {
    if (!state || !session) return null;
    return {
      state,
      status,
      dispatch,
      actor,
      role: session.role,
      accountId: session.accountId,
      busy,
      refreshWorkspace,
      toast,
      toasts,
      dismissToast,
      themeMode,
      resolvedTheme,
      setThemeMode,
      viewer,
      savedAt,
    };
  }, [
    state,
    session,
    busy,
    refreshWorkspace,
    status,
    dispatch,
    actor,
    toast,
    toasts,
    dismissToast,
    themeMode,
    resolvedTheme,
    setThemeMode,
    viewer,
    savedAt,
  ]);

  if (status === 'loading') return <AppSplash />;
  if (status === 'error' || !state || !value) {
    return (
      <AppLoadError
        message={error ?? 'The workspace could not be initialised.'}
        onRetry={reload}
        onSetup={['NOT_INITIALIZED', 'UNAVAILABLE'].includes(errorCode) ? () => {
          setStatus('loading');
          void repository.bootstrap().then(adopt).catch(reportLoad);
        } : undefined}
      />
    );
  }

  return <BusinessHubContext.Provider value={value}>{children}</BusinessHubContext.Provider>;
}

export function useBusinessHub(): BusinessHubContextValue {
  const context = useContext(BusinessHubContext);
  if (!context) {
    throw new Error('useBusinessHub must be used inside a BusinessHubProvider');
  }
  return context;
}
