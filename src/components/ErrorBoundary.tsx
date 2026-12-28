import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Une erreur inattendue est survenue.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      let readable = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
        if (parsed.error) readable = parsed.error;
      } catch {
        // Keep raw message
      }
      return (
        <div className="min-h-screen bg-[#F6F7FB] dark:bg-[#090C16] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-red-700 dark:text-red-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-semibold font-display">Interruption temporaire</h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{readable}</p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 dark:bg-violet-600 rounded-xl hover:bg-blue-800 dark:hover:bg-violet-500 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Recharger la vue
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Actualiser la page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
