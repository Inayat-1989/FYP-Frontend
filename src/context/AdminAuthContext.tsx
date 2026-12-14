import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import {
  fetchAdminMe,
  logoutAdmin,
  type AdminRole,
  type AdminSessionInfo,
  type AdminUser,
  type PinLoginResponse,
} from "../api/accounts";
import {
  clearStoredAdminTokens,
  getStoredAdminToken,
  setStoredAdminRefreshToken,
  setStoredAdminToken,
} from "../api/client";

interface AdminAuthContextValue {
  user: AdminUser | null;
  session: AdminSessionInfo | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isCreator: boolean;
  isSuperAdminOrAbove: boolean;
  isElectionManagerOrAbove: boolean;
  hasRole: (...roles: AdminRole[]) => boolean;
  completeLogin: (payload: PinLoginResponse) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [session, setSession] = useState<AdminSessionInfo | null>(null);
  const needsAdminCheck = location.pathname.startsWith("/admin") && location.pathname !== "/admin/login";
  const [hasChecked, setHasChecked] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  const refreshProfile = useCallback(async () => {
    try {
      const data = await fetchAdminMe();
      setUser(data.user);
      setSession(data.session);
    } catch {
      setUser(null);
      setSession(null);
      clearStoredAdminTokens();
    } finally {
      setHasChecked(true);
    }
  }, []);

  useEffect(() => {
    const shouldCheck = needsAdminCheck || Boolean(getStoredAdminToken());
    if (!shouldCheck || hasChecked) {
      return;
    }

    let active = true;
    setIsChecking(true);
    void (async () => {
      try {
        const data = await fetchAdminMe();
        if (active) {
          setUser(data.user);
          setSession(data.session);
        }
      } catch {
        if (active) {
          setUser(null);
          setSession(null);
          setStoredAdminToken(null);
        }
      } finally {
        if (active) {
          setHasChecked(true);
          setIsChecking(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [needsAdminCheck, hasChecked]);

  const completeLogin = useCallback(async (payload: PinLoginResponse) => {
    setStoredAdminToken(payload.access_token);
    if (payload.refresh_token) {
      setStoredAdminRefreshToken(payload.refresh_token);
    }
    setUser(payload.user);
    setHasChecked(true);
    try {
      const me = await fetchAdminMe();
      setUser(me.user);
      setSession(me.session);
    } catch {
      setSession(null);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutAdmin();
    } catch {
      // Ignore network/already-revoked errors during logout cleanup.
    } finally {
      clearStoredAdminTokens();
      setUser(null);
      setSession(null);
      setHasChecked(true);
    }
  }, []);

  const effectiveLoading = isChecking || (needsAdminCheck && !hasChecked);

  const value = useMemo<AdminAuthContextValue>(() => {
    const role = user?.role ?? null;
    return {
      user,
      session,
      isAuthenticated: Boolean(user),
      isLoading: effectiveLoading,
      isCreator: role === "CREATOR_SUPERUSER",
      isSuperAdminOrAbove: role === "CREATOR_SUPERUSER" || role === "SUPER_ADMIN",
      isElectionManagerOrAbove:
        role === "CREATOR_SUPERUSER" || role === "SUPER_ADMIN" || role === "ELECTION_MANAGER",
      hasRole: (...roles: AdminRole[]) => (role ? roles.includes(role) : false),
      completeLogin,
      refreshProfile,
      logout,
    };
  }, [user, session, effectiveLoading, completeLogin, refreshProfile, logout]);

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  }
  return ctx;
}
