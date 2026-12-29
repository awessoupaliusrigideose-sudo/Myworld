import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Une erreur inattendue est survenue.',
    };
  }

  public componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  public render() {
    if (this.state.hasError) {
      let friendly = 'Une erreur technique a interrompu la session.';
      if (this.state.message.includes('permission') || this.state.message.includes('PERMISSION_DENIED')) {
        friendly = 'Accès refusé par les règles de sécurité de la base de données.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Quota quotidien Firestore atteint. Les données restent accessibles localement.';
      }

      return (
        <div className="flex h-full w-full items-center justify-center bg-[#0b1118] p-6 text-[#f3ede0]">
          <div className="max-w-md rounded-xl border border-[#f3ede0]/15 bg-[#121a24] p-6">
            <h1 className="font-display text-xl font-semibold text-[#d99b38]">Genesis World</h1>
            <p className="mt-3 text-sm text-[#f3ede0]/85">{friendly}</p>
            <p className="mt-2 truncate font-mono-tabular text-xs text-[#f3ede0]/45">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#d99b38] px-4 py-2 text-xs font-semibold text-[#0b1118] transition-colors hover:bg-[#e5ad4d]"
            >
              Recharger l’application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
