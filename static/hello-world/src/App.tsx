import { I18nProvider } from './i18n/I18nProvider';
import { BusinessHubProvider } from './context/BusinessHubContext';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { ToastViewport } from './components/ui/Toast';

/**
 * BusinessHub application root.
 *
 * I18nProvider sits outside the workspace provider so language changes
 * re-render navigation, pages and dialogs without re-fetching business data.
 * The workspace provider hydrates the demo workspace and owns theme/toast
 * state. The error boundary keeps a single rendering failure from blanking the
 * Forge iframe.
 */
export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <BusinessHubProvider>
          <AppShell />
          <ToastViewport />
        </BusinessHubProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
