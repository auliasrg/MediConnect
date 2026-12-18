import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, SESSION_EXPIRED_EVENT } from './api';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

// A stored user without a token is a broken session: treat it as logged out
const readUser = () => {
  try {
    const u = JSON.parse(localStorage.getItem('userData'));
    if (u && !localStorage.getItem('token')) { localStorage.removeItem('userData'); return null; }
    return u;
  } catch { return null; }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser);
  const [ready, setReady] = useState(false);

  // Store the user (without the password hash) and sync it to localStorage
  const save = useCallback((u) => {
    if (!u) return null;
    const { password, ...safe } = u; // eslint-disable-line no-unused-vars
    localStorage.setItem('userData', JSON.stringify(safe));
    setUser(safe);
    return safe;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('userData');
    setUser(null);
  }, []);

  // Fetch fresh data from the server (doctor status, new notifications, ...)
  const refresh = useCallback(async () => {
    if (!localStorage.getItem('token')) return null;
    try {
      const res = await api.post('/api/user/getuserdata', {});
      if (res.data.success) return save(res.data.data);
      logout(); // invalid token / user no longer exists
    } catch (e) {
      // network failure: keep using the local data
    }
    return null;
  }, [save, logout]);

  const login = async (email, password) => {
    const res = await api.post('/api/user/login', { email, password });
    if (res.data.success) {
      localStorage.setItem('token', res.data.token);
      save(res.data.userData);
    }
    return res.data;
  };

  useEffect(() => {
    refresh().finally(() => setReady(true));
  }, [refresh]);

  // the server rejected our token: log out and explain why on the login page
  useEffect(() => {
    const onExpired = () => {
      if (!localStorage.getItem('userData') && !localStorage.getItem('token')) return;
      sessionStorage.setItem('mc-notice', 'Your session has expired. Please log in again.');
      logout();
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [logout]);

  return <AuthCtx.Provider value={{ user, ready, login, logout, refresh, save }}>{children}</AuthCtx.Provider>;
}
