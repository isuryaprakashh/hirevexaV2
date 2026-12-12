/**
 * Hirevexa: routes, error boundary and the app-wide toast outlet.
 *
 * Three trees share the same pages:
 *   /app/*            recruiter app (sign-in required)
 *   /jobs, /apply/*   public, candidate-facing
 *   /demo/*           both of the above on the mock API, no sign-in
 * Links are built with usePaths() so every page works in the real and demo trees.
 */
import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Spinner } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider, RequireAuth } from '@/app/AuthProvider';
import { isJobId } from '@/lib/paths';

/** React.lazy for a named export of a route-group module. */
const lazyFrom = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })));

const recruiter = () => import('@/features/recruiter');
const AppShell = lazyFrom(recruiter, 'AppShell');
const OverviewPage = lazyFrom(recruiter, 'OverviewPage');
const JobsPage = lazyFrom(recruiter, 'JobsPage');
const NewJobPage = lazyFrom(recruiter, 'NewJobPage');
const JobDetailPage = lazyFrom(recruiter, 'JobDetailPage');
const CandidatesPage = lazyFrom(recruiter, 'CandidatesPage');
const CandidatePage = lazyFrom(recruiter, 'CandidatePage');

const candidate = () => import('@/features/public');
const PublicLayout = lazyFrom(candidate, 'PublicLayout');
const PublicJobPage = lazyFrom(candidate, 'PublicJobPage');
const JourneyPage = lazyFrom(candidate, 'JourneyPage');
const BoardPage = lazyFrom(candidate, 'BoardPage');
const LiveJobPage = lazyFrom(candidate, 'LiveJobPage');

const auth = () => import('@/features/auth/AuthPages');
const LoginPage = lazyFrom(auth, 'LoginPage');
const SignupPage = lazyFrom(auth, 'SignupPage');

const DemoRoot = lazy(() => import('@/demo/DemoRoot'));
const LandingPage = lazy(() => import('@/pages/LandingPage'));
const Privacy = lazy(() => import('@/pages/Privacy'));
const Terms = lazy(() => import('@/pages/Terms'));
const Security = lazy(() => import('@/pages/Security'));
const About = lazy(() => import('@/pages/About'));
const NotFound = lazy(() => import('@/pages/NotFound'));

function PageLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-white text-emerald-600" role="status">
      <Spinner className="size-6" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

/**
 * /demo/jobs/<key> serves two pages: the recruiter's job (key is a job id)
 * and the public job page (key is a slug).
 */
function DemoJobRoute() {
  const { id } = useParams();
  return isJobId(id)
    ? <AppShell><JobDetailPage /></AppShell>
    : <PublicLayout><PublicJobPage /></PublicLayout>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/dashboard" element={<Navigate to="/app" replace />} />

              <Route element={<AuthProvider />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
                  <Route index element={<OverviewPage />} />
                  <Route path="jobs" element={<JobsPage />} />
                  <Route path="jobs/new" element={<NewJobPage />} />
                  <Route path="jobs/:id" element={<JobDetailPage />} />
                  <Route path="candidates" element={<CandidatesPage />} />
                  <Route path="candidates/:id" element={<CandidatePage />} />
                </Route>
              </Route>

              <Route element={<PublicLayout />}>
                <Route path="/jobs" element={<BoardPage />} />
                <Route path="/jobs/live/:id" element={<LiveJobPage />} />
                <Route path="/jobs/:slug" element={<PublicJobPage />} />
                <Route path="/apply/:token" element={<JourneyPage />} />
              </Route>

              <Route path="/demo" element={<DemoRoot />}>
                <Route element={<AppShell />}>
                  <Route index element={<OverviewPage />} />
                  <Route path="postings" element={<JobsPage />} />
                  <Route path="jobs/new" element={<NewJobPage />} />
                  <Route path="candidates" element={<CandidatesPage />} />
                  <Route path="candidates/:id" element={<CandidatePage />} />
                </Route>
                <Route path="jobs/:id" element={<DemoJobRoute />} />
                <Route element={<PublicLayout />}>
                  <Route path="jobs" element={<BoardPage />} />
                  <Route path="jobs/live/:id" element={<LiveJobPage />} />
                  <Route path="apply/:token" element={<JourneyPage />} />
                </Route>
              </Route>

              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/security" element={<Security />} />
              <Route path="/about" element={<About />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          <Toaster />
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
}
