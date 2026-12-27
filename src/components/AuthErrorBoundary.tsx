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
        <div className="min-h-dvh bg-[#F2E5D0] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#FAF6EE] border border-[#DFC7A4] rounded-2xl p-6 text-center space-y-3">
            <div className="mx-auto h-11 w-11 rounded-2xl bg-[#FBF1E3] border border-[#E9C18A] text-[#D5851F] flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-base font-semibold text-[#5A3E2B]">Connection issue</h1>
            <p className="text-xs text-[#765B48] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[42px] rounded-xl bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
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
