import { Loader2 } from 'lucide-react';
import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { GuestOnlyRoute } from './components/auth/GuestOnlyRoute';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import ErrorBoundary from './components/common/ErrorBoundary';
import ToastContainer from './components/common/ToastContainer';
import { AppLayout } from './components/layout/AppLayout';
import { ChatPage } from './pages/ChatPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { SignupPage } from './pages/auth/SignupPage';
import { useAuthStore } from './store/useAuthStore';
import { isRecoveryRedirectUrl } from './utils/authUrl';

const DocumentsPage = lazy(() =>
  import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage }))
);
const ExploreToolsPage = lazy(() =>
  import('./pages/ExploreToolsPage').then((m) => ({ default: m.ExploreToolsPage }))
);
const MemoryCenterPage = lazy(() =>
  import('./pages/MemoryCenterPage').then((m) => ({ default: m.MemoryCenterPage }))
);
const SavedChatsPage = lazy(() =>
  import('./pages/SavedChatsPage').then((m) => ({ default: m.SavedChatsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-dvh w-full flex-1 items-center justify-center bg-[#f8f8fb] dark:bg-[#0c0d12] p-8 text-xs text-neutral-500 dark:text-neutral-400">
      <div className="flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
        <span>Loading view...</span>
      </div>
    </div>
  );
}

function RecoveryRouteGuard() {
  const location = useLocation();
  const passwordRecoveryReady = useAuthStore((s) => s.passwordRecoveryReady);

  if (
    location.pathname !== '/reset-password' &&
    (passwordRecoveryReady || isRecoveryRedirectUrl(location.search, location.hash))
  ) {
    return (
      <Navigate
        to={`/reset-password${location.search || ''}${location.hash || ''}`}
        replace
      />
    );
  }

  return null;
}

function AuthCallbackRedirect() {
  const location = useLocation();
  return (
    <Navigate
      to={`/reset-password${location.search || ''}${location.hash || ''}`}
      replace
    />
  );
}

function App() {
  const initializeAuth = useAuthStore((s) => s.initializeAuth);

  useEffect(() => {
    const unsubscribe = initializeAuth();
    return unsubscribe;
  }, [initializeAuth]);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <RecoveryRouteGuard />
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            {/* Guest-only authentication routes */}
            <Route element={<GuestOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            </Route>

            {/* Password recovery landing route (accessible during recovery session) */}
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/auth/callback" element={<AuthCallbackRedirect />} />

            {/* Protected Nexa AI workspace routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<ChatPage />} />
                <Route path="/tools" element={<ExploreToolsPage />} />
                <Route path="/documents" element={<DocumentsPage />} />
                <Route path="/saved" element={<SavedChatsPage />} />
                <Route path="/memory" element={<MemoryCenterPage />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <ToastContainer />
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
