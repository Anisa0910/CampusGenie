import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  Code2,
  Cpu,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout';
import { useSession } from '../context/SessionContext';
import {
  ApiClientError,
  fetchDemoAccounts,
  loginAdminAccount,
  loginAdminDemo,
  requestAdminAccount,
  type DemoAccountOption,
} from '../services/apiClient';
import type { StudentCourse, StudentSemester } from '../types/chat';

interface RedirectState {
  from?: { pathname?: string; search?: string };
}

type PortalRole = 'student' | 'admin';
type StudentMode = 'login' | 'register';
type AdminMode = 'login' | 'request';

const COURSES: StudentCourse[] = ['BCA', 'BBA', 'MCA'];
const SEMESTERS: StudentSemester[] = [1, 2, 3, 4, 5, 6];
const STUDENT_ID_REGEX = /^[A-Z0-9][A-Z0-9/-]{2,31}$/;

function resolvePostLoginPath(state: RedirectState | null): string {
  const candidate = state?.from?.pathname;
  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) {
    return '/chat';
  }
  if (
    candidate === '/login' ||
    candidate === '/signup' ||
    candidate === '/forgot-password'
  ) {
    return '/chat';
  }
  return `${candidate}${state?.from?.search ?? ''}`;
}

function getCourseVisual(course: DemoAccountOption['course']) {
  switch (course) {
    case 'BCA':
      return {
        Icon: Code2,
        accentClass: 'bg-blue-500/12 text-blue-600 dark:bg-[#3B82F6]/15 dark:text-[#60A5FA]',
      };
    case 'BBA':
      return {
        Icon: Briefcase,
        accentClass: 'bg-violet-500/12 text-violet-600 dark:bg-[#8B5CF6]/15 dark:text-[#A78BFA]',
      };
    case 'MCA':
      return {
        Icon: Cpu,
        accentClass: 'bg-indigo-500/12 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300',
      };
  }
}

