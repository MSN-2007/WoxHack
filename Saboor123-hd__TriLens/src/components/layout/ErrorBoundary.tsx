import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';

interface State { error: Error | null }

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('TriLens UI error:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto flex min-h-screen max-w-lg items-center px-4">
        <Alert tone="error" title="Something went wrong" action={<Button size="sm" onClick={() => window.location.assign('/')}>Back to home</Button>}>
          The interface hit an unexpected error. Your saved projects are not affected.
        </Alert>
      </div>
    );
  }
}
