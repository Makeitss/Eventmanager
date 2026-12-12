import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
interface AuthState { user: User | null; ready: boolean; profileReady: boolean; error: string; signOut: () => Promise<void>; role: 'admin' | 'supervisor' | 'advisor' | null; demo: boolean; setDemo: (on: boolean) => void; }
const AuthContext = createContext<AuthState>({ user: null, ready: false, profileReady: false, error: '', signOut: async () => {}, role: null, demo: false, setDemo: () => {} });
export function AuthProvider({ children }: { children: ReactNode }) {
 const [user, setUser] = useState<User | null>(null); const [ready, setReady] = useState(false); const [profileReady, setProfileReady] = useState(false); const [error, setError] = useState(''); const [demo, setDemoState] = useState(false); const [role, setRole] = useState<AuthState['role']>(null);
 useEffect(() => { setDemoState(window.localStorage.getItem('alvagara-demo') === '1'); }, []);
 const setDemo = (on: boolean) => { if (on) window.localStorage.setItem('alvagara-demo', '1'); else window.localStorage.removeItem('alvagara-demo'); setDemoState(on); };
 useEffect(() => {
  let live = true;
  async function sync() { const { data, error: userError } = await supabase.auth.getUser(); if (!live) return; setUser(data.user); setReady(true); setProfileReady(false); setError(''); setRole(null); if (data.user && !userError) { const result = await supabase.rpc('initialize_crm_profile'); if (!live) return; if (result.error) setError(result.error.message); else { const r = await supabase.from('user_roles').select('role').eq('user_id', data.user.id); if (!live) return; const roles = (r.data ?? []).map(x => x.role); setRole(roles.includes('admin') ? 'admin' : roles.includes('supervisor') ? 'supervisor' : roles.includes('advisor') ? 'advisor' : null); setProfileReady(true); } } }
  const { data: listener } = supabase.auth.onAuthStateChange(() => { queueMicrotask(() => { void sync(); }); }); void sync();
  return () => { live = false; listener.subscription.unsubscribe(); };
 }, []);
 return <AuthContext.Provider value={{ user, ready, profileReady, error, signOut: async () => { await supabase.auth.signOut(); setUser(null); setRole(null); }, role, demo: demo && !user, setDemo }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
