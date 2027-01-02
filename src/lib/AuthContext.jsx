import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabaseClient';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);

  const syncAccountLibrary = useCallback(async () => {
    try {
      const { syncWatchHistory } = await import('@/lib/watchHistorySync');
      await syncWatchHistory({ push: true, pull: true });
    } catch (error) {
      console.warn('Supabase library sync will retry on the next playback or refresh:', error);
    }
  }, []);

  const checkUserAuth = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setUser(null);
      setIsAuthenticated(false);
      setIsLoadingAuth(false);
      setAuthChecked(true);
      return null;
    }
    setIsLoadingAuth(true);
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error && error.name !== 'AuthSessionMissingError') throw error;
      const nextUser = data?.user ?? null;
      setUser(nextUser);
      setIsAuthenticated(Boolean(nextUser));
      if (nextUser) void syncAccountLibrary();
      return nextUser;
    } finally {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  }, [syncAccountLibrary]);

  const checkAppState = useCallback(async () => {
    await checkUserAuth();
    return { user };
  }, [checkUserAuth, user]);

  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured || !supabase) {
      setUser(null);
      setIsAuthenticated(false);
      setIsLoadingAuth(false);
      setAuthChecked(true);
      return undefined;
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) console.error('Supabase session check failed:', error);
      const nextUser = data?.session?.user ?? null;
      setUser(nextUser);
      setIsAuthenticated(Boolean(nextUser));
      setIsLoadingAuth(false);
      setAuthChecked(true);
      if (nextUser) void syncAccountLibrary();
    }).catch((error) => {
      if (!active) return;
      console.error('Supabase session check failed:', error);
      setIsLoadingAuth(false);
      setAuthChecked(true);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setIsAuthenticated(Boolean(nextUser));
      setIsLoadingAuth(false);
      setAuthChecked(true);
      if (nextUser) void syncAccountLibrary();
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [syncAccountLibrary]);

  const logout = async (shouldRedirect = false) => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setUser(null);
    setIsAuthenticated(false);
    if (shouldRedirect && typeof window !== 'undefined') window.location.assign('/');
  };

  const navigateToLogin = () => {
    if (typeof window !== 'undefined') window.location.assign('/settings');
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError: null,
      appPublicSettings: null,
      authChecked,
      logout,
      navigateToLogin,
      checkUserAuth,
      checkAppState,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
