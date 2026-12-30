"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  apiRequest,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from "@/lib/api";
import type { User } from "@/types";

interface LoginPayload {
  phone_number: string;
  password: string;
}

interface RegisterPayload {
  phone_number: string;
  full_name: string;
  email?: string;
  default_address?: string;
  password: string;
  password_confirm: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isOperator: boolean;
  isTargetolog: boolean;
  isCourier: boolean;
  isCustomer: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  applyAuthSession: (access: string, refresh: string, user: User) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const profile = await apiRequest<User>("/auth/me/");
      setUser(profile);
      return profile;
    } catch {
      clearAuthTokens();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (payload: LoginPayload): Promise<User> => {
    const res = await apiRequest<{
      access: string;
      refresh: string;
      user: User;
    }>("/auth/login/", {
      method: "POST",
      body: payload,
      auth: false,
    });
    setAuthTokens(res.access, res.refresh);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload: RegisterPayload): Promise<User> => {
    const res = await apiRequest<{
      access: string;
      refresh: string;
      user: User;
    }>("/auth/register/", {
      method: "POST",
      body: payload,
      auth: false,
    });
    setAuthTokens(res.access, res.refresh);
    setUser(res.user);
    return res.user;
  };

  const applyAuthSession = useCallback(
    (access: string, refresh: string, nextUser: User) => {
      setAuthTokens(access, refresh);
      setUser(nextUser);
    },
    []
  );

  const logout = async () => {
    const refresh = getRefreshToken();
    try {
      if (refresh && getAccessToken()) {
        await apiRequest("/auth/logout/", {
          method: "POST",
          body: { refresh },
        });
      }
    } catch {
      // Ignore blacklist errors on expired tokens
    } finally {
      clearAuthTokens();
      setUser(null);
    }
  };

  const isAdmin = Boolean(
    user && (user.role === "ADMIN" || user.role === "SUPERADMIN")
  );
  const isOperator = Boolean(user && user.role === "OPERATOR");
  const isTargetolog = Boolean(user && user.role === "TARGETOLOG");
  const isCourier = Boolean(user && user.role === "COURIER");
  const isCustomer = Boolean(user && user.role === "CUSTOMER");

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin,
        isOperator,
        isTargetolog,
        isCourier,
        isCustomer,
        login,
        register,
        applyAuthSession,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
