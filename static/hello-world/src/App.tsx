import { BusinessHubProvider } from './context/BusinessHubContext';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { ToastViewport } from './components/ui/Toast';

/**
 * BusinessHub application root.
 *
 * The provider hydrates the demo workspace and owns theme/toast state. The error
 * boundary keeps a single rendering failure from blanking the Forge iframe.
 */
export default function App() {
  return (
    <ErrorBoundary>
      <BusinessHubProvider>
        <AppShell />
        <ToastViewport />
      </BusinessHubProvider>
    </ErrorBoundary>
  );
}
