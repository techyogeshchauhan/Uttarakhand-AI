import React from 'react';

interface State {
  error: Error | null;
}

/**
 * Shows a friendly message instead of a blank page if a page crashes, and
 * lets the user try again without losing the whole app.
 */
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Page crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-6">
        <div className="atlas-surface max-w-lg p-8 text-center md:p-12">
          <div className="text-5xl mb-4" aria-hidden="true">🏔️</div>
          <h1 className="font-serif text-4xl leading-tight text-emerald-950 mb-2">Something went wrong</h1>
          <p className="text-stone-600 mb-6">
            This page hit an unexpected problem. कुछ गड़बड़ हो गई — please try again.
          </p>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => this.setState({ error: null })}
              className="px-5 py-2.5 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
            >
              Try again
            </button>
            <a href="/" className="px-5 py-2.5 rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-100">
              Go home
            </a>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