export function LoginPage() {
  const { isAuthenticated, loadingSession, login, demoLogin, signup } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  // Portal & mode toggles (all hooks strictly above early returns)
  const [portalRole, setPortalRole] = useState<PortalRole>('student');
  const [studentMode, setStudentMode] = useState<StudentMode>('login');
  const [adminMode, setAdminMode] = useState<AdminMode>('login');

  // Student login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Student registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regStudentId, setRegStudentId] = useState('');
  const [regCourse, setRegCourse] = useState<StudentCourse>('BCA');
  const [regSemester, setRegSemester] = useState<StudentSemester>(1);
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Admin email login state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Admin account request state
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqDept, setReqDept] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [reqPassword, setReqPassword] = useState('');
  const [reqConfirmPassword, setReqConfirmPassword] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqSuccess, setReqSuccess] = useState<string | null>(null);

  // Demo state
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountOption[]>([]);
  const [selectedDemoId, setSelectedDemoId] = useState('');
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [adminDemoSubmitting, setAdminDemoSubmitting] = useState(false);
  const [adminDemoError, setAdminDemoError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchDemoAccounts()
      .then((res) => {
        if (!active) return;
        setDemoEnabled(res.enabled && res.accounts.length > 0);
        setDemoAccounts(res.accounts);
        if (res.accounts.length > 0) {
          setSelectedDemoId(res.accounts[0].id);
        }
      })
      .catch(() => {
        if (!active) return;
        setDemoEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loadingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#090D1A]">
        <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" aria-hidden="true" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={resolvePostLoginPath(location.state as RedirectState | null)} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await login({
        email: trimmedEmail,
        password,
        rememberMe,
      });
      navigate(resolvePostLoginPath(location.state as RedirectState | null), { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sign in right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStudentRegister = async (event: FormEvent) => {
    event.preventDefault();
    setRegError(null);

    const cleanName = regName.trim();
    const cleanEmail = regEmail.trim();
    const cleanUsn = regStudentId.trim().toUpperCase();

    if (cleanName.length < 2) {
      setRegError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRegError('Please enter a valid email address.');
      return;
    }
    if (!STUDENT_ID_REGEX.test(cleanUsn)) {
      setRegError('Please enter a valid Student ID / USN (3–32 characters: letters, numbers, - or /).');
      return;
    }
    if (regPassword.length < 8 || !/[A-Za-z]/.test(regPassword) || !/\d/.test(regPassword)) {
      setRegError('Password must be at least 8 characters with one letter and one number.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setRegError('Password and confirm password do not match.');
      return;
    }

    setRegSubmitting(true);
    try {
      await signup({
        fullName: cleanName,
        email: cleanEmail,
        studentId: cleanUsn,
        password: regPassword,
        confirmPassword: regConfirmPassword,
        course: regCourse,
        semester: regSemester,
      });
      navigate(resolvePostLoginPath(location.state as RedirectState | null), { replace: true });
    } catch (err) {
      setRegError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to create your account right now. Please try again.',
      );
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleAdminEmailLogin = async (event: FormEvent) => {
    event.preventDefault();
    setAdminError(null);

    const cleanEmail = adminEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAdminError('Please enter a valid administrator email address.');
      return;
    }
    if (!adminPassword) {
      setAdminError('Please enter your password.');
      return;
    }

    setAdminSubmitting(true);
    try {
      await loginAdminAccount({ email: cleanEmail, password: adminPassword });
      navigate('/admin', { replace: true });
    } catch (err) {
      setAdminError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sign in to the administrator portal.',
      );
    } finally {
      setAdminSubmitting(false);
    }
  };

  const handleAdminRequestSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setReqError(null);
    setReqSuccess(null);

    const cleanName = reqName.trim();
    const cleanEmail = reqEmail.trim();
    const cleanDept = reqDept.trim();
    const cleanReason = reqReason.trim();

    if (cleanName.length < 2) {
      setReqError('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setReqError('Please enter a valid work email address.');
      return;
    }
    if (cleanDept.length < 2) {
      setReqError('Please enter your department or designation.');
      return;
    }
    if (cleanReason.length < 10) {
      setReqError('Please provide a brief reason for admin access (at least 10 characters).');
      return;
    }
    if (reqPassword.length < 8 || !/[A-Za-z]/.test(reqPassword) || !/\d/.test(reqPassword)) {
      setReqError('Password must be at least 8 characters with one letter and one number.');
      return;
    }
    if (reqPassword !== reqConfirmPassword) {
      setReqError('Password and confirm password do not match.');
      return;
    }

    setReqSubmitting(true);
    try {
      const res = await requestAdminAccount({
        fullName: cleanName,
        email: cleanEmail,
        department: cleanDept,
        reason: cleanReason,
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
      setReqError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to submit administrator request right now.',
      );
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setDemoError(null);
    if (!selectedDemoId) {
      setDemoError('Please select a demo student profile.');
      return;
    }

    setDemoSubmitting(true);
    try {
      await demoLogin(selectedDemoId);
      navigate(resolvePostLoginPath(location.state as RedirectState | null), { replace: true });
    } catch (err) {
      setDemoError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to start demo session right now. Please try again.',
      );
    } finally {
      setDemoSubmitting(false);
    }
  };

  const handleAdminDemoLogin = async () => {
    setAdminDemoError(null);
    setAdminDemoSubmitting(true);
    try {
      await loginAdminDemo();
      navigate('/admin', { replace: true });
    } catch (err) {
      setAdminDemoError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to start demo admin session right now.',
      );
    } finally {
      setAdminDemoSubmitting(false);
    }
  };

  const isBusy =
    submitting ||
    regSubmitting ||
    adminSubmitting ||
    reqSubmitting ||
    demoSubmitting ||
    adminDemoSubmitting;
  const selectedAccount = demoAccounts.find((a) => a.id === selectedDemoId);

  const demoSection =
    demoEnabled && demoAccounts.length > 0 ? (
      <section
        aria-labelledby="demo-login-heading"
        className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-slate-100/70 p-6 sm:p-7 dark:border-white/[0.08] dark:bg-[#10172A] dark:shadow-[0_14px_38px_rgba(0,0,0,0.28)]"
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-violet-500/35 bg-white p-4 shadow-sm dark:border-[#8B5CF6]/40 dark:bg-[#151E33]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                  Explore Admin Demo
                </h3>
              </div>
              <span className="text-[10px] font-semibold tracking-wider text-violet-700 dark:text-[#A78BFA]">
                ADMIN
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A1AABD]">
              Preview the Admin Dashboard and manage academic resources with a ready-to-use demo administrator.
            </p>
            {adminDemoError ? (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">{adminDemoError}</p>
            ) : null}
            <button
              type="button"
              onClick={() => void handleAdminDemoLogin()}
              disabled={isBusy}
              className="cg-primary-gradient mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:opacity-95 disabled:opacity-50"
            >
              {adminDemoSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Starting Admin Demo...</span>
                </>
              ) : (
                <>
                  <span>Login as Demo Admin</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          </div>

          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-4 dark:border-white/[0.08]">
              <div>
                <h2
                  id="demo-login-heading"
                  className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]"
                >
                  Explore CampusGenie Demo
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A1AABD]">
                  Preview course-aware answers, timetables, and notices with a ready-to-use student profile.
                </p>
              </div>
              <span className="text-[11px] font-semibold tracking-wider text-violet-700 dark:text-[#A78BFA]">
                DEMO
              </span>
            </div>

            {demoError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{demoError}</span>
              </div>
            ) : null}

            <div
              role="radiogroup"
              aria-label="Demo student profiles"
              className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
            >
              {demoAccounts.map((account) => {
                const isSelected = account.id === selectedDemoId;
                const { Icon, accentClass } = getCourseVisual(account.course);
                return (
                  <button
                    key={account.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isBusy}
                    onClick={() => {
                      setSelectedDemoId(account.id);
                      setDemoError(null);
                    }}
                    className={`group flex min-h-[68px] items-center gap-3 rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-60 ${
                      isSelected
                        ? 'border-violet-500 bg-white shadow-sm dark:border-[#8B5CF6] dark:bg-[#1B2640]'
                        : 'border-slate-200 bg-white/80 hover:border-slate-300 hover:bg-white dark:border-white/[0.07] dark:bg-[#151E33] dark:hover:border-white/[0.16] dark:hover:bg-[#1B2640]/80'
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accentClass}`}
                      aria-hidden="true"
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
                        {account.fullName}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-[#A1AABD]">
                        {account.course} · Semester {account.semester}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        isSelected
                          ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#8B5CF6]'
                          : 'border-slate-300 dark:border-white/20'
                      }`}
                    >
                      {isSelected ? <Check className="h-3 w-3" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-3 border-t border-slate-200 pt-5 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => void handleDemoLogin()}
            disabled={isBusy || !selectedDemoId}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-violet-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-all duration-150 hover:border-violet-500 hover:bg-violet-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#8B5CF6]/45 dark:bg-[#1B2640] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6] dark:hover:bg-[#8B5CF6]/20"
          >
            {demoSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Starting demo session...</span>
              </>
            ) : (
              <>
                <span>
                  Login as {selectedAccount ? selectedAccount.fullName : 'Demo Student'}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </>
            )}
          </button>
          <p className="text-center text-xs text-slate-500 dark:text-[#A1AABD]/80">
            Demo sessions are isolated and include sample BCA, BBA &amp; MCA data.
          </p>
        </div>
      </section>
    ) : undefined;

  const pageTitle =
    portalRole === 'student'
      ? studentMode === 'login'
        ? 'Welcome Back'
        : 'Create New Account'
      : adminMode === 'login'
        ? 'Administrator Sign In'
        : 'Request Admin Account';

  const pageSubtitle =
    portalRole === 'student'
      ? studentMode === 'login'
        ? 'Sign in to CampusGenie to access your academic assistant, study plans, and saved conversations.'
        : 'Register with your Student ID / USN to create a student account for CampusGenie.'
      : adminMode === 'login'
        ? 'Sign in with an approved administrator account or use the Super Admin passcode portal.'
        : 'Submit a request for administrator privileges. A Super Admin must approve your request before login is enabled.';

  return (
    <AuthLayout
      title={pageTitle}
      subtitle={pageSubtitle}
      footer={
        <div className="space-y-1.5">
          {portalRole === 'student' ? (
            <p>
              {studentMode === 'login' ? (
                <>
                  New to CampusGenie?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setStudentMode('register');
                      setError(null);
                    }}
                    className="font-semibold text-violet-700 underline-offset-4 hover:underline dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
                  >
                    Create New Account
                  </button>
                </>
              ) : (
                <>
                  Already have a student account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setStudentMode('login');
                      setRegError(null);
                    }}
                    className="font-semibold text-violet-700 underline-offset-4 hover:underline dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
                  >
                    Back to Login
                  </button>
                </>
              )}
            </p>
          ) : null}
          <p>
            <Link
              to="/admin/login"
              className="text-xs text-slate-500 underline-offset-4 hover:underline dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
            >
              Super Admin Passcode Portal &rarr;
            </Link>
          </p>
        </div>
      }
      sidePanel={demoSection}
    >
      {/* Role Switcher */}
      <div
        role="tablist"
        aria-label="Account portal selection"
        className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.08] dark:bg-[#090D1A]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={portalRole === 'student'}
          onClick={() => setPortalRole('student')}
          className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
            portalRole === 'student'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1B2640] dark:text-[#F8FAFC]'
              : 'text-slate-600 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
          }`}
        >
          Student Portal
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={portalRole === 'admin'}
          onClick={() => setPortalRole('admin')}
          className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
            portalRole === 'admin'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1B2640] dark:text-[#F8FAFC]'
              : 'text-slate-600 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
          }`}
        >
          Admin Portal
        </button>
      </div>

      {/* STUDENT PORTAL */}
      {portalRole === 'student' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-white/[0.08]">
            <div className="flex gap-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStudentMode('login')}
                className={`border-b-2 pb-1.5 transition-colors ${
                  studentMode === 'login'
                    ? 'border-violet-600 text-violet-700 dark:border-[#8B5CF6] dark:text-[#A78BFA]'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Student Login
              </button>
              <button
                type="button"
                onClick={() => setStudentMode('register')}
                className={`inline-flex items-center gap-1 border-b-2 pb-1.5 transition-colors ${
                  studentMode === 'register'
                    ? 'border-violet-600 text-violet-700 dark:border-[#8B5CF6] dark:text-[#A78BFA]'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create New Account</span>
              </button>
            </div>
          </div>

          {studentMode === 'login' ? (
            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="login-email"
                  className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
                >
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@college.edu"
                  disabled={isBusy}
                  className="cg-input mt-1.5"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-blue-700 underline-offset-4 hover:underline dark:text-[#60A5FA] dark:hover:text-[#93C5FD]"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    disabled={isBusy}
                    className="cg-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-white/[0.08] dark:hover:text-[#F8FAFC]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-0.5">
                <input
                  id="login-remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={isBusy}
                  className="h-4 w-4 rounded border-slate-300 accent-[#8B5CF6] focus:ring-[#8B5CF6] dark:border-white/20 dark:bg-[#10172A]"
                />
                <label
                  htmlFor="login-remember-me"
                  className="text-sm text-slate-700 select-none dark:text-[#A1AABD]"
                >
                  Remember me for 30 days
                </label>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="cg-primary-gradient inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Log in</span>
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setStudentMode('register');
                  setError(null);
                }}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:border-violet-400 hover:bg-violet-50 disabled:opacity-60 dark:border-white/[0.12] dark:bg-[#151E33] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6]/60 dark:hover:bg-[#1B2640]"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Create New Account</span>
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleStudentRegister(e)} noValidate className="space-y-3.5">
              {regError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{regError}</span>
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="reg-full-name"
                  className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]"
                >
                  Full Name
                </label>
                <input
                  id="reg-full-name"
                  type="text"
                  required
                  maxLength={80}
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Ananya Rao"
                  disabled={isBusy}
                  className="cg-input mt-1"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]"
                  >
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="student@college.edu"
                    disabled={isBusy}
                    className="cg-input mt-1"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-student-id"
                    className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]"
                  >
                    Student ID / USN
                  </label>
                  <input
                    id="reg-student-id"
                    type="text"
                    required
                    maxLength={32}
                    value={regStudentId}
                    onChange={(e) => setRegStudentId(e.target.value)}
                    placeholder="e.g. 1CG23BC001"
                    disabled={isBusy}
                    className="cg-input mt-1 uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-course"
                    className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]"
                  >
                    Course
                  </label>
                  <select
                    id="reg-course"
                    value={regCourse}
                    onChange={(e) => setRegCourse(e.target.value as StudentCourse)}
                    disabled={isBusy}
                    className="cg-input mt-1"
                  >
                    {COURSES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="reg-semester"
                    className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]"
                  >
                    Semester
                  </label>
                  <select
                    id="reg-semester"
                    value={regSemester}
                    onChange={(e) => setRegSemester(Number(e.target.value) as StudentSemester)}
                    disabled={isBusy}
                    className="cg-input mt-1"
                  >
                    {SEMESTERS.map((sem) => (
                      <option key={sem} value={sem}>
                        Semester {sem}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]"
                  >
                    Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="reg-password"
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="8+ chars, letter & number"
                      disabled={isBusy}
                      className="cg-input pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
                    >
                      {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="reg-confirm-password"
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    disabled={isBusy}
                    className="cg-input mt-1"
                  />
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-[#A1AABD]">
                New accounts are automatically assigned the <strong>Student</strong> role. Need admin access? Switch to the Admin Portal tab.
              </p>

              <button
                type="submit"
                disabled={isBusy}
                className="cg-primary-gradient inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-65"
              >
                {regSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Creating account...</span>
                  </>
                ) : (
                  <span>Create Student Account</span>
                )}
              </button>
            </form>
          )}
        </div>
      ) : (
        /* ADMIN PORTAL */
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-white/[0.08]">
            <div className="flex gap-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAdminMode('login');
                  setReqError(null);
                  setReqSuccess(null);
                }}
                className={`border-b-2 pb-1.5 transition-colors ${
                  adminMode === 'login'
                    ? 'border-violet-600 text-violet-700 dark:border-[#8B5CF6] dark:text-[#A78BFA]'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Admin Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminMode('request');
                  setAdminError(null);
                }}
                className={`border-b-2 pb-1.5 transition-colors ${
                  adminMode === 'request'
                    ? 'border-violet-600 text-violet-700 dark:border-[#8B5CF6] dark:text-[#A78BFA]'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Request Admin Account
              </button>
            </div>
          </div>

          {adminMode === 'login' ? (
            <form onSubmit={(e) => void handleAdminEmailLogin(e)} noValidate className="space-y-4">
              {adminError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{adminError}</span>
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="admin-email-login"
                  className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
                >
                  Administrator Email
                </label>
                <input
                  id="admin-email-login"
                  type="email"
                  autoComplete="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="faculty.admin@college.edu"
                  disabled={isBusy}
                  className="cg-input mt-1.5"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password-login"
                  className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="admin-password-login"
                    type={showAdminPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    disabled={isBusy}
                    className="cg-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((prev) => !prev)}
                    aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
                  >
                    {showAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="cg-primary-gradient inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-65"
              >
                {adminSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <span>Sign In as Admin</span>
                )}
              </button>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">
                Only Super Admin–approved accounts can sign in here. For Super Admin master passcode access, use the{' '}
                <Link to="/admin/login" className="font-semibold underline underline-offset-2">
                  Super Admin Portal
                </Link>
                .
              </div>
            </form>
          ) : (
            <form onSubmit={(e) => void handleAdminRequestSubmit(e)} noValidate className="space-y-3">
              {reqError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{reqError}</span>
                </div>
              ) : null}

              {reqSuccess ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{reqSuccess}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="req-name" className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]">
                    Full Name
                  </label>
                  <input
                    id="req-name"
                    type="text"
                    required
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}
                    placeholder="Prof. Kavita Nair"
                    disabled={isBusy}
                    className="cg-input mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="req-email" className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]">
                    Institutional Email
                  </label>
                  <input
                    id="req-email"
                    type="email"
                    required
                    value={reqEmail}
                    onChange={(e) => setReqEmail(e.target.value)}
                    placeholder="admin@college.edu"
                    disabled={isBusy}
                    className="cg-input mt-1"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="req-dept" className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]">
                  Department / Designation
                </label>
                <input
                  id="req-dept"
                  type="text"
                  required
                  value={reqDept}
                  onChange={(e) => setReqDept(e.target.value)}
                  placeholder="e.g. Department of Computer Applications"
                  disabled={isBusy}
                  className="cg-input mt-1"
                />
              </div>

              <div>
                <label htmlFor="req-reason" className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]">
                  Reason for Access
                </label>
                <textarea
                  id="req-reason"
                  rows={2}
                  required
                  maxLength={400}
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  placeholder="Briefly explain why you need administrator access..."
                  disabled={isBusy}
                  className="cg-input mt-1 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="req-password" className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]">
                    Password
                  </label>
                  <input
                    id="req-password"
                    type="password"
                    required
                    value={reqPassword}
                    onChange={(e) => setReqPassword(e.target.value)}
                    placeholder="8+ chars, letter & number"
                    disabled={isBusy}
                    className="cg-input mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="req-confirm-password" className="block text-xs font-medium text-slate-700 dark:text-[#E2E8F0]">
                    Confirm Password
                  </label>
                  <input
                    id="req-confirm-password"
                    type="password"
                    required
                    value={reqConfirmPassword}
                    onChange={(e) => setReqConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    disabled={isBusy}
                    className="cg-input mt-1"
                  />
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-[#A1AABD]">
                Submitting this request does <strong>not</strong> grant immediate access. Your account stays pending until reviewed by an authorized Super Admin.
              </p>

              <button
                type="submit"
                disabled={isBusy}
                className="cg-primary-gradient inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-65"
              >
                {reqSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <span>Submit Admin Account Request</span>
                )}
              </button>
            </form>
          )}
        </div>
      )}
    </AuthLayout>
  );
}

