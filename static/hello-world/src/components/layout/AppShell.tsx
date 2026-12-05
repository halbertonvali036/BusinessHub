import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { useHashRoute } from '../../hooks/useHashRoute';
import { useBusinessHub } from '../../context/BusinessHubContext';
import { canOpenRoute } from '../../config/navigation';
import { BrandMark } from '../brand/BrandMark';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { CommandPalette } from './CommandPalette';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { AiPage } from '../../pages/AiPage';
import { FinancePage } from '../../pages/FinancePage';
import { HrPage } from '../../pages/HrPage';
import { MarketingPage } from '../../pages/MarketingPage';
import { OperationsPage } from '../../pages/OperationsPage';
import { OverviewPage } from '../../pages/OverviewPage';
import { SalesPage } from '../../pages/SalesPage';
import { SettingsPage } from '../../pages/SettingsPage';
import { WorkflowsPage } from '../../pages/WorkflowsPage';
import { t } from '../../i18n';

/**
 * Application shell.
 *
 * Owns navigation chrome (sidebar, top bar, command palette) and maps the hash
 * route to a page. Pages themselves stay free of layout concerns.
 *
 * The desktop rail collapses in memory only. BusinessHub deliberately avoids
 * browser storage for workspace data, and the same rule applies to UI state.
 */
const SIDEBAR_STORAGE_KEY = 'businesshub.sidebar-collapsed';

function readCollapsedPreference(): boolean {
  // sessionStorage keeps the rail preference for this tab without writing
  // anything durable to the device. Forge iframes can partition storage, so the
  // read is best-effort and always falls back to expanded navigation.
  try {
    return window.sessionStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function AppShell() {
  const { route, focusId, navigate } = useHashRoute();
  const { role, busy, state } = useBusinessHub();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsedPreference);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Remember the rail preference between sessions on this device.
  useEffect(() => {
    try {
      window.sessionStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // Storage is optional; the in-memory state still works.
    }
  }, [collapsed]);

  // Close the mobile drawer and return to the top whenever the route changes.
  useEffect(() => {
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [route, focusId]);

  // Global keyboard shortcuts: Cmd/Ctrl+K opens search, Escape closes overlays.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === 'Escape') {
        setSidebarOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const allowed = canOpenRoute(role, route);

  const page = (() => {
    if (!allowed) {
      return (
        <div className="bh-card">
          <EmptyState
            icon={Lock}
            title={t("This section isn’t available to your role")}
            description={t("Use the sidebar to open a section you have access to. BusinessHub checks access on the server for every request.")}
            action={<Button variant="primary" onClick={() => navigate('overview')}>{t("Back to overview")}</Button>}
          />
        </div>
      );
    }
    switch (route) {
      case 'workflows':
        return <WorkflowsPage navigate={navigate} focusId={focusId} />;
      case 'hr':
        return <HrPage />;
      case 'marketing':
        return <MarketingPage key={focusId ?? 'marketing'} navigate={navigate} focusId={focusId} />;
      case 'sales':
        return <SalesPage key={focusId ?? 'sales'} navigate={navigate} focusId={focusId} />;
      case 'finance':
        return <FinancePage navigate={navigate} />;
      case 'operations':
        return <OperationsPage navigate={navigate} focusId={focusId} />;
      case 'ai':
        return <AiPage navigate={navigate} />;
      case 'settings':
        return <SettingsPage />;
      case 'overview':
      default:
        return <OverviewPage navigate={navigate} />;
    }
  })();

  return (
    <div className="min-h-screen bg-canvas">
      <a
        href="#main-content"
        onClick={(event) => {
          // A normal fragment link would overwrite the app's hash route.
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-brand focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        {t("Skip to main content")}
      </a>

      <Sidebar
        open={sidebarOpen}
        collapsed={collapsed}
        onClose={() => setSidebarOpen(false)}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        route={route}
        navigate={navigate}
      />

      <div
        className={
          collapsed
            ? 'flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 lg:pl-[78px]'
            : 'flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 lg:pl-[264px]'
        }
      >
        <Topbar
          route={route}
          navigate={navigate}
          onOpenMenu={() => setSidebarOpen(true)}
          onOpenSearch={() => setPaletteOpen(true)}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 flex-1 overflow-x-hidden px-3 py-5 sm:px-5 sm:py-6 lg:px-7"
        >
          <span role="status" className="sr-only">{busy ? t("Saving workspace change") : ''}</span>
          <div key={route} className="bh-page-enter mx-auto w-full max-w-[1480px]">{page}</div>
        </main>

        <footer className="border-t border-line px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-[1480px] flex-col items-center justify-between gap-2 text-2xs text-muted sm:flex-row">
            <span className="flex items-center gap-2">
              <BrandMark size={16} label="" />
              <span>{t("BusinessHub · One Workspace. Every Department. Smarter Decisions.")}</span>
            </span>
            <span className="text-center sm:text-right">
              {state.meta.dataSource === 'demo'
                ? t("Fictional demo data · Built by Inception")
                : t("Shared Jira workspace · Built by Inception")}
            </span>
          </div>
        </footer>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        navigate={navigate}
      />
    </div>
  );
}
