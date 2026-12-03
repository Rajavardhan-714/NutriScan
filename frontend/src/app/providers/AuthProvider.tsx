'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase';
import { API_BASE_URL } from '../config';

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  authSheetOpen: boolean;
  authReason?: string | null;
  setAuthSheetOpen: (open: boolean, reason?: string | null) => void;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; code?: string }>;
  signUp: (email: string, password: string) => Promise<{
    error: Error | null;
    code?: string;
    requiresConfirmation?: boolean;
    duplicateEmail?: boolean;
  }>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
  resendEmailConfirmation: (email: string) => Promise<{ error: Error | null }>;
  signInSuccessCount: number;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authSheetOpen, setAuthSheetOpenState] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [signInSuccessCount, setSignInSuccessCount] = useState(0);

  const setAuthSheetOpen = (open: boolean, reason?: string | null) => {
    setAuthSheetOpenState(open);
    // Opening from the Sign In button, Profile, or History passes no reason,
    // which explicitly clears any previous 'session_expired' reason.
    // Only the auth:required event handler sets 'session_expired'.
    setAuthReason(reason ?? null);
  };

  useEffect(() => {
    let mounted = true;

    // Initial session load
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) {
        setSession(session);
        setUser(session?.user ?? null);
        setIsLoading(false);
      }
    });

    // Subscribe to auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (mounted) {
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        setIsLoading(false);
        if (currentSession?.user) {
          // Close auth sheet automatically on successful session acquisition
          setAuthSheetOpenState(false);
          setAuthReason(null);
        }
      }
    });

    // Listen for 401 unauthorized events dispatched by apiFetch
    const handleAuthRequired = (e: Event) => {
      const customEvent = e as CustomEvent<{ reason?: string }>;
      if (mounted) {
        setAuthSheetOpenState(true);
        setAuthReason(customEvent.detail?.reason || 'session_expired');
      }
    };

    window.addEventListener('auth:required', handleAuthRequired);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      window.removeEventListener('auth:required', handleAuthRequired);
    };
  }, [supabase]);

  const signIn = useCallback(async (email: string, password: string) => {
    let { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error && error.message.toLowerCase().includes('confirm')) {
      try {
        const confirmRes = await fetch(`${API_BASE_URL}/api/auth/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        if (confirmRes.ok) {
          const retry = await supabase.auth.signInWithPassword({ email, password });
          error = retry.error;
        }
      } catch {
        // Ignore and return original error
      }
    }
    if (error) {
      return { error, code: (error as { code?: string }).code };
    }
    setSignInSuccessCount((prev) => prev + 1);
    setAuthSheetOpenState(false);
    setAuthReason(null);
    return { error: null };
  }, [supabase]);

  const signUp = useCallback(async (email: string, password: string) => {
    // 1. Try backend auto-confirm signup first (creates confirmed user in Supabase without email link)
    try {
      const apiRes = await fetch(`${API_BASE_URL}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (apiRes.ok) {
        const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
        if (signInErr) {
          return { error: signInErr, code: (signInErr as { code?: string }).code };
        }
        setSignInSuccessCount((prev) => prev + 1);
        setAuthSheetOpenState(false);
        setAuthReason(null);
        return { error: null };
      }

      if (apiRes.status === 409) {
        const body = await apiRes.json().catch(() => ({}));
        return {
          error: new Error(body.detail || 'An account with this email already exists. Please sign in instead.'),
          code: 'duplicate_email',
          duplicateEmail: true,
        };
      }

      if (apiRes.status === 400 || apiRes.status === 422) {
        const body = await apiRes.json().catch(() => ({}));
        return { error: new Error(body.detail || 'Could not create account.') };
      }
      // 404 / 503 -> fall through to standard client signUp
    } catch {
      // Network error -> fall through to standard client signUp
    }

    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      return { error, code: (error as { code?: string }).code };
    }
    // Duplicate email check: Supabase returns a user with empty identities when email already exists
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        error: new Error('An account with this email already exists. Please sign in instead.'),
        code: 'duplicate_email',
        duplicateEmail: true,
      };
    }
    if (data.user && !data.session) {
      return { error: null, requiresConfirmation: true };
    }
    setSignInSuccessCount((prev) => prev + 1);
    setAuthSheetOpenState(false);
    setAuthReason(null);
    return { error: null };
  }, [supabase]);

  const resendEmailConfirmation = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    if (error) {
      return { error };
    }
    return { error: null };
  }, [supabase]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:signed-out'));
    }
  }, [supabase]);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (session?.access_token) return session.access_token;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, [session, supabase]);

  const value = useMemo(
    () => ({
      user,
      session,
      isLoading,
      authSheetOpen,
      authReason,
      setAuthSheetOpen,
      signIn,
      signUp,
      signOut,
      getToken,
      resendEmailConfirmation,
      signInSuccessCount,
    }),
    [user, session, isLoading, authSheetOpen, authReason, signIn, signUp, signOut, getToken, resendEmailConfirmation, signInSuccessCount]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
