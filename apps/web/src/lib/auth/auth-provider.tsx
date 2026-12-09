"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { User } from "@/types/api";
import {
  getCurrentUser,
  updateCurrentUser,
  type UpdateProfileInput,
} from "@/lib/api/users";
import {
  login as loginRequest,
  register as registerRequest,
  logout as logoutRequest,
  logoutAll as logoutAllRequest,
  type LoginInput,
  type RegisterInput,
} from "@/lib/api/auth";
import { useToast } from "@/lib/toast/toast-provider";
import {
  clearTokens,
  readAccessToken,
  readRefreshToken,
  UNAUTHORIZED_EVENT,
  writeTokens,
} from "./token";

type AuthStatus = "loading" | "authenticated" | "anonymous";

interface AuthState {
  status: AuthStatus;
  user: User | null;
}

interface AuthContextValue extends AuthState {
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  updateProfile: (input: UpdateProfileInput) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const anonymousState: AuthState = { status: "anonymous", user: null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    status: "loading",
    user: null,
  });
  const { toast } = useToast();
  const lastUnauthorizedAt = useRef(0);

  useEffect(() => {
    if (!readAccessToken() && !readRefreshToken()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Sync auth state with the browser token store.
      setState(anonymousState);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    getCurrentUser(controller.signal)
      .then((user) => {
        if (!cancelled) {
          setState({ status: "authenticated", user });
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearTokens();
          setState(anonymousState);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearTokens();
      setState(anonymousState);

      const now = Date.now();

      if (now - lastUnauthorizedAt.current > 4_000) {
        lastUnauthorizedAt.current = now;
        toast({
          title: "Session expired",
          description: "Please sign in again to continue.",
          variant: "error",
        });
      }
    };

    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);

    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, [toast]);

  const loadAuthenticatedUser = useCallback(async () => {
    const user = await getCurrentUser();
    setState({ status: "authenticated", user });
    return user;
  }, []);

  const login = useCallback(
    async (input: LoginInput) => {
      const response = await loginRequest(input);
      writeTokens(response.accessToken, response.refreshToken);

      try {
        return await loadAuthenticatedUser();
      } catch (error) {
        clearTokens();
        setState(anonymousState);
        throw error;
      }
    },
    [loadAuthenticatedUser],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const response = await registerRequest(input);
      writeTokens(response.accessToken, response.refreshToken);

      try {
        return await loadAuthenticatedUser();
      } catch (error) {
        clearTokens();
        setState(anonymousState);
        throw error;
      }
    },
    [loadAuthenticatedUser],
  );

  const logout = useCallback(async () => {
    const refreshToken = readRefreshToken();

    try {
      if (refreshToken) {
        await logoutRequest(refreshToken);
      }
    } catch {
      // Local logout should still succeed if the API request fails.
    } finally {
      clearTokens();
      setState(anonymousState);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await logoutAllRequest();
    } catch {
      // Local logout should still succeed if the request fails.
    } finally {
      clearTokens();
      setState(anonymousState);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!readAccessToken() && !readRefreshToken()) {
      setState(anonymousState);
      return null;
    }

    try {
      return await loadAuthenticatedUser();
    } catch {
      clearTokens();
      setState(anonymousState);
      return null;
    }
  }, [loadAuthenticatedUser]);

  const updateProfile = useCallback(async (input: UpdateProfileInput) => {
    const user = await updateCurrentUser(input);
    setState({ status: "authenticated", user });
    return user;
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      updateProfile,
    }),
    [state, login, register, logout, logoutAll, refreshUser, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }

  return context;
}
