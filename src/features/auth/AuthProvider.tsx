import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useErpApi } from '../../services/api/ApiClientContext';
import { isErpApiError } from '../../services/api/errors';
import type { Permission, SessionDto } from '../../services/api/types';
import { checkPermissions } from './permissions';

interface AuthContextValue {
  session: SessionDto | null;
  isLoadingSession: boolean;
  reauthRequired: boolean;
  login: (username: string, password: string) => Promise<SessionDto>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  hasPermission: (permission: Permission | readonly Permission[], requireAll?: boolean) => boolean;
  notifyApiError: (error: unknown) => boolean; // returns true if error was UNAUTHENTICATED
  requestReauth: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{
  children: React.ReactNode;
  initialSession?: SessionDto | null;
}> = ({ children, initialSession = null }) => {
  const api = useErpApi();
  const [session, setSession] = useState<SessionDto | null>(initialSession);
  const [isLoadingSession, setIsLoadingSession] = useState(!initialSession);
  const [reauthRequired, setReauthRequired] = useState(false);

  const refreshSession = useCallback(async () => {
    setIsLoadingSession(true);
    try {
      const res = await api.getSession();
      setSession(res.data);
      setReauthRequired(false);
    } catch (err) {
      if (isErpApiError(err) && err.code === 'UNAUTHENTICATED') {
        setSession((prev) => {
          if (prev) {
            setReauthRequired(true);
            return prev;
          }
          return null;
        });
      }
    } finally {
      setIsLoadingSession(false);
    }
  }, [api]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (username: string, password: string): Promise<SessionDto> => {
      const res = await api.login({ username, password });
      setSession(res.data);
      setReauthRequired(false);
      return res.data;
    },
    [api],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setSession(null);
      setReauthRequired(false);
    }
  }, [api]);

  const hasPermission = useCallback(
    (permission: Permission | readonly Permission[], requireAll = false) => {
      return checkPermissions(session?.permissions, permission, requireAll);
    },
    [session],
  );

  const notifyApiError = useCallback((error: unknown): boolean => {
    if (isErpApiError(error) && error.code === 'UNAUTHENTICATED') {
      setReauthRequired(true);
      return true;
    }
    return false;
  }, []);

  const requestReauth = useCallback(() => {
    setReauthRequired(true);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        isLoadingSession,
        reauthRequired,
        login,
        logout,
        refreshSession,
        hasPermission,
        notifyApiError,
        requestReauth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
