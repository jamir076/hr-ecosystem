import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';

interface State {
  failed: boolean;
}

/** A crash in one screen shows a recoverable message instead of a blank app. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Hook for an error tracker (e.g. Sentry). Never log personal data here.
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <GlassCard className="max-w-sm text-center">
          <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-warning" aria-hidden />
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted-foreground">Your data is safe. Reload the page to continue.</p>
          <Button className="mt-5 w-full" onClick={() => window.location.reload()}>Reload</Button>
        </GlassCard>
      </div>
    );
  }
}
