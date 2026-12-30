import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout';
import {
  ApiClientError,
  confirmPasswordReset,
  requestPasswordReset,
} from '../services/apiClient';

type Step = 'request' | 'reset' | 'done';

export function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleRequestReset = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await requestPasswordReset(trimmedEmail);
      setInfoMessage(result.message);
      setPreviewCode(result.previewVerificationCode ?? null);
      setPreviewNotice(result.previewNotice ?? null);
      setStep('reset');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to process your reset request right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!token.trim()) {
      setError('Please enter the verification code.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('New password must include at least one letter and one number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await confirmPasswordReset({
        email: email.trim(),
        token: token.trim(),
        newPassword,
        confirmPassword,
      });
      setInfoMessage(result.message);
      setStep('done');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reset your password. Please verify your code and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={
        step === 'request'
          ? 'Reset your password'
          : step === 'reset'
            ? 'Enter verification code'
            : 'Password updated'
      }
      subtitle={
        step === 'request'
          ? 'Enter your account email to receive a password reset verification code.'
          : step === 'reset'
            ? 'Use your verification code and choose a new secure password.'
            : 'Your password has been updated and previous sessions have been signed out.'
      }
      footer={
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-medium text-violet-700 underline-offset-4 hover:underline dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to login</span>
        </Link>
      }
    >
      {error ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {step === 'request' ? (
        <form onSubmit={(e) => void handleRequestReset(e)} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="forgot-email"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Email address
            </label>
            <input
              id="forgot-email"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@college.edu"
              disabled={submitting}
              className="cg-input mt-1.5"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="cg-primary-gradient inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-65"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Sending code...</span>
              </>
            ) : (
              <span>Send verification code</span>
            )}
          </button>
        </form>
      ) : null}

      {step === 'reset' ? (
        <form onSubmit={(e) => void handleConfirmReset(e)} noValidate className="space-y-4">
          {infoMessage ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs leading-relaxed text-blue-900 dark:border-[#3B82F6]/30 dark:bg-[#3B82F6]/10 dark:text-[#DBEAFE]">
              <p>{infoMessage}</p>
              {previewCode ? (
                <div className="mt-2.5 rounded-lg border border-blue-200 bg-white px-3 py-2 dark:border-white/[0.1] dark:bg-[#10172A]">
                  <p className="text-[11px] font-medium text-slate-600 dark:text-[#A1AABD]">
                    {previewNotice || 'Preview verification code (email delivery not configured):'}
                  </p>
                  <p className="mt-0.5 select-all font-mono text-sm font-semibold tracking-wider text-slate-900 dark:text-[#F8FAFC]">
                    {previewCode}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="reset-token"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Verification code
            </label>
            <input
              id="reset-token"
              type="text"
              autoComplete="one-time-code"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Enter your 12-character code"
              disabled={submitting}
              className="cg-input mt-1.5 font-mono placeholder:font-sans"
            />
          </div>

          <div>
            <label
              htmlFor="reset-new-password"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              New password
            </label>
            <div className="relative mt-1.5">
              <input
                id="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                disabled={submitting}
                className="cg-input pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-[#A1AABD] dark:hover:bg-white/[0.08] dark:hover:text-[#F8FAFC]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A1AABD]">
              Use 8+ characters with at least one letter and one number.
            </p>
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Confirm new password
            </label>
            <input
              id="reset-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
              disabled={submitting}
              className="cg-input mt-1.5"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="cg-primary-gradient inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-65"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Updating password...</span>
              </>
            ) : (
              <span>Reset password</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setStep('request');
              setError(null);
            }}
            className="w-full text-center text-xs font-medium text-slate-500 transition-colors hover:text-slate-800 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
          >
            Use a different email address
          </button>
        </form>
      ) : null}

      {step === 'done' ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/45 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-[#CBD5E1]">
            {infoMessage || 'Your password has been reset. You can now sign in with your new password.'}
          </p>
          <Link
            to="/login"
            className="cg-primary-gradient inline-flex min-h-[46px] w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
          >
            Go to login
          </Link>
        </div>
      ) : null}
    </AuthLayout>
  );
}
