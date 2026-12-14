import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'An unexpected error occurred.';
    let friendly = raw;
    let isPermissionError = false;

    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        isPermissionError = parsed.error.toLowerCase().includes('permission');
        friendly = isPermissionError
          ? `Firestore access denied on ${parsed.path || 'requested collection'} (${parsed.operationType || 'operation'}). Verify your sign-in status and Firebase security rules.`
          : parsed.error;
      }
    } catch {
      isPermissionError = raw.toLowerCase().includes('permission');
    }

    return {
      hasError: true,
      errorMessage: friendly,
      isPermissionError,
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '', isPermissionError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090711] text-[#F5F3FF] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-[#2A1F42] bg-[#151020] p-8 space-y-5">
            <div className="flex items-center gap-3 text-[#FB7185]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-xl font-semibold text-[#F5F3FF]">
                {this.state.isPermissionError
                  ? 'Access or Security Rule Error'
                  : 'Something went wrong'}
              </h1>
            </div>
            <p className="text-sm text-[#A79BBF] leading-relaxed">{this.state.errorMessage}</p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
              >
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn-secondary rounded-lg px-4 py-2.5 text-sm font-medium"
              >
                Reload Workspace
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
