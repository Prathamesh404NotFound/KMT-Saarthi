import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';

export type UserRole = 'passenger' | 'driver' | 'operator' | 'admin';

export interface AdminUser {
  email: string;
  role: UserRole;
  displayName?: string;
  expiresAt: string;
}

export interface AuthStatusInfo {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  demoMode: boolean;
}

interface AuthContextValue {
  admin: AdminUser | null;
  token: string | null;
  authStatus: AuthStatusInfo | null;
  isCheckingStatus: boolean;
  refreshAuthStatus: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ok: boolean; error?: string}>;
  loginAsDemoRole: (role: UserRole) => Promise<{ok: boolean; role?: UserRole; error?: string}>;
  bootstrapAdmin: (email: string, password: string) => Promise<{ok: boolean; error?: string}>;
  logout: () => Promise<void>;
  adminFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Holds verified session Bearer token strictly in React memory (never localStorage/sessionStorage)
 * to eliminate token theft via persistent storage on shared devices.
 */
export const AuthProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusInfo | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState<boolean>(true);

  const refreshAuthStatus = useCallback(async () => {
    setIsCheckingStatus(true);
    try {
      const res = await fetch('/api/admin/auth/status');
      if (res.ok) {
        const data = (await res.json()) as AuthStatusInfo;
        setAuthStatus(data);
      }
    } catch {
      // Offline or unreachable
    } finally {
      setIsCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email, password}),
      });
      const data = (await res.json()) as {token?: string; admin?: AdminUser; error?: string};
      if (!res.ok || !data.token || !data.admin) {
        return {ok: false, error: data.error || 'Authentication failed.'};
      }
      setToken(data.token);
      setAdmin(data.admin);
      return {ok: true};
    } catch {
      return {ok: false, error: 'Unable to reach authentication server.'};
    }
  }, []);

  const loginAsDemoRole = useCallback(async (role: UserRole) => {
    try {
      const res = await fetch('/api/admin/auth/demo-login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({role}),
      });
      const data = (await res.json()) as {token?: string; admin?: AdminUser; error?: string};
      if (!res.ok || !data.token || !data.admin) {
        return {ok: false, error: data.error || 'Demo login failed.'};
      }
      setToken(data.token);
      setAdmin(data.admin);
      return {ok: true, role: data.admin.role};
    } catch {
      return {ok: false, error: 'Unable to reach authentication server.'};
    }
  }, []);

  const bootstrapAdmin = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await fetch('/api/admin/auth/bootstrap', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({email, password}),
        });
        const data = (await res.json()) as {token?: string; admin?: AdminUser; error?: string};
        if (!res.ok || !data.token || !data.admin) {
          return {ok: false, error: data.error || 'Setup failed.'};
        }
        setToken(data.token);
        setAdmin(data.admin);
        await refreshAuthStatus();
        return {ok: true};
      } catch {
        return {ok: false, error: 'Unable to reach authentication server.'};
      }
    },
    [refreshAuthStatus]
  );

  const logout = useCallback(async () => {
    if (token) {
      try {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: {Authorization: `Bearer ${token}`},
        });
      } catch {
        // Ignore logout network error
      }
    }
    setToken(null);
    setAdmin(null);
  }, [token]);

  const adminFetch = useCallback(
    async (input: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (!headers.has('Content-Type') && init?.body) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(input, {...init, headers});
      if (res.status === 401) {
        setToken(null);
        setAdmin(null);
      }
      return res;
    },
    [token]
  );

  const value = useMemo(
    () => ({
      admin,
      token,
      authStatus,
      isCheckingStatus,
      refreshAuthStatus,
      login,
      loginAsDemoRole,
      bootstrapAdmin,
      logout,
      adminFetch,
    }),
    [
      admin,
      token,
      authStatus,
      isCheckingStatus,
      refreshAuthStatus,
      login,
      loginAsDemoRole,
      bootstrapAdmin,
      logout,
      adminFetch,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
