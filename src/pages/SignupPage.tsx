import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout';
import { useSession } from '../context/SessionContext';
import { ApiClientError } from '../services/apiClient';
import type { StudentCourse, StudentSemester } from '../types/chat';

const COURSES: StudentCourse[] = ['BCA', 'BBA', 'MCA'];
const SEMESTERS: StudentSemester[] = [1, 2, 3, 4, 5, 6];

export function SignupPage() {
  const { isAuthenticated, loadingSession, signup } = useSession();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [course, setCourse] = useState<StudentCourse>('BCA');
  const [semester, setSemester] = useState<StudentSemester>(1);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loadingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#090D1A]">
        <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" aria-hidden="true" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/chat" replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanStudentId = studentId.trim().toUpperCase();

    if (cleanName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!/^[A-Z0-9][A-Z0-9/-]{2,31}$/.test(cleanStudentId)) {
      setError('Please enter a valid Student ID / USN (3–32 characters: letters, numbers, - or /).');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must include at least one letter and one number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        fullName: cleanName,
        email: cleanEmail,
        studentId: cleanStudentId,
        password,
        confirmPassword,
        course,
        semester,
      });
      navigate('/chat', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to create your account right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      maxWidth="lg"
      title="Create your account"
      subtitle="Join CampusGenie for course-specific academic guidance, study plans, and campus updates."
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
            htmlFor="signup-full-name"
            className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
          >
            Full name
          </label>
          <input
            id="signup-full-name"
            type="text"
            name="fullName"
            autoComplete="name"
            required
            maxLength={100}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Ananya Rao"
            disabled={submitting}
            className="cg-input mt-1.5"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-email"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Email address
            </label>
            <input
              id="signup-email"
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

          <div>
            <label
              htmlFor="signup-student-id"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Student ID / USN
            </label>
            <input
              id="signup-student-id"
              type="text"
              name="studentId"
              required
              maxLength={32}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="e.g. 1CG23BC001"
              disabled={submitting}
              className="cg-input mt-1.5 uppercase"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-course"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Course
            </label>
            <select
              id="signup-course"
              name="course"
              value={course}
              onChange={(e) => setCourse(e.target.value as StudentCourse)}
              disabled={submitting}
              className="cg-input mt-1.5"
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
              htmlFor="signup-semester"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Semester
            </label>
            <select
              id="signup-semester"
              name="semester"
              value={semester}
              onChange={(e) => setSemester(Number(e.target.value) as StudentSemester)}
              disabled={submitting}
              className="cg-input mt-1.5"
            >
              {SEMESTERS.map((sem) => (
                <option key={sem} value={sem}>
                  Semester {sem}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="signup-password"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="8+ characters"
                disabled={submitting}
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

          <div>
            <label
              htmlFor="signup-confirm-password"
              className="block text-sm font-medium text-slate-700 dark:text-[#E2E8F0]"
            >
              Confirm password
            </label>
            <div className="relative mt-1.5">
              <input
                id="signup-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                name="confirmPassword"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                disabled={submitting}
                className="cg-input pr-11"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                aria-pressed={showConfirmPassword}
                className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-white/[0.08] dark:hover:text-[#F8FAFC]"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-[#A1AABD]">
          Use at least 8 characters with one letter and one number. New registrations are assigned the <strong>Student</strong> role automatically.
        </p>

        <button
          type="submit"
          disabled={submitting}
          className="cg-primary-gradient inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-65"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Creating account...</span>
            </>
          ) : (
            <span>Create account</span>
          )}
        </button>
      </form>
    </AuthLayout>
  );
}
