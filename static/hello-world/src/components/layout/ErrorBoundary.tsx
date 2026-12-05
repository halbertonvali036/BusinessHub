import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '../ui/Button';
import { t } from '../../i18n';

type ErrorBoundaryProps = { children: ReactNode };
type ErrorBoundaryState = { error: Error | null };

/**
 * Last-resort render guard. A single malformed record should never blank the
 * whole Forge iframe; this shows a recoverable message instead.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep the console signal for Forge logs without exposing internals in UI.
    console.error('BusinessHub render error', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ error: null });
    window.location.reload();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
          <div className="bh-card w-full max-w-md p-6 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-danger">
              <AlertTriangle size={20} aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-base font-semibold text-ink">{t("Something went wrong")}</h1>
            <p className="mt-1 text-sm leading-6 text-muted">
              {t("BusinessHub hit an unexpected rendering error. Saved records are held in the shared Forge SQL workspace and have not been lost.")}
            </p>
            <Button variant="primary" className="mt-5" onClick={this.handleReload}>
              {t("Reload workspace")}
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
