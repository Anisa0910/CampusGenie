import { BrowserRouter, Route, Routes, Navigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { ConversationsProvider } from './context/ConversationsContext';
import { PreferencesProvider } from './context/PreferencesContext';
import { SessionProvider } from './context/SessionContext';
import { AppShell } from './layouts/AppShell';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { ChatPage } from './pages/ChatPage';
import { EventsPage } from './pages/EventsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { NoticeScannerPage } from './pages/NoticeScannerPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignupPage } from './pages/SignupPage';
import { StudyPlannerPage } from './pages/StudyPlannerPage';

export default function App() {
  return (
    <ErrorBoundary>
      <PreferencesProvider>
        <SessionProvider>
          <ConversationsProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route
                  path="/*"
                  element={
                    <ProtectedRoute>
                      <AppShell>
                        <Routes>
                          <Route path="/" element={<Navigate to="/chat" replace />} />
                          <Route path="/chat" element={<ChatPage />} />
                          <Route path="/planner" element={<StudyPlannerPage />} />
                          <Route path="/events" element={<EventsPage />} />
                          <Route path="/scanner" element={<NoticeScannerPage />} />
                          <Route path="/settings" element={<SettingsPage />} />
                          <Route path="*" element={<NotFoundPage />} />
                        </Routes>
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </BrowserRouter>
          </ConversationsProvider>
        </SessionProvider>
      </PreferencesProvider>
    </ErrorBoundary>
  );
}
