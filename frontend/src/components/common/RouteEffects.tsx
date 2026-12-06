import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { speechPlayer } from '../../utils/speechPlayer';

const TITLES: Record<string, string> = {
  '/': 'Home',
  '/login': 'Login',
  '/reset-password': 'Reset Password',
  '/languages': 'Local Languages',
  '/services': 'AI Services',
  '/profile': 'Profile',
  '/history': 'Chat History',
  '/dashboard': 'Dashboard',
  '/explore': 'Explore',
  '/activity/dashboard': 'Activity Dashboard',
  '/activity/history': 'Activity History',
};

/** Per-page housekeeping: scroll to top, page title, and silence any speech */
const RouteEffects: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0 });
    const page = TITLES[pathname] ?? 'Page not found';
    document.title = `${page} | Uttarakhand Tourism AI`;
    speechPlayer.stop();
  }, [pathname]);

  return null;
};

export default RouteEffects;
