import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  adminCheckError: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  recheckAdmin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [adminCheckError, setAdminCheckError] = useState<string | null>(null);

  const verifyAdmin = useCallback(async (currentUser: User | null) => {
    if (!supabase || !currentUser) {
      setIsAdmin(false);
      setAdminCheckError(null);
      return;
    }

    try {
      setAdminCheckError(null);
      const { data, error } = await supabase
        .from('admins')
        .select('user_id')
        .eq('user_id', currentUser.id)
        .maybeSingle();

      if (error) {
        setIsAdmin(false);
        setAdminCheckError(error.message);
        return;
      }

      setIsAdmin(Boolean(data?.user_id));
    } catch (err) {
      setIsAdmin(false);
      setAdminCheckError(err instanceof Error ? err.message : 'Unable to verify admin access.');
    }
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const initialize = async () => {
      try {
        const {
          data: { session: initialSession },
        } = await client.auth.getSession();

        if (!mounted) return;
        setSession(initialSession);
        setUser(initialSession?.user ?? null);

        if (initialSession?.user) {
          await verifyAdmin(initialSession.user);
        } else {
          setIsAdmin(false);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void initialize();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        setLoading(true);
        void verifyAdmin(nextSession.user).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setIsAdmin(false);
        setAdminCheckError(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [verifyAdmin]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return { error: 'Supabase is not configured.' };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { error: error.message };
    }
    if (data.user) {
      await verifyAdmin(data.user);
    }
    return { error: null };
  }, [verifyAdmin]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setIsAdmin(false);
    setAdminCheckError(null);
  }, []);

  const recheckAdmin = useCallback(async () => {
    setLoading(true);
    await verifyAdmin(user);
    setLoading(false);
  }, [user, verifyAdmin]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        isAdmin,
        loading,
        adminCheckError,
        signIn,
        signOut,
        recheckAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
