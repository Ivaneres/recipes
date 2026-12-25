/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import api from '../services/api';

interface User {
  id: number;
  username: string;
  email: string;
  role: 'admin' | 'reader';
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isGuest: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  loginAsGuest: () => void;
  logout: () => void;
  isAdmin: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as User;
    if (parsed && typeof parsed.id === 'number' && typeof parsed.username === 'string') {
      return parsed;
    }
  } catch {
    // Ignore corrupt cached user data; /auth/me will refresh it.
  }
  return null;
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  // Persist login: token and guest flag are stored in localStorage so they survive page refresh and browser close
  const [user, setUser] = useState<User | null>(() =>
    localStorage.getItem('token') ? readStoredUser() : null
  );
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'));
  const [isGuest, setIsGuest] = useState<boolean>(() => localStorage.getItem('isGuest') === 'true');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (token) {
      fetchUser();
      return;
    }

    // Default to guest mode if no token is present.
    if (!isGuest) {
      loginAsGuest();
    } else {
      setUser({ id: 0, username: 'Guest', email: '', role: 'reader' });
    }
    setIsLoading(false);
  }, [token, isGuest]);

  const fetchUser = async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data);
      localStorage.setItem('user', JSON.stringify(response.data));
    } catch (error) {
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      // Only a real auth rejection should sign the user out. Keep the token on
      // network errors/5xx so a backend restart or flaky connection doesn't log them out.
      if (status === 401 || status === 403) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
        setToken(null);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (username: string, password: string) => {
    const response = await api.post('/auth/login', { username, password });
    const { access_token } = response.data;
    localStorage.removeItem('isGuest');
    localStorage.removeItem('user');
    localStorage.setItem('token', access_token);
    setToken(access_token);
    setIsGuest(false);
    await fetchUser();
  };

  const register = async (username: string, email: string, password: string) => {
    await api.post('/auth/register', { username, email, password });
    await login(username, password);
  };

  const loginAsGuest = () => {
    localStorage.setItem('isGuest', 'true');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setIsGuest(true);
    setToken(null);
    setUser({ id: 0, username: 'Guest', email: '', role: 'reader' });
  };

  const logout = () => {
    // Sign out straight into guest browsing so protected pages never bounce to /login.
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.setItem('isGuest', 'true');
    setToken(null);
    setIsGuest(true);
    setUser({ id: 0, username: 'Guest', email: '', role: 'reader' });
  };

  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isGuest,
        login,
        register,
        loginAsGuest,
        logout,
        isAdmin,
        isLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
