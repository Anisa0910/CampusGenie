import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import {
  ApiClientError,
  fetchAdminAuthStatus,
  loginAdminAccount,
  loginAdminPassword,
  requestAdminAccount,
  setupAdminPassword,
} from '../services/apiClient';

type AdminLoginMode = 'super' | 'account' | 'request';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [mode, setMode] = useState<AdminLoginMode>('super');

  // Super Admin passcode
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Approved Admin email login
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Admin account request
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqDept, setReqDept] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [reqPassword, setReqPassword] = useState('');
  const [reqConfirmPassword, setReqConfirmPassword] = useState('');
  const [reqSuccess, setReqSuccess] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAdminAuthStatus()
      .then((res) => {
        if (!active) return;
        setNeedsSetup(res.needsSetup);
        if (res.authenticated) {
          navigate('/admin', { replace: true });
        }
      })
      .catch(() => {
        if (!active) return;
        setNeedsSetup(false);
      })
      .finally(() => {
        if (active) {
          setLoadingStatus(false);
        }
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  if (loadingStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#090D1A]">
        <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" aria-hidden="true" />
      </div>
    );
  }

  const handleSuperSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmed = passcode.trim();
    if (!trimmed) {
      setError('Please enter the administrator password.');
      return;
    }

    if (needsSetup) {
      if (trimmed.length < 8) {
        setError('Admin password must be at least 8 characters long.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (needsSetup) {
        await setupAdminPassword(trimmed);
      } else {
        await loginAdminPassword(trimmed);
      }
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Authentication failed. Please verify credentials.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccountLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!adminEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!adminPassword) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await loginAdminAccount({ email: adminEmail.trim(), password: adminPassword });
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Authentication failed. Please verify credentials.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setReqSuccess(null);

    if (reqName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!reqEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reqEmail.trim())) {
      setError('Please enter a valid institutional email address.');
      return;
    }
    if (reqDept.trim().length < 2) {
      setError('Please enter your department or designation.');
      return;
    }
    if (reqReason.trim().length < 10) {
      setError('Please explain why you need administrator access (at least 10 characters).');
      return;
    }
    if (reqPassword.length < 8 || !/[A-Za-z]/.test(reqPassword) || !/\d/.test(reqPassword)) {
      setError('Password must be at least 8 characters with one letter and one number.');
      return;
    }
    if (reqPassword !== reqConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestAdminAccount({
        fullName: reqName.trim(),
        email: reqEmail.trim(),
        department: reqDept.trim(),
        reason: reqReason.trim(),
        password: reqPassword,
        confirmPassword: reqConfirmPassword,
      });
      setReqSuccess(res.message);
      setReqName('');
      setReqEmail('');
      setReqDept('');
      setReqReason('');
      setReqPassword('');
      setReqConfirmPassword('');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to submit your administrator request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 text-slate-900 dark:bg-[#090D1A] dark:text-[#F8FAFC]">
      <header className="flex h-16 items-center justify-between px-6 sm:px-10">
        <Link to="/login" className="rounded-xl focus-visible:outline-2 focus-visible:outline-[#8B5CF6]">
          <BrandMark />
        </Link>
        <Link
          to="/login"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#10172A] dark:text-[#F8FAFC] dark:hover:bg-[#1B2640]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Student Login</span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-white/[0.08] dark:bg-[#10172A] dark:shadow-2xl">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:bg-[#8B5CF6]/15 dark:text-[#A78BFA]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
              {mode === 'request'
                ? 'Request Admin Account'
                : mode === 'account'
                  ? 'Approved Admin Login'
                  : needsSetup
                    ? 'Initialize Super Admin'
                    : 'Administrator Portal'}
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-[#A1AABD]">
              {mode === 'request'
                ? 'Request access for Super Admin approval before signing in.'
                : mode === 'account'
                  ? 'Sign in with your approved administrator email and password.'
                  : needsSetup
                    ? 'Create a secure master password for Super Admin access.'
                    : 'Enter the Super Admin master passcode to access full controls.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 text-[11px] font-semibold dark:border-white/[0.08] dark:bg-[#090D1A]">
            <button
              type="button"
              onClick={() => {
                setMode('super');
                setError(null);
                setReqSuccess(null);
              }}
              className={`rounded-lg py-1.5 transition-colors ${
                mode === 'super'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1B2640] dark:text-[#F8FAFC]'
                  : 'text-slate-600 dark:text-[#A1AABD]'
              }`}
            >
              Super Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('account');
                setError(null);
                setReqSuccess(null);
              }}
              className={`rounded-lg py-1.5 transition-colors ${
                mode === 'account'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1B2640] dark:text-[#F8FAFC]'
                  : 'text-slate-600 dark:text-[#A1AABD]'
              }`}
            >
              Admin Email
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('request');
                setError(null);
              }}
              className={`rounded-lg py-1.5 transition-colors ${
                mode === 'request'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1B2640] dark:text-[#F8FAFC]'
                  : 'text-slate-600 dark:text-[#A1AABD]'
              }`}
            >
              Request
            </button>
          </div>

          {error ? (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
              <p className="flex-1 leading-relaxed">{error}</p>
            </div>
          ) : null}

          {reqSuccess ? (
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="flex-1 leading-relaxed">{reqSuccess}</p>
            </div>
          ) : null}

          {mode === 'super' ? (
            <form onSubmit={(e) => void handleSuperSubmit(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-passcode"
                  className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]"
                >
                  {needsSetup ? 'Set Super Admin Master Password' : 'Super Admin Passcode'}
                </label>
                <div className="relative mt-1">
                  <input
                    id="admin-passcode"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={needsSetup ? 'At least 8 characters' : 'Enter admin passcode'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#8B5CF6]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {needsSetup ? (
                <div>
                  <label
                    htmlFor="admin-confirm-passcode"
                    className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]"
                  >
                    Confirm Super Admin Master Password
                  </label>
                  <input
                    id="admin-confirm-passcode"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Re-enter admin passcode"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#8B5CF6]"
                  />
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="cg-primary-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-md transition-all hover:opacity-95 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Authenticating...</span>
                  </>
                ) : (
                  <span>{needsSetup ? 'Initialize & Sign In' : 'Sign In as Super Admin'}</span>
                )}
              </button>
            </form>
          ) : mode === 'account' ? (
            <form onSubmit={(e) => void handleAccountLogin(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-account-email"
                  className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]"
                >
                  Administrator Email
                </label>
                <input
                  id="admin-account-email"
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@college.edu"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-account-password"
                  className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]"
                >
                  Password
                </label>
                <input
                  id="admin-account-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="cg-primary-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-md transition-all hover:opacity-95 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Sign In as Administrator</span>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleRequestSubmit(e)} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="admin-req-name" className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]">
                    Full Name
                  </label>
                  <input
                    id="admin-req-name"
                    type="text"
                    required
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}
                    placeholder="Prof. Kavita Nair"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#8B5CF6] focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-req-email" className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]">
                    Email Address
                  </label>
                  <input
                    id="admin-req-email"
                    type="email"
                    required
                    value={reqEmail}
                    onChange={(e) => setReqEmail(e.target.value)}
                    placeholder="admin@college.edu"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#8B5CF6] focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="admin-req-dept" className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]">
                  Department / Designation
                </label>
                <input
                  id="admin-req-dept"
                  type="text"
                  required
                  value={reqDept}
                  onChange={(e) => setReqDept(e.target.value)}
                  placeholder="Department of Computer Applications"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#8B5CF6] focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC]"
                />
              </div>
              <div>
                <label htmlFor="admin-req-reason" className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]">
                  Reason for Admin Access
                </label>
                <textarea
                  id="admin-req-reason"
                  rows={2}
                  required
                  maxLength={400}
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  placeholder="Briefly explain why you need admin privileges..."
                  className="mt-1 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#8B5CF6] focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="admin-req-password" className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]">
                    Password
                  </label>
                  <input
                    id="admin-req-password"
                    type="password"
                    required
                    value={reqPassword}
                    onChange={(e) => setReqPassword(e.target.value)}
                    placeholder="8+ chars, letter & number"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#8B5CF6] focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-req-confirm" className="block text-xs font-medium text-slate-700 dark:text-[#A1AABD]">
                    Confirm Password
                  </label>
                  <input
                    id="admin-req-confirm"
                    type="password"
                    required
                    value={reqConfirmPassword}
                    onChange={(e) => setReqConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#8B5CF6] focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="cg-primary-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-md transition-all hover:opacity-95 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Submit Request for Approval</span>
                )}
              </button>
            </form>
          )}

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">
            <p className="font-semibold">Restricted Administrator Area</p>
            <p className="mt-1 leading-relaxed">
              New administrator accounts cannot self-activate. Only an authorized Super Admin can approve or reject requests.
            </p>
          </div>
        </div>
      </main>

      <footer className="py-6 text-center text-xs text-slate-400 dark:text-[#64748B]">
        &copy; {new Date().getFullYear()} CampusGenie Academic System. All rights reserved.
      </footer>
    </div>
  );
}

