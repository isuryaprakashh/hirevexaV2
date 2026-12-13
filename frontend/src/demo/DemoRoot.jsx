import { Outlet } from 'react-router-dom';
import { DemoBanner } from './DemoBanner';

/**
 * Layout route for /demo: the banner, then the same app on the mock API. The
 * root AuthProvider signs the tree in as the current demo account.
 */
export default function DemoRoot() {
  return (
    <>
      <DemoBanner />
      <Outlet />
    </>
  );
}
