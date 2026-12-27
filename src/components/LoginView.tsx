import { useEffect, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  canSubmitAuthForm,
  mapFirebaseAuthError,
  sanitizeDisplayName,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../utils/authValidation';
import { syncUserAccountProfile } from '../utils/userProfile';
import { TabSkeleton } from './TabSkeleton';

const AUTH_SKELETON_MS = 200;

type AuthMode = 'login' | 'signup' | 'forgot';

interface LoginViewProps {
  onAuthenticated: (info: { displayName?: string; email?: string; isNew?: boolean }) => void;
}

function GoogleGlyph() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function VaultHeroArtwork() {
  return (
    <svg
      viewBox="0 0 180 150"
      className="w-[104px] h-[86px] sm:w-[132px] sm:h-[110px] md:w-[144px] md:h-[120px] lg:w-[168px] lg:h-[140px] shrink-0 select-none"
      aria-hidden="true"
    >
      {/* Subtle tonal amber glow circles on walnut backdrop */}
      <circle cx="102" cy="76" r="56" fill="#D5851F" opacity="0.18" />
      <circle cx="102" cy="76" r="41" fill="#D5851F" opacity="0.24" />

      {/* Back card (amber smart transit card with warm white chip) */}
      <g transform="rotate(-12 90 80)">
        <rect x="44" y="42" width="84" height="54" rx="10" fill="#D5851F" />
        <rect x="54" y="54" width="16" height="12" rx="3" fill="#FAF6EE" />
        <rect x="54" y="74" width="42" height="5" rx="2.5" fill="#3D2818" opacity="0.38" />
        <rect x="54" y="83" width="26" height="4" rx="2" fill="#3D2818" opacity="0.26" />
      </g>

      {/* Front card (ID / Passport wallet card in warm white) */}
      <g transform="rotate(6 96 84)">
        <rect x="54" y="50" width="88" height="58" rx="11" fill="#FAF6EE" />
        <rect x="54" y="50" width="88" height="16" rx="11" fill="#F2E5D0" />
        <rect x="54" y="58" width="88" height="8" fill="#F2E5D0" />
        <circle cx="72" cy="83" r="10" fill="#E9C18A" />
        <rect x="88" y="76" width="38" height="5" rx="2.5" fill="#5A3E2B" opacity="0.88" />
        <rect x="88" y="85" width="28" height="4" rx="2" fill="#765B48" opacity="0.55" />
        <rect x="64" y="96" width="62" height="4" rx="2" fill="#D9CEC5" />
      </g>

      {/* Verified shield badge with amber glow highlight */}
      <g transform="translate(116 32)">
        <circle cx="18" cy="18" r="18" fill="#FAF6EE" />
        <circle cx="18" cy="18" r="14.5" fill="#D5851F" />
        <path
          d="M12.5 18.2l3.6 3.6 7.4-7.4"
          fill="none"
          stroke="#3D2818"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function LoginView({ onAuthenticated }: LoginViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);

  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isModeLoading, setIsModeLoading] = useState(false);
  const modeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (modeTimerRef.current !== null) {
        window.clearTimeout(modeTimerRef.current);
      }
    };
  }, []);

  const emailError = emailTouched || email.length > 0 ? validateEmail(email) : null;
  const passwordError =
    mode !== 'forgot' && (passwordTouched || password.length > 0)
      ? validatePassword(password)
      : null;
  const nameError = mode === 'signup' ? validateDisplayName(displayName) : null;

  const isFormValid = canSubmitAuthForm({
    mode,
    email,
    password,
    displayName,
  });

  const switchMode = (nextMode: AuthMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setAuthError('');
    setSuccessMessage('');
    if (modeTimerRef.current !== null) {
      window.clearTimeout(modeTimerRef.current);
    }
    setIsModeLoading(true);
    modeTimerRef.current = window.setTimeout(() => {
      setIsModeLoading(false);
      modeTimerRef.current = null;
    }, AUTH_SKELETON_MS);
  };

  const applyPersistence = async () => {
    await setPersistence(
      auth,
      keepSignedIn ? browserLocalPersistence : browserSessionPersistence
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailTouched(true);
    setPasswordTouched(true);
    setAuthError('');
    setSuccessMessage('');

    if (!isFormValid || isSubmitting || isGoogleLoading) return;

    setIsSubmitting(true);
    const trimmedEmail = email.trim();

    try {
      if (mode === 'forgot') {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setSuccessMessage(
          `Password reset link sent to ${trimmedEmail}. Check your inbox and spam folder.`
        );
        return;
      }

      await applyPersistence();

      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        const safeName = sanitizeDisplayName(displayName);
        if (safeName) {
          await updateProfile(credential.user, { displayName: safeName });
        }
        try {
          await sendEmailVerification(credential.user);
        } catch {
          // Non-fatal if verification mail cannot be sent immediately
        }
        await syncUserAccountProfile({
          user: credential.user,
          authProvider: 'password',
          keepSignedIn,
          preferredDisplayName: safeName,
        });
        onAuthenticated({
          displayName: safeName || undefined,
          email: credential.user.email ?? trimmedEmail,
          isNew: true,
        });
        return;
      }

      // Login
      const credential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      await syncUserAccountProfile({
        user: credential.user,
        authProvider: 'password',
        keepSignedIn,
      });
      onAuthenticated({
        displayName: credential.user.displayName ?? undefined,
        email: credential.user.email ?? trimmedEmail,
      });
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isSubmitting || isGoogleLoading) return;
    setAuthError('');
    setSuccessMessage('');
    setIsGoogleLoading(true);

    try {
      await applyPersistence();
      const credential = await signInWithPopup(auth, googleProvider);
      await syncUserAccountProfile({
        user: credential.user,
        authProvider: 'google',
        keepSignedIn,
      });
      onAuthenticated({
        displayName: credential.user.displayName ?? undefined,
        email: credential.user.email ?? undefined,
      });
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#F2E5D0] flex justify-center md:items-center md:p-5 lg:p-6 overflow-x-hidden">
      <div className="w-full max-w-md md:max-w-3xl lg:max-w-5xl min-h-dvh md:min-h-[500px] lg:min-h-[540px] bg-[#FAF6EE] sm:border-x md:border border-[#DFC7A4] md:rounded-3xl md:shadow-[0_24px_60px_-24px_rgba(90,62,43,0.22)] flex flex-col md:flex-row md:overflow-hidden">
        {/* Top curved walnut-brown hero on mobile; left showcase panel on tablet/desktop */}
        <div className="relative bg-[#5A3E2B] text-[#FAF6EE] pt-5 pb-9 sm:pt-7 sm:pb-11 md:p-7 lg:p-10 px-5 sm:px-6 md:w-[44%] lg:w-[46%] shrink-0 overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 md:flex-col md:items-start md:gap-4 lg:gap-5">
            <div className="min-w-0">
              <div className="text-[26px] sm:text-[28px] lg:text-[32px] font-bold tracking-tight leading-none">
                DocuTrack<span className="text-[#D5851F]">.</span>
              </div>
              <p className="mt-2 md:mt-3 text-[13px] md:text-[15px] lg:text-lg md:font-medium leading-snug text-[#F2E5D0] md:max-w-xs">
                Every card and ID,
                <br />
                right on time.
              </p>
              <p className="hidden md:block mt-2.5 text-xs lg:text-sm leading-relaxed text-[#F2E5D0]/82 max-w-xs">
                Keep passports, driving licences, metro smart cards, insurance policies, and student IDs organized with live expiry reminders and instant scan extraction.
              </p>
            </div>
            <div className="md:self-center md:my-1 lg:my-2">
              <VaultHeroArtwork />
            </div>
          </div>

          <div className="hidden md:block pt-4 border-t border-[#D5851F]/30 text-[11px] lg:text-xs text-[#F2E5D0]/85 space-y-1.5">
            <p className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D5851F] shrink-0" aria-hidden="true" />
              <span>Live 30-day, 7-day, and 1-day renewal reminders</span>
            </p>
            <p className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E9C18A] shrink-0" aria-hidden="true" />
              <span>Instant photo and PDF expiry date scanning</span>
            </p>
            <p className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D5851F] shrink-0" aria-hidden="true" />
              <span>Private local backup export and optional PIN lock</span>
            </p>
          </div>

          {/* Smooth concave wave curve transitioning into the warm white sheet on mobile only */}
          <svg
            viewBox="0 0 448 44"
            preserveAspectRatio="none"
            className="md:hidden absolute bottom-[-1px] left-0 right-0 w-full h-8 sm:h-10 block"
            aria-hidden="true"
          >
            <path d="M0,44 C115,0 333,0 448,44 L448,44 L0,44 Z" fill="#FAF6EE" />
          </svg>
        </div>

        {/* Warm white login / signup sheet */}
        <main
          key={`${mode}-${isModeLoading ? 'skeleton' : 'ready'}`}
          className="flex-1 min-w-0 px-5 sm:px-6 md:px-7 lg:px-10 pt-1 md:py-6 lg:py-8 pb-5 pb-safe flex flex-col md:justify-center view-enter-lift"
        >
          <div className="w-full md:max-w-sm md:mx-auto flex-1 md:flex-none flex flex-col">
          {isModeLoading ? (
            <TabSkeleton variant="auth" />
          ) : (
            <>
          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex items-center gap-1.5 self-start -ml-2 px-2 py-1.5 mb-2 rounded-lg text-xs font-medium text-[#765B48] hover:text-[#5A3E2B] hover:bg-[#F2E5D0]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Log In</span>
            </button>
          )}

          <h1 className="text-[24px] sm:text-[26px] lg:text-[28px] font-bold tracking-tight text-[#5A3E2B] leading-tight">
            {mode === 'login'
              ? 'Welcome Back'
              : mode === 'signup'
                ? 'Create Account'
                : 'Reset Password'}
          </h1>

          {mode === 'forgot' && (
            <p className="mt-1.5 text-xs text-[#765B48] leading-relaxed">
              Enter your account email and we will send you a link to reset your password.
            </p>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-3.5 sm:mt-4 space-y-2.5 sm:space-y-3">
            {mode === 'signup' && (
              <div>
                <div className="relative">
                  <User
                    className="h-[18px] w-[18px] text-[#8F5610] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Full name (optional)"
                    aria-label="Full name"
                    autoComplete="name"
                    className="w-full h-[46px] sm:h-[48px] pl-10 pr-4 rounded-2xl bg-[#FAF6EE] border border-[#DFC7A4] text-[14px] sm:text-[15px] text-[#5A3E2B] placeholder:text-[#765B48]/70 focus:outline-none focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25 transition-all"
                  />
                </div>
                {nameError && (
                  <p role="alert" className="mt-1.5 pl-1 text-xs font-medium text-[#8F5610]">
                    {nameError}
                  </p>
                )}
              </div>
            )}

            {/* Email input with live inline validation */}
            <div>
              <div className="relative">
                <Mail
                  className={`h-[18px] w-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
                    emailError ? 'text-[#D5851F]' : 'text-[#8F5610]'
                  }`}
                  aria-hidden="true"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  onBlur={() => setEmailTouched(true)}
                  placeholder="Email address"
                  aria-label="Email address"
                  aria-invalid={Boolean(emailError)}
                  autoComplete="email"
                  className={`w-full h-[46px] sm:h-[48px] pl-10 pr-4 rounded-2xl bg-[#FAF6EE] border text-[14px] sm:text-[15px] text-[#5A3E2B] placeholder:text-[#765B48]/70 focus:outline-none transition-all ${
                    emailError
                      ? 'border-[#D5851F] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25'
                      : 'border-[#DFC7A4] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25'
                  }`}
                />
              </div>
              {emailError && (
                <p role="alert" className="mt-1 pl-1 text-xs text-[#8F5610]">
                  {emailError}
                </p>
              )}
            </div>

            {/* Password input with show/hide eye toggle & live inline validation */}
            {mode !== 'forgot' && (
              <div>
                <div className="relative">
                  <Lock
                    className={`h-[18px] w-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
                      passwordError ? 'text-[#D5851F]' : 'text-[#8F5610]'
                    }`}
                    aria-hidden="true"
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (authError) setAuthError('');
                    }}
                    onBlur={() => setPasswordTouched(true)}
                    placeholder="Password"
                    aria-label="Password"
                    aria-invalid={Boolean(passwordError)}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className={`w-full h-[46px] sm:h-[48px] pl-10 pr-12 rounded-2xl bg-[#FAF6EE] border text-[14px] sm:text-[15px] text-[#5A3E2B] placeholder:text-[#765B48]/70 focus:outline-none transition-all ${
                      passwordError
                        ? 'border-[#D5851F] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25'
                        : 'border-[#DFC7A4] focus:border-[#D5851F] focus:ring-2 focus:ring-[#D5851F]/25'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-xl flex items-center justify-center text-[#765B48] hover:text-[#5A3E2B] hover:bg-[#F2E5D0]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {passwordError && (
                  <p role="alert" className="mt-1.5 pl-1 text-xs text-[#8F5610]">
                    {passwordError}
                  </p>
                )}
              </div>
            )}

            {/* Keep me signed in + Forgot Password row */}
            {mode !== 'forgot' && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={keepSignedIn}
                    aria-label="Keep me signed in"
                    onClick={() => setKeepSignedIn((prev) => !prev)}
                    className={`h-[18px] w-[18px] rounded-[5px] border flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F] ${
                      keepSignedIn
                        ? 'bg-[#5A3E2B] border-[#5A3E2B] text-[#FAF6EE]'
                        : 'bg-[#FAF6EE] border-[#DFC7A4]'
                    }`}
                  >
                    {keepSignedIn && <Check className="h-3 w-3 text-[#D5851F]" strokeWidth={3} aria-hidden="true" />}
                  </button>
                  <span className="text-[13px] font-medium text-[#5A3E2B]">
                    Keep me signed in
                  </span>
                </label>

                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[13px] font-semibold text-[#8F5610] hover:text-[#5A3E2B] hover:underline"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
            )}

            {/* Inline error or reset success banner */}
            {authError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-[#FBF1E3] border border-[#E9C18A] px-3.5 py-2.5 text-xs text-[#5A3E2B] leading-relaxed"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#D5851F]" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl bg-[#FBF1E3] border border-[#D5851F]/55 px-3.5 py-2.5 text-xs text-[#78460C] leading-relaxed"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#8F5610]" aria-hidden="true" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Primary pill CTA button */}
            <div className="pt-1">
              <button
                type="submit"
                disabled={!isFormValid || isSubmitting || isGoogleLoading}
                className={`w-full h-[46px] sm:h-[48px] rounded-full text-[14px] sm:text-[15px] font-semibold flex items-center justify-center gap-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#D5851F] ${
                  isFormValid && !isSubmitting && !isGoogleLoading
                    ? 'bg-[#5A3E2B] hover:bg-[#473021] text-[#FAF6EE] active:scale-[0.99]'
                    : 'bg-[#D5851F]/32 text-[#3D2818] cursor-not-allowed'
                }`}
              >
                {isSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#D5851F]" aria-hidden="true" />
                )}
                <span>
                  {mode === 'login'
                    ? 'Log In'
                    : mode === 'signup'
                      ? 'Sign Up'
                      : 'Send Reset Link'}
                </span>
              </button>
            </div>
          </form>

          {/* Divider + Real Google Sign-In */}
          {mode !== 'forgot' && (
            <div className="mt-3.5 sm:mt-4 space-y-2.5 sm:space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex-1 h-px bg-[#DFC7A4]" />
                <span className="text-xs font-medium text-[#765B48]">Or continue with</span>
                <span className="flex-1 h-px bg-[#DFC7A4]" />
              </div>

              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={isSubmitting || isGoogleLoading}
                className="w-full h-[46px] rounded-2xl border border-[#DFC7A4] bg-[#FAF6EE] hover:bg-[#F2E5D0] active:scale-[0.99] text-[14px] font-semibold text-[#5A3E2B] flex items-center justify-center gap-2.5 transition-all disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5851F]"
              >
                {isGoogleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#D5851F]" aria-hidden="true" />
                ) : (
                  <GoogleGlyph />
                )}
                <span>Continue with Google</span>
              </button>
            </div>
          )}

          {/* Footer toggle link */}
          <p className="mt-auto md:mt-0 pt-4 sm:pt-5 text-center text-[13px] text-[#765B48]">
            {mode === 'login' ? (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-semibold text-[#5A3E2B] underline decoration-[#D5851F] decoration-2 underline-offset-4 hover:text-[#8F5610]"
                >
                  Sign Up
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-[#5A3E2B] underline decoration-[#D5851F] decoration-2 underline-offset-4 hover:text-[#8F5610]"
                >
                  Log In
                </button>
              </>
            )}
          </p>
            </>
          )}
          </div>
        </main>
      </div>
    </div>
  );
}
