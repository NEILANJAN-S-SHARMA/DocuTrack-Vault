import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class AuthErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let displayMessage = 'Something went wrong while accessing your account.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error) displayMessage = parsed.error;
    } catch {
      if (error.message) displayMessage = error.message;
    }
    return { hasError: true, message: displayMessage };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AuthErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F9FAFB] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-[#E5E7EB] rounded-2xl p-6 text-center space-y-3">
            <div className="mx-auto h-11 w-11 rounded-2xl bg-red-50 text-red-700 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-base font-semibold text-[#111827]">Connection issue</h1>
            <p className="text-xs text-[#6B7280] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[42px] rounded-xl bg-[#1B4D3E] hover:bg-[#143B2F] text-white text-sm font-medium transition-colors"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
