import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  getApiErrorMessage,
  setAccessToken,
  setUnauthorizedHandler,
  setVaultToken,
} from '../services/api.js';
import { DEFAULT_SETTINGS } from '../utils/constants.js';
import { disconnectSocket } from '../sockets/socketClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [configStatus, setConfigStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);

  const checkSession = useCallback(async () => {
    setLoading(true);
    try {
      const statusRes = await api.get('/config/status');
      const status = statusRes.data?.data || null;
      setConfigStatus(status);

      if (!status?.mongodbConfigured) {
        setUser(null);
        setLoading(false);
        return;
      }

      // Attempt refresh from HTTP-only refresh cookie to restore session safely without localStorage tokens
      try {
        const refreshRes = await api.post('/auth/refresh');
        const nextUser = refreshRes.data?.data?.user;
        const nextToken = refreshRes.data?.data?.accessToken;
        if (nextToken && nextUser) {
          setAccessToken(nextToken);
          setUser(nextUser);
          const meRes = await api.get('/auth/me');
          if (meRes.data?.data?.settings) {
            setSettings({ ...DEFAULT_SETTINGS, ...meRes.data.data.settings });
          }
        }
      } catch {
        setAccessToken(null);
        setUser(null);
      }
    } catch {
      setConfigStatus({ mongodbConfigured: false, cloudinaryConfigured: false });
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setVaultUnlocked(false);
      disconnectSocket();
    });
    checkSession();
  }, [checkSession]);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { user: loggedInUser, accessToken } = res.data.data;
    setAccessToken(accessToken);
    setUser(loggedInUser);
    setVaultUnlocked(false);
    try {
      const meRes = await api.get('/auth/me');
      if (meRes.data?.data?.settings) {
        setSettings({ ...DEFAULT_SETTINGS, ...meRes.data.data.settings });
      }
    } catch {
      // ignore non-fatal settings fetch error
    }
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // clear local session regardless
    }
    setAccessToken(null);
    setVaultToken(null);
    setVaultUnlocked(false);
    setUser(null);
    disconnectSocket();
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const res = await api.post('/auth/change-password', { currentPassword, newPassword });
    const { user: updatedUser, accessToken } = res.data.data;
    setAccessToken(accessToken);
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const unlockVault = useCallback(async (password) => {
    const res = await api.post('/auth/vault-unlock', { password });
    setVaultToken(res.data?.data?.vaultToken);
    setVaultUnlocked(true);
    return res.data?.data;
  }, []);

  const lockVault = useCallback(() => {
    setVaultToken(null);
    setVaultUnlocked(false);
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await api.get('/settings');
      if (res.data?.data) setSettings({ ...DEFAULT_SETTINGS, ...res.data.data });
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        settings,
        setSettings,
        refreshSettings,
        configStatus,
        loading,
        vaultUnlocked,
        login,
        logout,
        changePassword,
        unlockVault,
        lockVault,
        checkSession,
        getApiErrorMessage,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
