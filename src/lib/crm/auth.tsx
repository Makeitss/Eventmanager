import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
/** Asesor cuya Bandeja mira el administrador. Solo filtra la vista: la sesión y sus permisos no cambian. */
export interface ViewAs { id: string; name: string; lineIds: string[]; }
interface AuthState { user: User | null; /** Ya se sabe si hay sesión. */ ready: boolean; profileReady: boolean; /** Se está cerrando la sesión. */ leaving: boolean; error: string; signOut: () => Promise<void>; role: 'admin' | 'supervisor' | 'advisor' | null; viewAs: ViewAs | null; setViewAs: (who: ViewAs | null) => void; }
const AuthContext = createContext<AuthState>({ user: null, ready: false, profileReady: false, leaving: false, error: '', signOut: async () => {}, role: null, viewAs: null, setViewAs: () => {} });
export function AuthProvider({ children }: { children: ReactNode }) {
 const [user, setUser] = useState<User | null>(null); const [ready, setReady] = useState(false); const [profileReady, setProfileReady] = useState(false); const [leaving, setLeaving] = useState(false); const [error, setError] = useState(''); const [role, setRole] = useState<AuthState['role']>(null); const [viewAs, setViewAs] = useState<ViewAs | null>(null);
 // Retira la marca de la antigua demostración; ya no existe ninguna vista con datos ficticios.
 useEffect(() => { window.localStorage.removeItem('alvagara-demo'); }, []);
 const loadedId = useRef<string | null>(null); const loadingId = useRef<string | null>(null);
 useEffect(() => {
  let run = 0; // Solo cuenta la última carga: descarta respuestas de una sesión anterior.
  async function sync(expected: string | null = null) {
   const current = ++run; loadingId.current = expected;
   try { await load(current); } finally { if (current === run) loadingId.current = null; }
  }
  async function load(current: number) {
   const { data, error: userError } = await supabase.auth.getUser(); if (current !== run) return;
   loadedId.current = null; setUser(data.user); setReady(true); setProfileReady(false); setError(''); setRole(null); setViewAs(null);
   if (!data.user || userError) return; loadingId.current = data.user.id;
   const id = data.user.id; const readRoles = async () => ((await supabase.from('user_roles').select('role').eq('user_id', id)).data ?? []).map(x => x.role);
   const [result, first] = await Promise.all([supabase.rpc('initialize_crm_profile'), readRoles()]); if (current !== run) return;
   if (result.error) { setError(result.error.message); return; }
   // La primera vez, el rol nace con el perfil: si llegó vacío se lee de nuevo.
   const roles = first.length ? first : await readRoles(); if (current !== run) return;
   setRole(roles.includes('admin') ? 'admin' : roles.includes('supervisor') ? 'supervisor' : roles.includes('advisor') ? 'advisor' : null);
   loadedId.current = id; setProfileReady(true);
  }
  const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
   if (event === 'INITIAL_SESSION') return; // Ya la carga el sync() de abajo.
   // Supabase repite SIGNED_IN y TOKEN_REFRESHED al volver a la pestaña. Con el mismo usuario no se recarga el perfil: hacerlo desmonta la pantalla y borra lo escrito.
   if (session && session.user.id === loadedId.current) { setUser(session.user); return; }
   queueMicrotask(() => {
    if (session && session.user.id === loadingId.current) return; // Ya se está cargando: empezar de nuevo solo alarga la espera.
    if (session) setReady(false); // Al entrar: sin esto se asoma «Inicia sesión» mientras llega el usuario.
    void sync(session?.user.id);
   });
  });
  void sync();
  return () => { run = -1; listener.subscription.unsubscribe(); };
 }, []);
 return <AuthContext.Provider value={{ user, ready, profileReady, leaving, error, signOut: async () => { setLeaving(true); try { await supabase.auth.signOut(); } finally { setLeaving(false); } loadedId.current = null; setUser(null); setRole(null); setViewAs(null); }, role, viewAs: role === 'admin' ? viewAs : null, setViewAs }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
