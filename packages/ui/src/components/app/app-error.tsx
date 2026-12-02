import { BadgeAlert } from 'lucide-react';
import { Component, ErrorInfo, ReactNode } from 'react';

import { Button } from '@colanode/ui/components/ui/button';

interface AppErrorProps {
  error?: unknown;
  // Closes the failing part instead of reloading the whole page.
  onRetry?: () => void;
}

// Shown instead of a blank screen when a part of the app fails to render.
export const AppError = ({ error, onRetry }: AppErrorProps) => {
  const message = error instanceof Error ? error.message : null;

  return (
    <div className="flex h-full min-h-48 flex-col items-center justify-center p-6 text-center">
      <BadgeAlert className="mb-4 size-12 text-muted-foreground" />
      <h1 className="mb-2 text-2xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="mb-2 max-w-md text-sm text-muted-foreground">
        This page could not be displayed. Please refresh it. If the problem
        continues, close this tab or sign in again.
      </p>
      {message && (
        <p className="mb-6 max-w-md font-mono text-xs break-words text-muted-foreground">
          {message}
        </p>
      )}
      <div className="flex gap-2">
        {onRetry && (
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        )}
        <Button onClick={() => window.location.reload()}>Refresh</Button>
      </div>
    </div>
  );
};

interface AppErrorBoundaryProps {
  children: ReactNode;
  // Rendered instead of the full error screen (e.g. inside a tab header).
  fallback?: ReactNode;
}

interface AppErrorBoundaryState {
  error: unknown;
  failed: boolean;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  override state: AppErrorBoundaryState = { error: null, failed: false };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return { error, failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('The app failed to render', error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) {
      return this.props.children;
    }

    if (this.props.fallback !== undefined) {
      return this.props.fallback;
    }

    return (
      <AppError
        error={this.state.error}
        onRetry={() => this.setState({ error: null, failed: false })}
      />
    );
  }
}
