import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  state: ErrorBoundaryState;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Error inesperado en la interfaz:', error.message);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D0221] text-[#eaddff] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#180736] border border-[#35007f] rounded-3xl p-8 text-center shadow-2xl space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FF1744]/15 border border-[#FF1744]/40 text-[#FF1744] flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h1 className="font-headline text-xl text-white uppercase tracking-wide">
                Se produjo un error inesperado
              </h1>
              <p className="text-sm text-[#c4c9ac] leading-relaxed">
                Ocurrió un inconveniente al mostrar esta pantalla. Recarga la aplicación para continuar con seguridad.
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#CCFF00] hover:bg-[#abd600] text-[#161e00] font-bold text-sm transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recargar Aplicación</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
