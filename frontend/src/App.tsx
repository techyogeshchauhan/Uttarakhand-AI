import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { lazy, Suspense, useEffect, useState } from 'react';
import ProtectedRoute from './components/common/ProtectedRoute';
import ErrorBoundary from './components/common/ErrorBoundary';
import RouteEffects from './components/common/RouteEffects';
import type { Language } from './types';

// Each page is downloaded only when it is visited, so the first load is small
const LandingPageRedesigned = lazy(() => import('./components/LandingPageRedesigned'));
const ServicesPage = lazy(() => import('./components/ServicesPage'));
const Login = lazy(() => import('./components/Auth/Login'));
const ResetPassword = lazy(() => import('./components/Auth/ResetPassword'));
const Profile = lazy(() => import('./components/Auth/Profile'));
const Dashboard = lazy(() => import('./components/Dashboard'));
const ChatHistory = lazy(() => import('./components/chat/ChatHistory'));
const LanguageGuide = lazy(() => import('./components/languages/LanguageGuide'));
const NotFound = lazy(() => import('./components/common/NotFound'));
const ActivityDashboard = lazy(() =>
  import('./components/activity').then((m) => ({ default: m.ActivityDashboard }))
);
const ActivityHistory = lazy(() =>
  import('./components/activity').then((m) => ({ default: m.ActivityHistory }))
);

const SUPPORTED_LANGUAGES: Language[] = ['english', 'hindi', 'garhwali', 'kumaoni'];

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-stone-50" role="status" aria-label="Loading">
    <div className="w-10 h-10 rounded-full border-4 border-emerald-200 border-t-emerald-700 animate-spin" />
  </div>
);

/** Resets the error screen when the user navigates to another page */
const PageErrorBoundary = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  return <ErrorBoundary key={pathname}>{children}</ErrorBoundary>;
};

function App() {
  const [globalLanguage, setGlobalLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('preferredLanguage');
    return SUPPORTED_LANGUAGES.includes(saved as Language) ? (saved as Language) : 'english';
  });

  useEffect(() => {
    localStorage.setItem('preferredLanguage', globalLanguage);
    document.documentElement.lang = globalLanguage === 'english' ? 'en' : 'hi';
  }, [globalLanguage]);

  const pageProps = { language: globalLanguage, onLanguageChange: setGlobalLanguage };

  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <RouteEffects />
      <PageErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<LandingPageRedesigned {...pageProps} />} />
            <Route path="/login" element={<Login />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/languages" element={<LanguageGuide {...pageProps} />} />

            {/* Protected Routes - Require Authentication */}
            <Route path="/services" element={<ProtectedRoute><ServicesPage {...pageProps} /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Profile {...pageProps} /></ProtectedRoute>} />
            <Route path="/history" element={<ProtectedRoute><ChatHistory {...pageProps} /></ProtectedRoute>} />
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard {...pageProps} /></ProtectedRoute>} />
            <Route path="/explore" element={<ProtectedRoute><Dashboard {...pageProps} /></ProtectedRoute>} />

            {/* Activity Tracking Routes */}
            <Route path="/activity/dashboard" element={<ProtectedRoute><ActivityDashboard {...pageProps} /></ProtectedRoute>} />
            <Route path="/activity/history" element={<ProtectedRoute><ActivityHistory {...pageProps} /></ProtectedRoute>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </PageErrorBoundary>
    </Router>
  );
}

export default App;
