import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
interface AuthState { user: User | null; ready: boolean; profileReady: boolean; error: string; signOut: () => Promise<void>; demo: boolean; setDemo: (on: boolean) => void; }
const AuthContext = createContext<AuthState>({ user: null, ready: false, profileReady: false, error: '', signOut: async () => {}, demo: false, setDemo: () => {} });
export function AuthProvider({ children }: { children: ReactNode }) {
 const [user, setUser] = useState<User | null>(null); const [ready, setReady] = useState(false); const [profileReady, setProfileReady] = useState(false); const [error, setError] = useState(''); const [demo, setDemoState] = useState(false);
 useEffect(() => { setDemoState(window.localStorage.getItem('alvagara-demo') === '1'); }, []);
 const setDemo = (on: boolean) => { if (on) window.localStorage.setItem('alvagara-demo', '1'); else window.localStorage.removeItem('alvagara-demo'); setDemoState(on); };
 useEffect(() => {
  let live = true;
  async function sync() { const { data, error: userError } = await supabase.auth.getUser(); if (!live) return; setUser(data.user); setReady(true); setProfileReady(false); setError(''); if (data.user && !userError) { const result = await supabase.rpc('initialize_crm_profile'); if (!live) return; if (result.error) setError(result.error.message); else setProfileReady(true); } }
  const { data: listener } = supabase.auth.onAuthStateChange(() => { queueMicrotask(() => { void sync(); }); }); void sync();
  return () => { live = false; listener.subscription.unsubscribe(); };
 }, []);
 return <AuthContext.Provider value={{ user, ready, profileReady, error, signOut: async () => { await supabase.auth.signOut(); setUser(null); }, demo: demo && !user, setDemo }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
