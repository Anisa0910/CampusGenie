import { AppError } from '../middleware/errorHandler.ts';
import type { StudentCourse, StudentSemester } from '../models/types.ts';

export const ALLOWED_COURSES: readonly StudentCourse[] = ['BCA', 'BBA', 'MCA'] as const;
export const ALLOWED_SEMESTERS: readonly StudentSemester[] = [1, 2, 3, 4, 5, 6] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const STUDENT_ID_REGEX = /^[A-Z0-9][A-Z0-9/-]{2,31}$/;
const HAS_LETTER_REGEX = /[A-Za-z]/;
const HAS_NUMBER_REGEX = /[0-9]/;

export interface ValidatedSignupInput {
  fullName: string;
  email: string;
  studentId: string;
  password: string;
  course: StudentCourse;
  semester: StudentSemester;
}

export interface ValidatedAdminRequestInput {
  fullName: string;
  email: string;
  department: string;
  reason: string;
  password: string;
}

export interface ValidatedAdminEmailLoginInput {
  email: string;
  password: string;
}

export interface ValidatedLoginInput {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface ValidatedResetPasswordInput {
  email: string;
  token: string;
  newPassword: string;
}

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AppError('Please enter a valid email address.', 400, 'INVALID_EMAIL');
  }
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 160 || !EMAIL_REGEX.test(email)) {
    throw new AppError('Please enter a valid email address.', 400, 'INVALID_EMAIL');
  }
  return email;
}

function validatePasswordStrength(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AppError('Password must be a string.', 400, 'INVALID_PASSWORD');
  }
  if (raw.length < 8) {
    throw new AppError('Password must be at least 8 characters long.', 400, 'WEAK_PASSWORD');
  }
  if (raw.length > 128) {
    throw new AppError('Password cannot exceed 128 characters.', 400, 'INVALID_PASSWORD');
  }
  if (!HAS_LETTER_REGEX.test(raw) || !HAS_NUMBER_REGEX.test(raw)) {
    throw new AppError(
      'Password must include at least one letter and one number.',
      400,
      'WEAK_PASSWORD',
    );
  }
  return raw;
}

export function validateSignupInput(body: unknown): ValidatedSignupInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid signup payload.', 400, 'INVALID_REQUEST');
  }
  const record = body as Record<string, unknown>;

  const rawName = typeof record.fullName === 'string' ? record.fullName : '';
  const fullName = rawName
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (fullName.length < 2 || fullName.length > 80) {
    throw new AppError('Full name must be between 2 and 80 characters.', 400, 'INVALID_NAME');
  }

  const email = normalizeEmail(record.email);

  const rawStudentId = typeof record.studentId === 'string' ? record.studentId : '';
  const studentId = rawStudentId
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .toUpperCase();
  if (!STUDENT_ID_REGEX.test(studentId)) {
    throw new AppError(
      'Please enter a valid Student ID / USN (3–32 characters: letters, numbers, - or /).',
      400,
      'INVALID_STUDENT_ID',
    );
  }

  const password = validatePasswordStrength(record.password);

  if (typeof record.confirmPassword !== 'string' || record.confirmPassword !== password) {
    throw new AppError('Password and confirm password do not match.', 400, 'PASSWORD_MISMATCH');
  }

  const rawCourse = typeof record.course === 'string' ? record.course.trim().toUpperCase() : '';
  if (!ALLOWED_COURSES.includes(rawCourse as StudentCourse)) {
    throw new AppError('Please select a valid course (BCA, BBA, or MCA).', 400, 'INVALID_COURSE');
  }

  const parsedSemester = Number(record.semester);
  if (!Number.isInteger(parsedSemester) || !ALLOWED_SEMESTERS.includes(parsedSemester as StudentSemester)) {
    throw new AppError('Please select a valid semester (1 to 6).', 400, 'INVALID_SEMESTER');
  }

  // Note: any client-supplied role field is intentionally ignored.
  return {
    fullName,
    email,
    studentId,
    password,
    course: rawCourse as StudentCourse,
    semester: parsedSemester as StudentSemester,
  };
}

