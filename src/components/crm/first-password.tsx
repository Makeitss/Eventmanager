import { useState, type FormEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/crm/auth';
import { replaceMyTemporaryPassword } from '@/lib/team.functions';
import { BrandLogo } from './respi';

/** Se muestra en lugar del CRM hasta que la persona cambia su contraseña temporal. */
export function FirstPassword() {
  const { user, signOut } = useAuth();
  const replace = useServerFn(replaceMyTemporaryPassword);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e: FormEvent) {
    e.preventDefault();
    if (password !== confirmation) { setError('Las contraseñas no coinciden.'); return; }
    setBusy(true);
    setError('');
    const r = await replace({ data: { password } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' }));
    if (!r.ok) { setBusy(false); setError(r.error); return; }
    // Cambiar la contraseña cierra las sesiones anteriores: se entra de nuevo con la nueva.
    const login = await supabase.auth.signInWithPassword({ email: user?.email ?? '', password });
    if (login.error) await signOut();
  }

  return (
    <main className="auth-page">
      <div className="auth-brand"><BrandLogo/></div>
      <section className="auth-form">
        <h1>Crea tu contraseña</h1>
        <p>Entraste con una contraseña temporal. Elige una que solo tú conozcas para continuar.</p>
        <form onSubmit={(e) => void save(e)}>
          <label>Nueva contraseña<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}/></label>
          <label>Confirma la contraseña<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)}/></label>
          {error && <div role="alert" className="form-error">{error}</div>}
          <Button className="w-full" size="lg" type="submit" disabled={busy}>{busy ? <LoaderCircle className="animate-spin"/> : 'Guardar y entrar'}</Button>
        </form>
        <div className="auth-mode"><Button variant="link" onClick={() => void signOut()}>Cerrar sesión</Button></div>
      </section>
    </main>
  );
}
