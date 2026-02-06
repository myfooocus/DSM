import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { supabase, Profile } from '@/lib/supabase';

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, name: string, role?: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  isAdmin: boolean;
  isLeader: boolean;
  isOnHold: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch profile for a user - returns null if deleted or not found
  async function fetchProfile(authUser: User): Promise<Profile | null> {
    try {
      const { data: existingProfile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      if (error) {
        console.error('Error fetching profile:', error);
        return null;
      }

      if (existingProfile) {
        // Check if user is soft deleted
        if (existingProfile.deleted_at) {
          return null;
        }
        return existingProfile;
      }

      // Profile doesn't exist - create one with defaults
      const userName = authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'User';
      
      const { data: newProfile, error: insertError } = await supabase
        .from('profiles')
        .insert({
          id: authUser.id,
          email: authUser.email || '',
          name: userName,
          role: 'member',
          status: 'active',
          can_import_export: false
        })
        .select()
        .single();

      if (insertError) {
        console.error('Failed to create profile:', insertError);
        return null;
      }
      return newProfile;
    } catch (err) {
      console.error('Error in fetchProfile:', err);
      return null;
    }
  }

  // Load user on mount
  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        
        if (!mounted) return;
        
        if (authUser) {
          const userProfile = await fetchProfile(authUser);
          if (!mounted) return;
          
          if (userProfile) {
            setUser(authUser);
            setProfile(userProfile);
          } else {
            // Profile is deleted or couldn't be created - sign out
            await supabase.auth.signOut();
            setUser(null);
            setProfile(null);
          }
        } else {
          setUser(null);
          setProfile(null);
        }
      } catch (err) {
        console.error('Error loading user:', err);
        if (mounted) {
          setUser(null);
          setProfile(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadUser();

    // Listen for auth changes - DO NOT do async work here directly
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setProfile(null);
      } else if (event === 'SIGNED_IN' && session?.user) {
        // Defer profile loading to avoid race conditions
        fetchProfile(session.user).then(userProfile => {
          if (mounted) {
            if (userProfile) {
              setUser(session.user);
              setProfile(userProfile);
            } else {
              supabase.auth.signOut();
              setUser(null);
              setProfile(null);
            }
          }
        });
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, password: string) {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return { error: error as Error };
      }
      
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (authUser) {
        const userProfile = await fetchProfile(authUser);
        if (!userProfile) {
          await supabase.auth.signOut();
          return { error: new Error('Your account has been deleted or is inactive. Please contact an administrator.') };
        }
        setUser(authUser);
        setProfile(userProfile);
      }
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  }

  async function signUp(email: string, password: string, name: string, role = 'member') {
    try {
      const { data, error } = await supabase.auth.signUp({ 
        email, 
        password,
        options: { data: { name } }
      });
      if (error) {
        return { error: error as Error };
      }
      if (data.user) {
        await supabase.from('profiles').insert({
          id: data.user.id,
          email,
          name,
          role,
          status: 'active',
          can_import_export: role === 'admin'
        });
      }
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  }

  async function signOut() {
    try {
      await supabase.auth.signOut();
    } finally {
      setUser(null);
      setProfile(null);
    }
  }

  const isAdmin = profile?.role === 'admin';
  const isLeader = profile?.role === 'leader' || profile?.role === 'admin';
  const isOnHold = profile?.account_status === 'on_hold' || profile?.account_status === 'suspended';

  async function refreshProfile() {
    if (user) {
      const userProfile = await fetchProfile(user);
      if (userProfile) setProfile(userProfile);
    }
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signUp, signOut, isAdmin, isLeader, isOnHold, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
