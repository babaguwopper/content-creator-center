import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import WaveformBg from './WaveformBg';
import { buildApiUrl } from '../lib/config';

const DEFAULT_EMAIL = 'creator@local.dev';

const AUTH_FEATURES = [
  'Local account authentication backed by the embedded database',
  'Offline-friendly writing workflow with persistent local data',
  'Ollama-ready AI runtime for local generation without cloud dependency'
];

export default function LoginScreen({ onLogin, isChecking = false }) {
  const [email, setEmail] = useState(DEFAULT_EMAIL);
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [mode, setMode] = useState('login');
  const [bootstrap, setBootstrap] = useState({ requiresSetup: false, registrationEnabled: false, userCount: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const loadBootstrapStatus = async () => {
      try {
        const response = await axios.get(buildApiUrl('/api/auth/bootstrap-status'));
        if (!active) return;
        const nextBootstrap = {
          requiresSetup: Boolean(response.data.requiresSetup),
          registrationEnabled: Boolean(response.data.registrationEnabled),
          userCount: Number(response.data.userCount || 0)
        };

        setBootstrap(nextBootstrap);
        setMode(nextBootstrap.requiresSetup ? 'register' : 'login');
      } catch (err) {
        if (!active) return;
        setError(err.response?.data?.error || 'Unable to reach the local API right now.');
      } finally {
        if (active) setBootstrapLoading(false);
      }
    };

    loadBootstrapStatus();
    return () => {
      active = false;
    };
  }, []);

  const canRegister = bootstrap.requiresSetup || bootstrap.registrationEnabled;
  const submitLabel = useMemo(() => {
    if (loading) return mode === 'register' ? 'Creating account…' : 'Signing in…';
    return mode === 'register' ? 'Create Local Account' : 'Enter Creator Center';
  }, [loading, mode]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading || !email.trim() || !password.trim()) return;

    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = mode === 'register'
        ? await axios.post(buildApiUrl('/api/auth/register'), {
          email,
          password,
          displayName
        })
        : await axios.post(buildApiUrl('/api/auth/login'), {
          email,
          password
        });

      onLogin?.({
        token: response.data.token,
        user: response.data.user,
        expiresAt: response.data.expiresAt,
        session: response.data.session || null
      });
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to sign in right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className={`auth-card ${isChecking ? 'auth-card--status' : ''}`}>
        <div className="auth-card__panel auth-card__panel--hero">
          <span className="auth-badge">Secure Creator Login</span>
          <h1 className="auth-title">Content Creator Center</h1>
          <p className="auth-copy">
            One workspace for your music projects, brand kit, content calendar, and AI creative sessions.
          </p>

          <ul className="auth-feature-list" aria-label="Authentication benefits">
            {AUTH_FEATURES.map((feature) => (
              <li key={feature} className="auth-feature-list__item">
                <span className="auth-feature-list__dot" aria-hidden="true" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <div className="auth-waveform" aria-hidden="true">
            <WaveformBg bars={18} />
          </div>
        </div>

        <div className="auth-card__panel auth-card__panel--form">
          {isChecking || bootstrapLoading ? (
            <div className="auth-status" role="status" aria-live="polite">
              <span className="spinner" aria-hidden="true" />
              <div>
                <h2 className="auth-form__title">Preparing local workspace</h2>
                <p className="auth-form__copy">Checking sessions, loading local auth state, and reconnecting your creator workspace…</p>
              </div>
            </div>
          ) : (
            <>
              <div className="auth-form__header">
                {bootstrap.requiresSetup && <span className="auth-badge">First-run setup</span>}
                <h2 className="auth-form__title">{mode === 'register' ? 'Create your local account' : 'Sign in'}</h2>
                <p className="auth-form__copy">
                  {mode === 'register'
                    ? 'Create the local account that will own your projects, references, and AI run history.'
                    : 'Sign in with your local account credentials stored in the embedded database.'}
                </p>
              </div>

              {canRegister && !bootstrap.requiresSetup && (
                <div className="auth-mode-toggle" role="tablist" aria-label="Authentication mode">
                  <button type="button" className={`auth-mode-toggle__btn ${mode === 'login' ? 'auth-mode-toggle__btn--active' : ''}`} onClick={() => setMode('login')} role="tab" aria-selected={mode === 'login'}>
                    Sign in
                  </button>
                  <button type="button" className={`auth-mode-toggle__btn ${mode === 'register' ? 'auth-mode-toggle__btn--active' : ''}`} onClick={() => setMode('register')} role="tab" aria-selected={mode === 'register'}>
                    Create account
                  </button>
                </div>
              )}

              <form className="auth-form" onSubmit={handleSubmit}>
                {mode === 'register' && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="login-display-name">
                      Display name
                    </label>
                    <input
                      id="login-display-name"
                      className="form-input"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      placeholder="Creator name"
                    />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label" htmlFor="login-email">
                    Email
                  </label>
                  <input
                    id="login-email"
                    className="form-input"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="creator@local.dev"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="login-password">
                    Access code
                  </label>
                  <input
                    id="login-password"
                    className="form-input"
                    type="password"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={mode === 'register' ? 'Create a password' : 'Enter your password'}
                  />
                  <p className="auth-form__hint">
                    {mode === 'register'
                      ? 'Passwords stay local to this installation and are hashed before being stored.'
                      : 'Tip: this login is backed by the local database, not a browser-only mock.'}
                  </p>
                </div>

                {mode === 'register' && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="login-confirm-password">
                      Confirm password
                    </label>
                    <input
                      id="login-confirm-password"
                      className="form-input"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Repeat your password"
                    />
                  </div>
                )}

                {error && (
                  <div className="auth-error" role="alert">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn--primary btn--lg auth-form__submit"
                  disabled={loading || !email.trim() || !password.trim() || (mode === 'register' && !confirmPassword.trim())}
                >
                  {submitLabel}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
