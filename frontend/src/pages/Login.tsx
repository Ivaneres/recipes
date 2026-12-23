import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/hearth/Icon';

export default function Login() {
  const [isLogin, setIsLogin] = React.useState(true);
  const [username, setUsername] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const { login, register, loginAsGuest } = useAuth();
  const navigate = useNavigate();

  const getErrorMessage = (err: unknown): string => {
    if (typeof err === 'string') return err;
    const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
    return typeof detail === 'string' ? detail : 'An error occurred';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isLogin && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    try {
      if (isLogin) await login(username, password);
      else await register(username, email, password);
      navigate('/recipes');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-login-page">
      <div className="h-wrap">
        <div className="h-login-top">
          <Link to="/recipes" className="h-brand">
            <span className="h-brand-mark">
              <Icon name="chef" />
            </span>
            Hearth
          </Link>
          <Link to="/recipes" className="h-btn h-btn-ghost h-btn-sm">
            Back to recipes
          </Link>
        </div>

        <div className="h-login-card">
          <div className="h-login-art">
            <img src="/images/fallback-cover.svg" alt="" />
            <div className="h-login-quote">
              <span className="h-eyebrow">A place at the table</span>
              <p>Good food starts with a good recipe.</p>
            </div>
          </div>

          <div className="h-login-form">
            <span className="h-eyebrow">{isLogin ? 'Welcome back' : 'Join the kitchen'}</span>
            <h1>{isLogin ? 'Sign in to Hearth' : 'Create your account'}</h1>
            <p>
              {isLogin
                ? 'Pick up your saved recipes and meal plans. Browsing and cooking stay open to guests.'
                : 'Save favourites, plan meals and add your own recipes. It only takes a moment.'}
            </p>

            {error && (
              <div className="h-error-box" role="alert" style={{ marginTop: 16 }}>
                <strong>{isLogin ? 'Sign in failed' : 'Could not create account'}</strong>
                <div>{error}</div>
              </div>
            )}

            <form className="h-login-fields" onSubmit={handleSubmit}>
              <div className="h-field">
                <label htmlFor="login-username">Username</label>
                <input
                  id="login-username"
                  className="h-input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  autoComplete="username"
                  required
                />
              </div>
              {!isLogin && (
                <div className="h-field">
                  <label htmlFor="login-email">Email</label>
                  <input
                    id="login-email"
                    type="email"
                    className="h-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    autoComplete="email"
                    required
                  />
                </div>
              )}
              <div className="h-field">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  className="h-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  required
                />
              </div>
              {!isLogin && (
                <div className="h-field">
                  <label htmlFor="login-confirm">Confirm password</label>
                  <input
                    id="login-confirm"
                    type="password"
                    className="h-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm your password"
                    autoComplete="new-password"
                    required
                  />
                </div>
              )}
              <button type="submit" className="h-btn h-btn-primary h-btn-lg" disabled={busy}>
                {busy ? 'One moment…' : isLogin ? 'Sign in' : 'Create account'}
              </button>
            </form>

            <div className="h-login-divider">or</div>
            <button
              type="button"
              className="h-btn h-btn-ghost"
              style={{ width: '100%' }}
              onClick={() => {
                loginAsGuest();
                navigate('/recipes');
              }}
            >
              Continue as guest
            </button>
            <p className="h-login-guest-note">Browse public recipes and use cook mode without an account.</p>

            <div className="h-auth-switch" style={{ marginTop: 18 }}>
              {isLogin ? "Don't have an account? " : 'Already have an account? '}
              <button
                type="button"
                onClick={() => {
                  setIsLogin(!isLogin);
                  setError('');
                  setPassword('');
                  setConfirmPassword('');
                }}
              >
                {isLogin ? 'Register' : 'Login'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
