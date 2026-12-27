import { useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import type { SecurityConfig } from '../utils/security';
import { authenticateWithBiometrics, verifyPin } from '../utils/security';

interface LockScreenProps {
  config: SecurityConfig;
  onUnlock: () => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function LockScreen({ config, onUnlock }: LockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);

  const canUseBiometrics = Boolean(config.biometricsEnabled && config.credentialId);

  const submitPin = async (candidate: string) => {
    setIsChecking(true);
    setError('');
    try {
      const ok = await verifyPin(candidate, config);
      if (ok) {
        setPin('');
        onUnlock();
      } else {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } finally {
      setIsChecking(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (isChecking || pin.length >= 4) return;
    setError('');
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (isChecking) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handleBiometricUnlock = async () => {
    if (!config.credentialId || isChecking) return;
    setError('');
    setIsChecking(true);
    try {
      const res = await authenticateWithBiometrics(config.credentialId);
      if (res.ok) {
        onUnlock();
      } else {
        setError(res.error ?? 'Biometric verification failed. Use your 4-digit PIN.');
      }
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-screen-title"
      className="fixed inset-0 z-50 bg-[#F9FAFB] overflow-y-auto overscroll-contain flex items-center justify-center p-4 pb-safe"
    >
      <div className="my-auto w-full max-w-sm bg-white border border-[#E5E7EB] rounded-3xl px-6 py-7 flex flex-col items-center">
        <div className="h-12 w-12 rounded-2xl bg-[#1B4D3E]/[0.08] text-[#1B4D3E] flex items-center justify-center mb-4">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>

        <h1
          id="lock-screen-title"
          className="text-lg font-semibold text-[#111827] tracking-tight"
        >
          DocuTrack Vault Locked
        </h1>
        <p className="text-xs text-[#6B7280] mt-1 text-center">
          Enter your 4-digit PIN to view your documents
        </p>

        {/* PIN dot indicators */}
        <div
          className="mt-6 flex items-center gap-4"
          aria-label={`${pin.length} of 4 digits entered`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full border transition-all duration-150 ${
                  filled
                    ? 'bg-[#1B4D3E] border-[#1B4D3E] scale-110'
                    : 'bg-white border-[#D1D5DB]'
                }`}
              />
            );
          })}
        </div>

        <div className="h-6 mt-3 flex items-center justify-center">
          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 text-center">
              {error}
            </p>
          )}
        </div>

        {/* Numeric keypad */}
        <div className="mt-2 grid grid-cols-3 gap-3 w-full max-w-[264px]">
          {DIGITS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              disabled={isChecking}
              aria-label={`Digit ${d}`}
              className="h-14 rounded-2xl bg-[#F9FAFB] hover:bg-[#F3F4F6] active:bg-[#E5E7EB] border border-[#E5E7EB] text-xl font-semibold text-[#111827] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E]/40"
            >
              {d}
            </button>
          ))}

          <div className="flex items-center justify-center">
            {canUseBiometrics && (
              <button
                type="button"
                onClick={() => void handleBiometricUnlock()}
                disabled={isChecking}
                aria-label="Unlock with biometrics"
                className="h-14 w-full rounded-2xl bg-[#1B4D3E]/[0.08] hover:bg-[#1B4D3E]/[0.14] text-[#1B4D3E] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E]/40"
              >
                <Fingerprint className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            disabled={isChecking}
            aria-label="Digit 0"
            className="h-14 rounded-2xl bg-[#F9FAFB] hover:bg-[#F3F4F6] active:bg-[#E5E7EB] border border-[#E5E7EB] text-xl font-semibold text-[#111827] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E]/40"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            disabled={isChecking || pin.length === 0}
            aria-label="Delete last digit"
            className="h-14 rounded-2xl bg-white hover:bg-[#F9FAFB] disabled:opacity-40 border border-[#E5E7EB] text-[#4B5563] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E]/40"
          >
            <Delete className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {canUseBiometrics && (
          <button
            type="button"
            onClick={() => void handleBiometricUnlock()}
            disabled={isChecking}
            className="mt-5 inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl text-xs font-medium text-[#1B4D3E] hover:bg-[#1B4D3E]/[0.06] transition-colors"
          >
            <Fingerprint className="h-4 w-4" aria-hidden="true" />
            <span>Unlock with Biometrics</span>
          </button>
        )}
      </div>
    </div>
  );
}
