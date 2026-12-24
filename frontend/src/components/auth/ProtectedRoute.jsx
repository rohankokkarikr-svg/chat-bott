import { Loader2 } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { isRecoveryRedirectUrl } from '../../utils/authUrl';
import { NexaLogo } from '../common/NexaLogo';

export function ProtectedRoute() {
  const location = useLocation();
  const session = useAuthStore((s) => s.session);
  const initializing = useAuthStore((s) => s.initializing);
  const passwordRecoveryReady = useAuthStore((s) => s.passwordRecoveryReady);

  if (passwordRecoveryReady || isRecoveryRedirectUrl(location.search, location.hash)) {
    return (
      <Navigate
        to={`/reset-password${location.search || ''}${location.hash || ''}`}
        replace
      />
    );
  }

  if (initializing) {
    return (
      <div className="min-h-dvh bg-[#f8f8fb] dark:bg-[#0c0d12] flex flex-col items-center justify-center gap-4 p-6">
        <NexaLogo size={64} showWordmark={false} />
        <div className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
          <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
          <span>Checking your session...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
