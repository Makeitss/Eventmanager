import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
/** Asesor cuya Bandeja mira el administrador. Solo filtra la vista: la sesión y sus permisos no cambian. */
export interface ViewAs { id: string; name: string; lineIds: string[]; }
interface AuthState { user: User | null; ready: boolean; profileReady: boolean; error: string; signOut: () => Promise<void>; role: 'admin' | 'supervisor' | 'advisor' | null; demo: boolean; setDemo: (on: boolean) => void; viewAs: ViewAs | null; setViewAs: (who: ViewAs | null) => void; }
const AuthContext = createContext<AuthState>({ user: null, ready: false, profileReady: false, error: '', signOut: async () => {}, role: null, demo: false, setDemo: () => {}, viewAs: null, setViewAs: () => {} });
export function AuthProvider({ children }: { children: ReactNode }) {
 const [user, setUser] = useState<User | null>(null); const [ready, setReady] = useState(false); const [profileReady, setProfileReady] = useState(false); const [error, setError] = useState(''); const [demo, setDemoState] = useState(false); const [role, setRole] = useState<AuthState['role']>(null); const [viewAs, setViewAs] = useState<ViewAs | null>(null);
 useEffect(() => { setDemoState(window.localStorage.getItem('alvagara-demo') === '1'); }, []);
 const setDemo = (on: boolean) => { if (on) window.localStorage.setItem('alvagara-demo', '1'); else window.localStorage.removeItem('alvagara-demo'); setDemoState(on); setViewAs(null); };
 const loadedId = useRef<string | null>(null);
 useEffect(() => {
  let run = 0; // Solo cuenta la última carga: descarta respuestas de una sesión anterior.
  async function sync() {
   const current = ++run;
   const { data, error: userError } = await supabase.auth.getUser(); if (current !== run) return;
   loadedId.current = null; setUser(data.user); setReady(true); setProfileReady(false); setError(''); setRole(null); setViewAs(null);
   if (!data.user || userError) return;
   const result = await supabase.rpc('initialize_crm_profile'); if (current !== run) return;
   if (result.error) { setError(result.error.message); return; }
   const r = await supabase.from('user_roles').select('role').eq('user_id', data.user.id); if (current !== run) return;
   const roles = (r.data ?? []).map(x => x.role); setRole(roles.includes('admin') ? 'admin' : roles.includes('supervisor') ? 'supervisor' : roles.includes('advisor') ? 'advisor' : null);
   loadedId.current = data.user.id; setProfileReady(true);
  }
  const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
   // Supabase repite SIGNED_IN y TOKEN_REFRESHED al volver a la pestaña. Con el mismo usuario no se recarga el perfil: hacerlo desmonta la pantalla y borra lo escrito.
   if (session && session.user.id === loadedId.current) { setUser(session.user); return; }
   queueMicrotask(() => { void sync(); });
  });
  void sync();
  return () => { run = -1; listener.subscription.unsubscribe(); };
 }, []);
 return <AuthContext.Provider value={{ user, ready, profileReady, error, signOut: async () => { await supabase.auth.signOut(); loadedId.current = null; setUser(null); setRole(null); setViewAs(null); }, role, demo: demo && !user, setDemo, viewAs: role === 'admin' || (demo && !user) ? viewAs : null, setViewAs }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
