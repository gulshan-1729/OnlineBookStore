import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { setAccessToken, setSessionExpiredHandler } from "../api/client";
import * as authService from "../services/authService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { access } = await authService.refreshSession();
        setAccessToken(access);
        const me = await authService.fetchMe();
        if (active) setUser(me);
      } catch {
        setAccessToken(null);
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    return () => setSessionExpiredHandler(null);
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    setAccessToken(data.access);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    setAccessToken(data.access);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // The session may already be gone server-side; clearing locally is enough.
    }
    setAccessToken(null);
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const updated = await authService.updateProfile(payload);
    setUser(updated);
    return updated;
  }, []);

  const changePassword = useCallback(async (payload) => {
    const result = await authService.changePassword(payload);
    setAccessToken(null);
    setUser(null);
    return result;
  }, []);

  const value = useMemo(
    () => ({ user, initializing, login, register, logout, updateProfile, changePassword }),
    [user, initializing, login, register, logout, updateProfile, changePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}