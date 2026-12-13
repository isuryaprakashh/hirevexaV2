/**
 * Hirevexa: routes, error boundary and the app-wide toast outlet.
 *
 * Every page sits under one AuthProvider, so public pages know who is signed in.
 *   /app/*                      recruiter workspace (role recruiter)
 *   /me/*                       candidate account (role candidate)
 *   /admin/*                    platform admin (role admin)
 *   /jobs, /apply/*, /resume-score   public, candidate-facing
 *   /readme                     documentation
 *   /demo/*                     all of the above on the mock API, no sign-in
 * Links are built with usePaths() so every page works in the real and demo trees.
 */
import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Spinner } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider, RequireRole } from '@/app/AuthProvider';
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
const ResumeScorePage = lazyFrom(candidate, 'ResumeScorePage');

const account = () => import('@/features/me');
const MeShell = lazyFrom(account, 'MeShell');
const MeHomePage = lazyFrom(account, 'MeHomePage');
const MeResumePage = lazyFrom(account, 'MeResumePage');
const MeApplicationsPage = lazyFrom(account, 'MeApplicationsPage');
const MeSavedPage = lazyFrom(account, 'MeSavedPage');
const MeProfilePage = lazyFrom(account, 'MeProfilePage');

const admin = () => import('@/features/admin');
const AdminShell = lazyFrom(admin, 'AdminShell');
const AdminOverviewPage = lazyFrom(admin, 'AdminOverviewPage');
const AdminUsersPage = lazyFrom(admin, 'AdminUsersPage');
const AdminJobsPage = lazyFrom(admin, 'AdminJobsPage');

const auth = () => import('@/features/auth/AuthPages');
const LoginPage = lazyFrom(auth, 'LoginPage');
const SignupPage = lazyFrom(auth, 'SignupPage');

const DocsPage = lazy(() => import('@/features/docs/DocsPage'));
const DemoRoot = lazy(() => import('@/demo/DemoRoot'));
const LandingPage = lazy(() => import('@/pages/LandingPage'));
const Privacy = lazy(() => import('@/pages/Privacy'));
const Terms = lazy(() => import('@/pages/Terms'));
const Security = lazy(() => import('@/pages/Security'));
const About = lazy(() => import('@/pages/About'));
const NotFound = lazy(() => import('@/pages/NotFound'));

function PageLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background text-emerald-600" role="status">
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
    ? <RequireRole role="recruiter"><AppShell><JobDetailPage /></AppShell></RequireRole>
    : <PublicLayout><PublicJobPage /></PublicLayout>;
}

/** The candidate account; mounted at /me and /demo/me. */
function accountRoutes(base) {
  return (
    <Route path={base} element={<RequireRole role="candidate" />}>
      <Route element={<MeShell />}>
        <Route index element={<MeHomePage />} />
        <Route path="resume" element={<MeResumePage />} />
        <Route path="applications" element={<MeApplicationsPage />} />
        <Route path="saved" element={<MeSavedPage />} />
        <Route path="profile" element={<MeProfilePage />} />
      </Route>
    </Route>
  );
}

/** The admin area; mounted at /admin and /demo/admin. */
function adminRoutes(base) {
  return (
    <Route path={base} element={<RequireRole role="admin" />}>
      <Route element={<AdminShell />}>
        <Route index element={<AdminOverviewPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="jobs" element={<AdminJobsPage />} />
      </Route>
    </Route>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route element={<AuthProvider />}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/dashboard" element={<Navigate to="/app" replace />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />

                <Route path="/app" element={<RequireRole role="recruiter" />}>
                  <Route element={<AppShell />}>
                    <Route index element={<OverviewPage />} />
                    <Route path="jobs" element={<JobsPage />} />
                    <Route path="jobs/new" element={<NewJobPage />} />
                    <Route path="jobs/:id" element={<JobDetailPage />} />
                    <Route path="candidates" element={<CandidatesPage />} />
                    <Route path="candidates/:id" element={<CandidatePage />} />
                  </Route>
                </Route>
                {accountRoutes('/me')}
                {adminRoutes('/admin')}

                <Route element={<PublicLayout />}>
                  <Route path="/jobs" element={<BoardPage />} />
                  <Route path="/jobs/live/:id" element={<LiveJobPage />} />
                  <Route path="/jobs/:slug" element={<PublicJobPage />} />
                  <Route path="/apply/:token" element={<JourneyPage />} />
                  <Route path="/resume-score" element={<ResumeScorePage />} />
                </Route>
                <Route path="/readme" element={<DocsPage />} />

                <Route path="/demo" element={<DemoRoot />}>
                  <Route element={<RequireRole role="recruiter" />}>
                    <Route element={<AppShell />}>
                      <Route index element={<OverviewPage />} />
                      <Route path="postings" element={<JobsPage />} />
                      <Route path="jobs/new" element={<NewJobPage />} />
                      <Route path="candidates" element={<CandidatesPage />} />
                      <Route path="candidates/:id" element={<CandidatePage />} />
                    </Route>
                  </Route>
                  <Route path="jobs/:id" element={<DemoJobRoute />} />
                  {accountRoutes('me')}
                  {adminRoutes('admin')}
                  <Route element={<PublicLayout />}>
                    <Route path="jobs" element={<BoardPage />} />
                    <Route path="jobs/live/:id" element={<LiveJobPage />} />
                    <Route path="apply/:token" element={<JourneyPage />} />
                    <Route path="resume-score" element={<ResumeScorePage />} />
                  </Route>
                </Route>

                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/security" element={<Security />} />
                <Route path="/about" element={<About />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Suspense>
          <Toaster />
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
}
