'use client';

import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase';

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  authSheetOpen: boolean;
  setAuthSheetOpen: (open: boolean) => void;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{
    error: Error | null;
    requiresConfirmation?: boolean;
    duplicateEmail?: boolean;
  }>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);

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
          setAuthSheetOpen(false);
        }
      }
    });

    // Listen for 401 unauthorized events dispatched by apiFetch
    const handleAuthRequired = () => {
      if (mounted) {
        setAuthSheetOpen(true);
      }
    };

    window.addEventListener('auth:required', handleAuthRequired);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      window.removeEventListener('auth:required', handleAuthRequired);
    };
  }, [supabase]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return { error };
    }
    setAuthSheetOpen(false);
    return { error: null };
  };

  const signUp = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      return { error };
    }
    // Duplicate email check: Supabase returns a user with empty identities when email already exists
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        error: new Error('An account with this email already exists. Please sign in instead.'),
        duplicateEmail: true,
      };
    }
    if (data.user && !data.session) {
      return { error: null, requiresConfirmation: true };
    }
    setAuthSheetOpen(false);
    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:signed-out'));
    }
  };

  const getToken = async (): Promise<string | null> => {
    if (session?.access_token) return session.access_token;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  };

  const value = useMemo(
    () => ({
      user,
      session,
      isLoading,
      authSheetOpen,
      setAuthSheetOpen,
      signIn,
      signUp,
      signOut,
      getToken,
    }),
    [user, session, isLoading, authSheetOpen]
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
