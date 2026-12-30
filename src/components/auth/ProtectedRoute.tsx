import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, loadingSession } = useSession();
  const location = useLocation();

  if (loadingSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600 dark:bg-[#090D1A] dark:text-[#A1AABD]">
        <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" aria-hidden="true" />
        <p className="text-sm font-medium">Checking your session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
