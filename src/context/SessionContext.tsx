import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  ApiClientError,
  fetchCurrentAuthUser,
  loginStudent,
  loginWithDemoAccount,
  logoutStudent,
  signupStudent,
} from '../services/apiClient';
import type { SessionUser, StudentCourse, StudentSemester } from '../types/chat';

interface SignupParams {
  fullName: string;
  email: string;
  studentId: string;
  password: string;
  confirmPassword: string;
  course: StudentCourse;
  semester: StudentSemester;
}

interface LoginParams {
  email: string;
  password: string;
  rememberMe: boolean;
}

interface SessionContextValue {
  user: SessionUser | null;
  isAuthenticated: boolean;
  loadingSession: boolean;
  sessionError: string | null;
  login: (params: LoginParams) => Promise<SessionUser>;
  demoLogin: (profileId: string) => Promise<SessionUser>;
  signup: (params: SignupParams) => Promise<SessionUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setLoadingSession(true);
    setSessionError(null);
    try {
      const data = await fetchCurrentAuthUser();
      setUser(data.authenticated && data.user ? data.user : null);
    } catch (err) {
      setUser(null);
      setSessionError(
        err instanceof ApiClientError ? err.message : 'Unable to verify your session.',
      );
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (params: LoginParams): Promise<SessionUser> => {
    setSessionError(null);
    const data = await loginStudent(params);
    setUser(data.user);
    return data.user;
  }, []);

  const demoLogin = useCallback(async (profileId: string): Promise<SessionUser> => {
    setSessionError(null);
    const data = await loginWithDemoAccount(profileId);
    setUser(data.user);
    return data.user;
  }, []);

  const signup = useCallback(async (params: SignupParams): Promise<SessionUser> => {
    setSessionError(null);
    const data = await signupStudent(params);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutStudent();
    } finally {
      setUser(null);
      setSessionError(null);
    }
  }, []);

  return (
    <SessionContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loadingSession,
        sessionError,
        login,
        demoLogin,
        signup,
        logout,
        refreshSession,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return ctx;
}
