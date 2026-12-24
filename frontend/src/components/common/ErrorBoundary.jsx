import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error, info) {
    if (import.meta.env?.DEV) {
      console.error('Nexa UI ErrorBoundary caught:', error, info);
    }
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh flex items-center justify-center bg-offwhite-100 dark:bg-charcoal-950 px-4">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] p-6 shadow-sm"
        >
          <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/10">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h1 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                Something went wrong
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Nexa AI encountered an unexpected interface error.
              </p>
            </div>
          </div>

          <p className="mt-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/70 px-3 py-2 text-xs text-neutral-600 dark:text-neutral-300">
            {this.state.errorMessage}
          </p>

          <button
            type="button"
            onClick={this.handleReload}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-nexa-violet hover:bg-nexa-violet-hover px-4 py-2.5 text-sm font-medium text-white transition"
          >
            <RotateCcw size={15} />
            Reload Nexa AI
          </button>
        </div>
      </div>
    );
  }
}
