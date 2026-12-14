import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Copy, Eye, KeyRound, Pencil, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/crm/auth';
import { demoTeam, memberInput, memberUpdate, ROLES, type TeamData, type TeamMember } from '@/lib/team';
import { createTeamMember, getTeam, resetTeamPassword, updateTeamMember } from '@/lib/team.functions';

const FAILED = { ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' };

export function Team() {
  const { user, role, demo, setViewAs } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const loadTeam = useServerFn(getTeam);
  const resetPassword = useServerFn(resetTeamPassword);
  const queryKey = ['crm-team', user?.id];
  const { data: loaded, error } = useQuery({
    queryKey,
    enabled: !!user && role === 'admin',
    queryFn: async () => {
      const r = await loadTeam();
      if (!r.ok) throw new Error(r.error);
      return r.data;
    },
  });
  const team = user ? loaded : demo ? demoTeam : undefined;
  const [editing, setEditing] = useState<TeamMember | 'new' | null>(null);
  const [resetting, setResetting] = useState<TeamMember | null>(null);
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<{ username: string; password: string } | null>(null);
  const lineNames = (m: TeamMember) => team?.lines.filter((l) => m.lineIds.includes(l.id)).map((l) => l.name).join(', ') || 'Sin línea';

  async function confirmReset() {
    if (!resetting) return;
    setBusy(true);
    const r = await resetPassword({ data: { userId: resetting.id } }).catch(() => FAILED);
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    setCredentials({ username: resetting.username, password: r.data });
    setResetting(null);
    void queryClient.invalidateQueries({ queryKey });
  }

  return (
    <main className="standard-page">
      <div className="page-heading">
        <div><h1>Equipo</h1><p>Quién entra a respondo y qué chats puede ver.</p></div>
        <Button disabled={!user || !team} onClick={() => setEditing('new')}><UserPlus size={16}/>Crear cuenta</Button>
      </div>
      {demo && <p className="settings-message">Vista de ejemplo: puedes probar «Ver como», pero no crear ni cambiar cuentas.</p>}
      {error ? <p role="alert" className="settings-message">{error.message}</p> : !team ? <p className="settings-message">Cargando equipo…</p> : (
        <div className="table-scroll">
          <table className="crm-table">
            <thead><tr><th>Persona</th><th>Rol</th><th>Líneas</th><th>Estado</th><th>Último ingreso</th><th/></tr></thead>
            <tbody>
              {team.members.map((m) => (
                <tr key={m.id}>
                  <td><strong>{m.name}{m.self && ' (tú)'}</strong><small>{m.username}</small></td>
                  <td>{ROLES[m.role]}</td>
                  <td>{m.role === 'advisor' ? lineNames(m) : 'Todas'}</td>
                  <td>{!m.active ? 'Desactivada' : m.mustChangePassword ? 'Debe cambiar la contraseña' : 'Activa'}</td>
                  <td>{m.lastSignInAt ? new Date(m.lastSignInAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' }) : 'Sin datos'}</td>
                  <td>
                    <div className="team-actions">
                      {m.role === 'advisor' && m.active && (
                        <Button variant="outline" size="sm" onClick={() => { setViewAs({ id: m.id, name: m.name, lineIds: m.lineIds }); void navigate({ to: '/app' }); }}><Eye size={14}/>Ver como</Button>
                      )}
                      {!m.self && <>
                        <Button variant="ghost" size="icon" title={`Editar a ${m.name}`} disabled={!user} onClick={() => setEditing(m)}><Pencil size={15}/></Button>
                        <Button variant="ghost" size="icon" title={`Restablecer la contraseña de ${m.name}`} disabled={!user} onClick={() => setResetting(m)}><KeyRound size={15}/></Button>
                      </>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && team && (
        <MemberDialog
          member={editing === 'new' ? null : editing}
          lines={team.lines}
          onClose={() => setEditing(null)}
          onSaved={(created) => { setEditing(null); setCredentials(created); void queryClient.invalidateQueries({ queryKey }); }}
        />
      )}
      <Dialog open={!!resetting} onOpenChange={(open) => { if (!open) setResetting(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restablecer contraseña</DialogTitle>
            <DialogDescription>La contraseña actual de {resetting?.name} dejará de servir y su sesión se cerrará. Recibirás una temporal para entregarle.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setResetting(null)}>Cancelar</Button>
            <Button disabled={busy} onClick={() => void confirmReset()}>Restablecer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!credentials} onOpenChange={(open) => { if (!open) setCredentials(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Contraseña temporal</DialogTitle>
            <DialogDescription>Entrégasela en persona o por un canal privado. No se volverá a mostrar, y al entrar deberá cambiarla.</DialogDescription>
          </DialogHeader>
          <dl className="credentials"><div><dt>Usuario</dt><dd>{credentials?.username}</dd></div><div><dt>Contraseña</dt><dd>{credentials?.password}</dd></div></dl>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { navigator.clipboard.writeText(`Usuario: ${credentials?.username}\nContraseña temporal: ${credentials?.password}`).then(() => toast.success('Datos copiados'), () => toast.error('No se pudo copiar. Escríbelos a mano.')); }}><Copy size={15}/>Copiar</Button>
            <Button onClick={() => setCredentials(null)}>Listo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function MemberDialog({ member, lines, onClose, onSaved }: { member: TeamMember | null; lines: TeamData['lines']; onClose: () => void; onSaved: (created: { username: string; password: string } | null) => void }) {
  const create = useServerFn(createTeamMember);
  const update = useServerFn(updateTeamMember);
  const [form, setForm] = useState({ name: member?.name ?? '', username: '', role: member?.role ?? 'advisor', lineIds: member?.lineIds ?? [], active: member?.active ?? true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e: FormEvent) {
    e.preventDefault();
    setError('');
    const parsed = member ? memberUpdate.safeParse({ ...form, userId: member.id }) : memberInput.safeParse(form);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setBusy(true);
    const r = await ('userId' in parsed.data ? update({ data: parsed.data }) : create({ data: parsed.data })).catch(() => FAILED);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    toast.success(member ? 'Cuenta actualizada' : 'Cuenta creada');
    onSaved(r.data !== null && 'username' in parsed.data ? { username: parsed.data.username, password: r.data } : null);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{member ? `Editar a ${member.name}` : 'Crear cuenta'}</DialogTitle>
          <DialogDescription>{member ? 'Los cambios de acceso se aplican de inmediato.' : 'Se creará una contraseña temporal que la persona deberá cambiar al entrar.'}</DialogDescription>
        </DialogHeader>
        <form className="member-form" onSubmit={(e) => void save(e)}>
          <label>Nombre<input required value={form.name} autoComplete="off" onChange={(e) => setForm({ ...form, name: e.target.value })}/></label>
          {!member && <label>Usuario<input required value={form.username} autoComplete="off" autoCapitalize="none" placeholder="por ejemplo, sofiaalvagara" onChange={(e) => setForm({ ...form, username: e.target.value })}/></label>}
          <label>Rol<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as TeamMember['role'] })}>{Object.entries(ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          {form.role !== 'advisor' && <p>{form.role === 'admin' ? 'Puede verlo y cambiarlo todo, incluido el equipo.' : 'Puede ver todos los chats, pero no gestiona el equipo.'}</p>}
          <fieldset>
            <legend>Líneas a su cargo</legend>
            {lines.map((l) => <label key={l.id}><input type="checkbox" checked={form.lineIds.includes(l.id)} onChange={(e) => setForm({ ...form, lineIds: e.target.checked ? [...form.lineIds, l.id] : form.lineIds.filter((id) => id !== l.id) })}/>{l.name}</label>)}
          </fieldset>
          {form.role === 'advisor' && !form.lineIds.length && <p>Sin una línea, solo verá los chats que le asignen.</p>}
          {member && <label className="member-check"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })}/>Cuenta activa</label>}
          {error && <div role="alert" className="form-error">{error}</div>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Guardando…' : member ? 'Guardar' : 'Crear cuenta'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
