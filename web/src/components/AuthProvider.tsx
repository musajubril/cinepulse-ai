'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, ResponseMetaHeaders } from '@/lib/api';
import { UserProfile } from '@/lib/types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isPro: boolean;
  lastTelemetry: ResponseMetaHeaders | null;
  setLastTelemetry: (meta: ResponseMetaHeaders | null) => void;
  refreshUser: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastTelemetry, setLastTelemetry] = useState<ResponseMetaHeaders | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await apiRequest<{ user: UserProfile }>('auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  const isPro = Boolean(
    user &&
      user.plan === 'PRO' &&
      (user.subscriptionStatus === 'ACTIVE' || user.subscriptionStatus === 'TRIALING') &&
      (!user.currentPeriodEnd || new Date(user.currentPeriodEnd).getTime() > Date.now()),
  );

  return (
    <AuthContext.Provider
      value={{ user, loading, isPro, lastTelemetry, setLastTelemetry, refreshUser, setUser, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
