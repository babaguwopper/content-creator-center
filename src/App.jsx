import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import LoginScreen from './components/LoginScreen';
import TopBar from './components/TopBar';
import { ToastProvider } from './components/Toast';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import MediaLibrary from './pages/MediaLibrary';
import BrandKit from './pages/BrandKit';
import Calendar from './pages/Calendar';
import AIStudio from './pages/AIStudio';
import Connections from './pages/Connections';
import Settings from './pages/Settings';
import axios from 'axios';
import { AUTH_CHANGE_EVENT, buildAuthHeaders, clearStoredSession, getStoredSession, setStoredSession } from './lib/auth';
import { buildApiUrl } from './lib/config';

const MOBILE_NAV_QUERY = '(max-width: 900px)';
const EMPTY_COUNTS = { projects: 0, assets: 0, brand: 0, calendar: 0, connections: 0, aiRuns: 0, documents: 0 };

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [authStatus, setAuthStatus] = useState('checking');
  const [session, setSession] = useState(null);
  const [aiStudioIntent, setAiStudioIntent] = useState(null);
  const [settings, setSettings] = useState(null);
  const hasAppliedDefaultStartPage = useRef(false);

  const handleAuthStateChange = useCallback((nextSession) => {
    setSession(nextSession);
    setAuthStatus(nextSession?.token ? 'authenticated' : 'unauthenticated');
  }, []);

  const refreshCounts = useCallback(() => {
    if (!session?.token) {
      setCounts(EMPTY_COUNTS);
      return Promise.resolve();
    }

    const requestConfig = { headers: buildAuthHeaders(session.token) };
    const handleFailure = (fallback) => (error) => {
      if ([401, 403].includes(error.response?.status)) {
        clearStoredSession();
        handleAuthStateChange(null);
      }

      return { data: fallback };
    };

    return axios.get(buildApiUrl('/api/overview'), requestConfig)
      .catch(handleFailure({ counts: EMPTY_COUNTS }))
      .then((response) => {
        setCounts({
          projects: response.data.counts?.projects || 0,
          assets: response.data.counts?.assets || 0,
          brand: response.data.counts?.brand || 0,
          calendar: response.data.counts?.calendar || 0,
          connections: response.data.counts?.connections || 0,
          aiRuns: response.data.counts?.aiRuns || 0,
          documents: response.data.counts?.documents || 0
        });
      });
  }, [handleAuthStateChange, session?.token]);

  const refreshSettings = useCallback(async (token = session?.token) => {
    if (!token) {
      setSettings(null);
      return null;
    }

    try {
      const response = await axios.get(buildApiUrl('/api/settings'), {
        headers: buildAuthHeaders(token)
      });

      setSettings(response.data.settings || null);
      return response.data.settings || null;
    } catch (error) {
      if ([401, 403].includes(error.response?.status)) {
        clearStoredSession();
        handleAuthStateChange(null);
      }

      setSettings(null);
      return null;
    }
  }, [handleAuthStateChange, session?.token]);

  const verifyStoredSession = useCallback(async () => {
    setAuthStatus('checking');

    const storedSession = getStoredSession();
    if (!storedSession?.token) {
      handleAuthStateChange(null);
      return;
    }

    try {
      const response = await axios.get(buildApiUrl('/api/auth/session'), {
        headers: buildAuthHeaders(storedSession.token)
      });

      const nextSession = {
        token: storedSession.token,
        user: response.data.user,
        expiresAt: response.data.expiresAt,
        session: response.data.session || storedSession.session || null
      };

      setStoredSession(nextSession);
      handleAuthStateChange(nextSession);
    } catch {
      clearStoredSession();
      handleAuthStateChange(null);
    }
  }, [handleAuthStateChange]);

  useEffect(() => {
    verifyStoredSession();
  }, [verifyStoredSession]);

  useEffect(() => {
    const syncSession = () => {
      handleAuthStateChange(getStoredSession());
    };

    window.addEventListener(AUTH_CHANGE_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, [handleAuthStateChange]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      refreshCounts();
      refreshSettings();
      return;
    }

    setSettings(null);
    setCounts(EMPTY_COUNTS);
  }, [authStatus, refreshCounts, refreshSettings]);

  useEffect(() => {
    hasAppliedDefaultStartPage.current = false;
  }, [session?.token]);

  useEffect(() => {
    if (authStatus !== 'authenticated' || !settings || hasAppliedDefaultStartPage.current) {
      return;
    }

    if (settings.defaultStartPage) {
      setActivePage(settings.defaultStartPage);
    }

    hasAppliedDefaultStartPage.current = true;
  }, [authStatus, settings]);

  useEffect(() => {
    const mediaQuery = window.matchMedia(MOBILE_NAV_QUERY);
    const handleViewportChange = (event) => {
      if (!event.matches) {
        setIsMobileNavOpen(false);
      }
    };

    handleViewportChange(mediaQuery);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleViewportChange);
      return () => mediaQuery.removeEventListener('change', handleViewportChange);
    }

    mediaQuery.addListener(handleViewportChange);
    return () => mediaQuery.removeListener(handleViewportChange);
  }, []);

  useEffect(() => {
    if (!isMobileNavOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsMobileNavOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileNavOpen]);

  const handleNavigate = (page, options = {}) => {
    if (page === 'ai' && (options.context || options.prompt)) {
      setAiStudioIntent({ id: Date.now(), ...options });
    } else {
      setAiStudioIntent(null);
    }

    setActivePage(page);
    setIsMobileNavOpen(false);
  };

  const handleLogin = (nextSession) => {
    setStoredSession(nextSession);
    handleAuthStateChange(nextSession);
    setSettings(null);
    setActivePage('dashboard');
    setAiStudioIntent(null);
    setIsMobileNavOpen(false);
  };

  const handleSettingsChange = useCallback((nextSettings) => {
    setSettings(nextSettings);
  }, []);

  const handleSessionUserUpdate = useCallback((updatedUser) => {
    const baseSession = getStoredSession() || session;
    if (!baseSession?.token) {
      return;
    }

    const nextSession = {
      ...baseSession,
      user: updatedUser
    };

    setStoredSession(nextSession);
    handleAuthStateChange(nextSession);
  }, [handleAuthStateChange, session]);

  const handleLogout = useCallback(async () => {
    try {
      if (session?.token) {
        await axios.post(buildApiUrl('/api/auth/logout'), {}, { headers: buildAuthHeaders(session.token) });
      }
    } catch {
      // Ignore logout API failures and clear client state regardless.
    } finally {
      clearStoredSession();
      handleAuthStateChange(null);
      setActivePage('dashboard');
      setAiStudioIntent(null);
      setIsMobileNavOpen(false);
    }
  }, [handleAuthStateChange, session?.token]);

  const renderPage = () => {
    const props = { onRefreshCounts: refreshCounts };
    switch (activePage) {
      case 'projects': return <Projects {...props} />;
      case 'assets':   return <MediaLibrary {...props} />;
      case 'brand':    return <BrandKit {...props} />;
      case 'calendar': return <Calendar {...props} />;
      case 'connections': return <Connections {...props} />;
      case 'ai':       return <AIStudio {...props} launchIntent={aiStudioIntent} settings={settings} />;
      case 'settings': return <Settings settings={settings} session={session} onSettingsChange={handleSettingsChange} onSessionUpdate={handleSessionUserUpdate} />;
      default:         return <Dashboard onNavigate={handleNavigate} counts={counts} />;
    }
  };

  return (
    <ToastProvider>
      {authStatus !== 'authenticated' ? (
        <LoginScreen isChecking={authStatus === 'checking'} onLogin={handleLogin} />
      ) : (
        <>
      {/* Skip Navigation — WCAG accessibility */}
      <a href="#main-content" className="skip-nav">
        Skip to main content
      </a>

      <div className={`app-layout ${isMobileNavOpen ? 'app-layout--nav-open' : ''}`}>
        <Sidebar
          activePage={activePage}
          onNavigate={handleNavigate}
          counts={counts}
          isMobileOpen={isMobileNavOpen}
          onClose={() => setIsMobileNavOpen(false)}
          user={session?.user}
          onLogout={handleLogout}
        />

        <button
          type="button"
          className={`sidebar-backdrop ${isMobileNavOpen ? 'sidebar-backdrop--visible' : ''}`}
          onClick={() => setIsMobileNavOpen(false)}
          aria-label="Close navigation menu"
          tabIndex={isMobileNavOpen ? 0 : -1}
        />

        <div className="main-content">
          <TopBar
            activePage={activePage}
            isMobileNavOpen={isMobileNavOpen}
            onToggleSidebar={() => setIsMobileNavOpen(prev => !prev)}
          />
          <div className="main-content__inner" id="main-content" role="main" tabIndex="-1">
            {renderPage()}
          </div>
        </div>
      </div>
        </>
      )}
    </ToastProvider>
  );
}
