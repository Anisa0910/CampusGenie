import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[CampusGenie] UI ErrorBoundary caught error:', error.name, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false });
    window.location.assign('/chat');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-[#090D1A]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center dark:border-white/[0.08] dark:bg-[#151E33]">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-[#F8FAFC]">
              Unable to display this view
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#A1AABD]">
              An unexpected interface error occurred. Return to Student Chat to continue.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="cg-primary-gradient mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
            >
              Return to Student Chat
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
