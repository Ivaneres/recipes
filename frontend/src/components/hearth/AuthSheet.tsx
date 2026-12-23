/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Icon } from './Icon';

export type AuthReason = 'general' | 'add' | 'plans' | 'save';

interface AuthSheetContextValue {
  openAuth: (reason?: AuthReason) => void;
  closeAuth: () => void;
}

const AuthSheetContext = createContext<AuthSheetContextValue | undefined>(undefined);

const COPY: Record<AuthReason, [string, string]> = {
  plans: [
    'Meal plans need an account',
    'Sign in to build a weekly plan and turn it into a shopping list. Browsing recipes and cook mode stay open to guests.',
  ],
  add: [
    'Sign in to add a recipe',
    'Adding and importing recipes is the only thing behind an account. Browsing and cooking stay open to everyone.',
  ],
  save: [
    'Sign in to save recipes',
    'Create a free account to keep favourites in sync. You can also keep browsing as a guest.',
  ],
  general: [
    'Welcome back',
    'Sign in to save favourites and plan meals. Or keep browsing as a guest — every recipe and cook mode stays open.',
  ],
};

function errorMessage(err: unknown): string {
  if (typeof err === 'string') return err;
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof detail === 'string' ? detail : 'Something went wrong. Please try again.';
}

export function AuthSheetProvider({ children }: { children: ReactNode }) {
  const [reason, setReason] = useState<AuthReason | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { login, register, loginAsGuest } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const closeAuth = useCallback(() => {
    setReason(null);
    setError('');
    setBusy(false);
  }, []);

  const openAuth = useCallback((nextReason: AuthReason = 'general') => {
    setReason(nextReason);
    setMode('login');
    setError('');
    setUsername('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
  }, []);

  useEffect(() => {
    if (!reason) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuth();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reason, closeAuth]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') await login(username.trim(), password);
      else await register(username.trim(), email.trim(), password);
      const activeReason = reason;
      closeAuth();
      if (activeReason === 'add') navigate('/add');
      else if (activeReason === 'plans') navigate('/meal-plans');
      else if (location.pathname === '/login') navigate('/recipes');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const continueAsGuest = () => {
    if (location.pathname === '/login') {
      loginAsGuest();
      navigate('/recipes');
    }
    closeAuth();
  };

  const copy = COPY[reason ?? 'general'];

  return (
    <AuthSheetContext.Provider value={{ openAuth, closeAuth }}>
      {children}
      {reason && (
        <div
          className="h-modal-back"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeAuth();
          }}
        >
          <div className="h-modal" role="dialog" aria-modal="true" aria-labelledby="auth-sheet-title">
            <button type="button" className="h-modal-close" onClick={closeAuth} aria-label="Close">
              <Icon name="x" />
            </button>
            <span className="h-eyebrow">{reason === 'plans' ? 'Meal planning' : 'Account'}</span>
            <h2 id="auth-sheet-title">{copy[0]}</h2>
            <p>{copy[1]}</p>

            <div className="h-auth-tabs" role="tablist" aria-label="Account action">
              <button
                type="button"
                className={mode === 'login' ? 'on' : ''}
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                className={mode === 'register' ? 'on' : ''}
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
              >
                Create account
              </button>
            </div>

            <form className="h-auth-form" onSubmit={handleSubmit}>
              {error && <div className="h-error-box">{error}</div>}
              <div className="h-field">
                <label htmlFor="auth-username">Username</label>
                <input
                  id="auth-username"
                  className="h-input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>
              {mode === 'register' && (
                <div className="h-field">
                  <label htmlFor="auth-email">Email</label>
                  <input
                    id="auth-email"
                    type="email"
                    className="h-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </div>
              )}
              <div className="h-field">
                <label htmlFor="auth-password">Password</label>
                <input
                  id="auth-password"
                  type="password"
                  className="h-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                />
              </div>
              {mode === 'register' && (
                <div className="h-field">
                  <label htmlFor="auth-confirm">Confirm password</label>
                  <input
                    id="auth-confirm"
                    type="password"
                    className="h-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>
              )}
              <button type="submit" className="h-btn h-btn-primary" disabled={busy}>
                {busy ? 'One moment…' : mode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>

            <div className="h-auth-switch">
              {mode === 'login' ? 'New here? ' : 'Already have an account? '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setError('');
                }}
              >
                {mode === 'login' ? 'Create an account' : 'Sign in'}
              </button>
            </div>
            <button type="button" className="h-auth-guest" onClick={continueAsGuest}>
              Not now — keep browsing as guest
            </button>
          </div>
        </div>
      )}
    </AuthSheetContext.Provider>
  );
}

export function useAuthSheet() {
  const ctx = useContext(AuthSheetContext);
  if (!ctx) throw new Error('useAuthSheet must be used within <AuthSheetProvider />');
  return ctx;
}