export function validateLoginInput(body: unknown): ValidatedLoginInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid login payload.', 400, 'INVALID_REQUEST');
  }
  const record = body as Record<string, unknown>;

  const email = normalizeEmail(record.email);
  if (typeof record.password !== 'string' || record.password.length === 0 || record.password.length > 128) {
    throw new AppError('Please enter your password.', 400, 'INVALID_PASSWORD');
  }

  return {
    email,
    password: record.password,
    rememberMe: record.rememberMe === true,
  };
}

export function validateForgotPasswordInput(body: unknown): { email: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid request payload.', 400, 'INVALID_REQUEST');
  }
  const record = body as Record<string, unknown>;
  return { email: normalizeEmail(record.email) };
}

export function validateResetPasswordInput(body: unknown): ValidatedResetPasswordInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid password reset payload.', 400, 'INVALID_REQUEST');
  }
  const record = body as Record<string, unknown>;

  const email = normalizeEmail(record.email);
  const rawToken = typeof record.token === 'string' ? record.token.trim() : '';
  if (rawToken.length < 6 || rawToken.length > 128) {
    throw new AppError('Please enter a valid verification code.', 400, 'INVALID_RESET_TOKEN');
  }

  const newPassword = validatePasswordStrength(record.newPassword);
  if (typeof record.confirmPassword !== 'string' || record.confirmPassword !== newPassword) {
    throw new AppError('New password and confirm password do not match.', 400, 'PASSWORD_MISMATCH');
  }

  return { email, token: rawToken, newPassword };
}

export function validateDemoLoginInput(body: unknown): { profileId?: string; email?: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid demo login request.', 400, 'INVALID_REQUEST');
  }
  const record = body as Record<string, unknown>;

  if (typeof record.email === 'string' && record.email.trim().length > 0) {
    return { email: normalizeEmail(record.email) };
  }

  if (typeof record.profileId === 'string') {
    const profileId = record.profileId.trim();
    if (/^demo_[a-z0-9_]{3,40}$/.test(profileId)) {
      return { profileId };
    }
  }

  throw new AppError(
    'Please select a valid demo student profile or provide an email address.',
    400,
    'INVALID_DEMO_PROFILE',
  );
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateAdminRequestInput(body: unknown): ValidatedAdminRequestInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid administrator request payload.', 400, 'INVALID_REQUEST');
  }
  const record = body as Record<string, unknown>;

  const fullName = sanitizeText(record.fullName, 80);
  if (fullName.length < 2) {
    throw new AppError('Full name must be between 2 and 80 characters.', 400, 'INVALID_NAME');
  }

  const email = normalizeEmail(record.email);
  const department = sanitizeText(record.department, 80);
  if (department.length < 2) {
    throw new AppError('Please enter your department or designation.', 400, 'INVALID_DEPARTMENT');
  }

  const reason = sanitizeText(record.reason, 400);
  if (reason.length < 10) {
    throw new AppError(
      'Please provide a brief reason for requesting administrator access (at least 10 characters).',
      400,
      'INVALID_REASON',
    );
  }

  const password = validatePasswordStrength(record.password);
  if (typeof record.confirmPassword !== 'string' || record.confirmPassword !== password) {
    throw new AppError('Password and confirm password do not match.', 400, 'PASSWORD_MISMATCH');
  }

  return { fullName, email, department, reason, password };
}

export function validateAdminEmailLoginInput(body: unknown): ValidatedAdminEmailLoginInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid administrator login payload.', 400, 'INVALID_REQUEST');
  }
  const record = body as Record<string, unknown>;
  const email = normalizeEmail(record.email);
  if (typeof record.password !== 'string' || record.password.length === 0 || record.password.length > 128) {
    throw new AppError('Please enter your password.', 400, 'INVALID_PASSWORD');
  }
  return { email, password: record.password };
}

export function validateAdminRejectInput(body: unknown): { reason?: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {};
  }
  const record = body as Record<string, unknown>;
  const reason = sanitizeText(record.reason, 300);
  return reason ? { reason } : {};
}

