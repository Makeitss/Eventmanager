import { useState, type FormEvent, type ReactNode } from 'react';
import { Smartphone, QrCode, ShieldCheck, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOrgSettings } from '@/lib/crm/data';
import { pauseLineAi } from '@/lib/admin.functions';
import { changeLineSending } from '@/lib/send.functions';
import { useAuth } from '@/lib/crm/auth';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { addLineToBridge, getBridgeOverview, getLineQr, runLineAction } from '@/lib/bridge.functions';
import { createWhatsappLine, deleteWhatsappLine, getTeam } from '@/lib/team.functions';
import { lineInput } from '@/lib/team';
import { toast } from 'sonner';

export function Lines() {
  const { user, profileReady, role } = useAuth();
  const overviewFn = useServerFn(getBridgeOverview);
  const { data, isError, refetch } = useQuery({ queryKey: ['crm-bridge', user?.id], enabled: !!user && profileReady, refetchInterval: 30_000, queryFn: () => overviewFn() });
  const addFn = useServerFn(addLineToBridge);
  async function addToBridge(lineId: string) {
    const r = await addFn({ data: { lineId } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor.' }));
    if (r.ok) toast.success('Línea creada en el servidor del puente'); else toast.error(r.error);
    void refetch();
  }
  const [open, setOpen] = useState<{ id: string; name: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const lines = data?.lines ?? [];
  return <main className="standard-page">
    <PageHeading title="Líneas de WhatsApp" subtitle="Tus asesores y sus canales de conversación.">{role === 'admin' && <Button onClick={() => setAdding(true)}><Plus size={16}/>Agregar línea</Button>}</PageHeading>
    {!lines.length && !isError && data && <div className="empty-state"><Smartphone size={28}/><h2>Aún no hay líneas</h2><p>Agrega una línea real para vincularla con WhatsApp y asignarla a tu equipo.</p></div>}
    <div className="lines-grid">{lines.map((l) => <article className="line-card" key={l.id}>
      <div><span className="line-icon"><Smartphone size={24}/></span><span className={l.status === 'online' ? 'online-label' : 'offline-label'}>{statusLabel[l.status] ?? 'Sin vincular'}</span></div>
      <h2>{l.display_name ?? 'Línea sin nombre'}</h2><p>{l.phone.length === 10 ? '+57' : '+'} {l.phone}</p>
      <dl><div><dt>Conexión</dt><dd>Puente de WhatsApp</dd></div><div><dt>Último latido</dt><dd>{l.last_heartbeat_at ? new Date(l.last_heartbeat_at).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : 'Sin datos'}</dd></div><div><dt>Enviados última hora</dt><dd>{l.heartbeat?.sent_last_hour ?? 0}</dd></div><div><dt>Código en el puente</dt><dd>{l.bridgeId || 'Sin código'}</dd></div></dl>
      {l.inBridge === false && <div className="line-warning" role="alert"><p>El servidor del puente todavía no tiene esta línea.</p>{role === 'admin' && <Button size="sm" variant="outline" onClick={() => void addToBridge(l.id)}>Crear en el puente</Button>}</div>}
      <Button variant="outline" className="w-full" disabled={!data} onClick={() => setOpen({ id: l.id, name: l.display_name ?? 'Línea' })}><QrCode size={16}/>{l.status === 'online' ? 'Administrar' : 'Vincular'}</Button>
      <LineSending key={`${l.id}-${l.send_enabled}-${l.send_rate_per_hour}`} line={{ id: l.id, name: l.display_name ?? 'Línea', enabled: l.send_enabled, perHour: l.send_rate_per_hour }} onSaved={() => void refetch()}/>
      <LineRespi id={l.id} name={l.display_name ?? 'Línea'}/>
      {role === 'admin' && <Button variant="ghost" size="sm" className="w-full text-destructive" onClick={() => setRemoving({ id: l.id, name: l.display_name ?? 'Línea' })}><Trash2 size={15}/>Eliminar línea</Button>}
    </article>)}</div>
    <div className="system-status"><ShieldCheck size={19}/><span>{isError ? 'No se pudo leer el estado de las líneas.' : !data ? 'Consultando el puente…' : !data.configured ? 'Puente sin configurar · Faltan la dirección y las claves del servidor.' : data.reachable && data.keyOk === false ? 'El puente responde, pero rechaza la clave · BRIDGE_API_KEY debe ser igual en Lovable y en el servidor.' : data.reachable ? `Puente en línea · Latencia ${data.latencyMs} ms` : 'El puente no responde · Revisa que el servidor esté encendido.'}</span></div>
    {open && <LinkDialog line={open} onClose={() => { setOpen(null); void refetch(); }}/>}
    {removing && <RemoveLineDialog line={removing} onClose={() => setRemoving(null)} onDone={() => { setRemoving(null); void refetch(); }}/>}
    {adding && <NewLineDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void refetch(); }}/>}
  </main>;
}

function RemoveLineDialog({ line, onClose, onDone }: { line: { id: string; name: string }; onClose: () => void; onDone: () => void }) {
  const remove = useServerFn(deleteWhatsappLine); const queryClient = useQueryClient(); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function confirm() {
    setBusy(true); setError('');
    const r = await remove({ data: { lineId: line.id } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' })); setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    if (r.data.bridgeProblem) toast.warning(`Línea eliminada del CRM. ${r.data.bridgeProblem}`); else toast.success(`Línea ${line.name} eliminada, también en el servidor del puente`);
    void queryClient.invalidateQueries({ queryKey: ['crm-lines'] }); void queryClient.invalidateQueries({ queryKey: ['crm-conversations'] }); onDone();
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}><DialogContent>
    <DialogHeader><DialogTitle>Eliminar la línea {line.name}</DialogTitle><DialogDescription>Se cierra su sesión de WhatsApp, se borra del servidor del puente y sus chats salen de la Bandeja. Los clientes y su historial se conservan en Clientes.</DialogDescription></DialogHeader>
    {error && <div role="alert" className="form-error">{error}</div>}
    <DialogFooter className="gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button variant="destructive" disabled={busy} onClick={() => void confirm()}>{busy ? 'Eliminando…' : 'Eliminar línea'}</Button></DialogFooter>
  </DialogContent></Dialog>;
}

function NewLineDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const create = useServerFn(createWhatsappLine); const loadTeam = useServerFn(getTeam);
  const [form, setForm] = useState({ name: '', phone: '', advisorId: '' }); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const team = useQuery({ queryKey: ['crm-team', 'new-line'], queryFn: async () => { const r = await loadTeam(); if (!r.ok) throw new Error(r.error); return r.data; } });
  const advisors = team.data?.members.filter((m) => m.role === 'advisor' && m.active) ?? [];
  async function save(e: FormEvent) {
    e.preventDefault(); setError('');
    const parsed = lineInput.safeParse({ ...form, advisorId: form.advisorId || null });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setBusy(true); const r = await create({ data: parsed.data }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' })); setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    if (r.data.bridgeProblem) toast.warning(`Línea creada en el CRM. ${r.data.bridgeProblem}`); else toast.success('Línea creada también en el servidor del puente, con los envíos apagados'); onSaved();
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}><DialogContent>
    <DialogHeader><DialogTitle>Agregar una línea real</DialogTitle><DialogDescription>Registra el número que vas a vincular. Los envíos empiezan apagados.</DialogDescription></DialogHeader>
    <form className="member-form" onSubmit={(e) => void save(e)}>
      <label>Nombre de la línea<input required autoFocus maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label>
      <label>Número con indicativo<input required inputMode="numeric" autoComplete="off" placeholder="Sin espacios ni signos" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })}/></label>
      <label>Asesor<select value={form.advisorId} disabled={team.isLoading} onChange={(e) => setForm({ ...form, advisorId: e.target.value })}><option value="">Sin asignar</option>{advisors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      {team.error && <p role="alert" className="form-error">No se pudo cargar el equipo. Puedes crear la línea sin asignar.</p>}
      {error && <div role="alert" className="form-error">{error}</div>}
      <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Creando…' : 'Crear línea'}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}

function LineSending({ line, onSaved }: { line: { id: string; name: string; enabled: boolean; perHour: number }; onSaved: () => void }) {
  const change = useServerFn(changeLineSending); const queryClient = useQueryClient(); const [perHour, setPerHour] = useState(String(line.perHour)); const [busy, setBusy] = useState(false); const limit = Number(perHour); const valid = Number.isInteger(limit) && limit >= 1 && limit <= 300;
  async function save(enabled: boolean) { setBusy(true); const r = await change({ data: { lineId: line.id, enabled, perHour: limit } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor.' })); setBusy(false); if (!r.ok) { toast.error(r.error); return; } toast.success(enabled ? `${line.name} puede enviar hasta ${limit} mensajes por hora` : `Envíos de ${line.name} desactivados`); void queryClient.invalidateQueries({ queryKey: ['crm-lines'] }); onSaved(); }
  return <div className="line-sending"><label><Switch checked={line.enabled} disabled={busy || !valid} onCheckedChange={(on) => void save(on)} aria-label={`Permitir envíos de ${line.name}`}/>{line.enabled ? 'Envíos activados' : 'Envíos desactivados'}</label><label>Máximo por hora<input type="number" min={1} max={300} value={perHour} disabled={busy} onChange={(e) => setPerHour(e.target.value)}/></label>{valid && limit !== line.perHour && <Button size="sm" variant="outline" disabled={busy} onClick={() => void save(line.enabled)}>Guardar límite</Button>}</div>;
}

/** Pausa solo los borradores automáticos y el contador: el equipo sigue enviando y puede pedir borradores. */
function LineRespi({ id, name }: { id: string; name: string }) {
  const org = useOrgSettings(); const change = useServerFn(pauseLineAi); const queryClient = useQueryClient(); const [busy, setBusy] = useState(false); const paused = org?.pausedLines.includes(id);
  async function save(on: boolean) { setBusy(true); const r = await change({ data: { lineId: id, paused: !on } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor.' })); if (r.ok) await Promise.all([queryClient.invalidateQueries({ queryKey: ['crm-org'] }), queryClient.invalidateQueries({ queryKey: ['crm-draft'] })]); setBusy(false); if (r.ok) toast.success(on ? `Respi vuelve a ayudar en ${name}` : `Respi en pausa en ${name}`); else toast.error(r.error); }
  return <div className="line-sending"><label><Switch checked={paused === false} disabled={busy || !org} onCheckedChange={(on) => void save(on)} aria-label={`Respi en ${name}`}/>{paused ? 'Respi en pausa en esta línea' : 'Respi redacta en esta línea'}</label></div>;
}

const statusLabel: Record<string, string> = { pending_qr: 'Esperando QR', connecting: 'Conectando', online: 'En línea', offline: 'Sin conexión', logged_out: 'Sesión cerrada', banned: 'Bloqueada', error: 'Error' };
function LinkDialog({ line, onClose }: { line: { id: string; name: string }; onClose: () => void }) {
  const qrFn = useServerFn(getLineQr); const actionFn = useServerFn(runLineAction); const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['crm-qr', line.id], refetchInterval: 4000, queryFn: () => qrFn({ data: { lineId: line.id } }) });
  const action = useMutation({ mutationFn: (a: 'connect' | 'logout') => actionFn({ data: { lineId: line.id, action: a } }), onSuccess: (r, a) => { if (!r.ok) toast.error(r.error ?? 'No se pudo completar'); else { toast.success(a === 'logout' ? 'Sesión cerrada: sus chats salieron de la Bandeja y siguen en Clientes' : 'Orden enviada al puente'); if (a === 'logout') void queryClient.invalidateQueries({ queryKey: ['crm-conversations'] }); } } });
  const st = data?.status ?? 'connecting';
  return <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent><DialogHeader><DialogTitle>Vincular línea de {line.name}</DialogTitle><DialogDescription>En el celular: WhatsApp → Dispositivos vinculados → Vincular un dispositivo, y escanea el código.</DialogDescription></DialogHeader><div className="grid place-items-center gap-3 py-2"><strong>{statusLabel[st] ?? st}</strong>{data?.error ? <p className="text-destructive text-sm">{data.error}</p> : st === 'online' ? <p className="text-sm">La línea está vinculada y recibiendo mensajes.</p> : data?.qr ? <img src={data.qr} alt="Código QR para vincular WhatsApp" width={256} height={256}/> : <p className="text-sm">Pulsa «Regenerar QR» para pedir un código nuevo.</p>}</div><DialogFooter className="gap-2 sm:justify-between"><Button variant="outline" disabled={action.isPending} onClick={() => action.mutate('logout')}>Cerrar sesión</Button><Button variant="outline" disabled={action.isPending} onClick={() => action.mutate('connect')}>Reconectar</Button><Button disabled={action.isPending} onClick={() => action.mutate('connect')}>Regenerar QR</Button></DialogFooter></DialogContent></Dialog>;
}
function PageHeading({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) { return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{children}</div>; }
