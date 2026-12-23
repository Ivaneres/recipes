import * as React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAuthSheet } from './hearth/AuthSheet';
import { Icon } from './hearth/Icon';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isGuest, logout } = useAuth();
  const { openAuth } = useAuthSheet();

  const isLogin = location.pathname === '/login';
  const isCookMode = /^\/recipes\/[^/]+\/cook$/.test(location.pathname);

  // Full-screen focus modes: no app chrome around cook mode or login.
  if (isLogin || isCookMode) {
    return <div className="h-app h-app-bare">{children}</div>;
  }

  const handleLogout = () => {
    logout();
    navigate('/recipes');
  };

  const initials = (user?.username || 'G').slice(0, 2).toUpperCase();

  return (
    <div className="h-app">
      <header className="h-header">
        <div className="h-wrap h-header-in">
          <Link to="/recipes" className="h-brand" aria-label="Hearth home">
            <span className="h-brand-mark">
              <Icon name="chef" />
            </span>
            Hearth
          </Link>

          <nav className="h-nav" aria-label="Primary">
            <NavLink to="/recipes" className={({ isActive }) => (isActive ? 'active' : '')}>
              Recipes
            </NavLink>
            <NavLink to="/saved" className={({ isActive }) => (isActive ? 'active' : '')}>
              Saved
            </NavLink>
            {isGuest ? (
              <button type="button" onClick={() => openAuth('plans')}>
                Meal plans
              </button>
            ) : (
              <NavLink to="/meal-plans" className={({ isActive }) => (isActive ? 'active' : '')}>
                Meal plans
              </NavLink>
            )}
          </nav>

          <div className="h-header-actions">
            {isGuest ? (
              <>
                <span className="h-guest-pill">
                  <span className="h-avatar">G</span>
                  Browsing as guest
                </span>
                <button type="button" className="h-btn h-btn-ghost h-btn-sm" onClick={() => openAuth('general')}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                <span className="h-guest-pill">
                  <span className="h-avatar">{initials}</span>
                  {user?.username}
                </span>
                <button type="button" className="h-btn h-btn-ghost h-btn-sm" onClick={handleLogout}>
                  Sign out
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="h-main">{children}</main>

      <nav className="h-mobile-nav" aria-label="Mobile navigation">
        <div className="h-mobile-nav-in">
          <NavLink to="/recipes" className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon name="book" />
            <span>Recipes</span>
          </NavLink>
          <NavLink to="/saved" className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon name="heart" />
            <span>Saved</span>
          </NavLink>
          <NavLink to="/cook" className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon name="flame" />
            <span>Cook</span>
          </NavLink>
          {isGuest ? (
            <button type="button" onClick={() => openAuth('general')}>
              <Icon name="user" />
              <span>Sign in</span>
            </button>
          ) : (
            <>
              <NavLink to="/add" className={({ isActive }) => (isActive ? 'active' : '')}>
                <Icon name="plus" />
                <span>Add</span>
              </NavLink>
              <NavLink to="/meal-plans" className={({ isActive }) => (isActive ? 'active' : '')}>
                <Icon name="calendar" />
                <span>Plans</span>
              </NavLink>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}
