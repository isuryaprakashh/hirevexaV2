import { AuthProvider } from '@/app/AuthProvider';
import { DemoBanner } from './DemoBanner';

/** Layout route for /demo: the banner, then the same app signed in as the demo recruiter. */
export default function DemoRoot() {
  return (
    <>
      <DemoBanner />
      <AuthProvider demo />
    </>
  );
}
