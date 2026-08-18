import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/auth';
import { getStoredToken, setStoredToken, onUnauthorized } from '../lib/apiClient';

const USER_KEY = 'inventory_app.user';

export const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [token, setToken] = useState(getStoredToken);
  const [isBooting, setIsBooting] = useState(true);

  useEffect(() => {
    // Nothing to await against the API (no /auth/me endpoint on the
    // backend) — a stored token+user pair is trusted until a request
    // comes back 401, at which point onUnauthorized below clears it.
    setIsBooting(false);
  }, []);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => onUnauthorized(clearSession), [clearSession]);

  const login = useCallback(async (email, password) => {
    const data = await authApi.login(email, password);
    setStoredToken(data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const hasRole = useCallback(
    (...roles) => !!user && roles.includes(user.role),
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: !!token && !!user,
      isBooting,
      login,
      logout,
      hasRole,
    }),
    [user, token, isBooting, login, logout, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
