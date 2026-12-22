import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { OFFLINE } from '@/lib/commerce';
import { RESET_PHRASE, settingsInput, type SettingsInput } from '@/lib/admin';
import { countCustomers, getRetention, purgeOldChats, resetCustomers, saveOrgSettings } from '@/lib/admin.functions';
import { useAuth } from '@/lib/crm/auth';
import { shortDate, usePeople } from '@/lib/crm/commerce';
import { useOrgSettings, useSendingPaused, type OrgSettings } from '@/lib/crm/data';
import { changeGlobalSending } from '@/lib/send.functions';
import { AccessRequests } from './access-requests';
import { MonitorSettings } from './monitor-settings';

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export function Settings() {
  const { user, role } = useAuth(); const org = useOrgSettings();
  return <main className="standard-page"><div className="page-heading"><div><h1>Configuración</h1><p>Las reglas que mantienen a tu equipo en sintonía.</p></div></div>
    {org ? <Rules key={JSON.stringify(org)} org={org}/> : <p>{user ? 'Cargando…' : 'Inicia sesión para cambiar estos ajustes.'}</p>}
    <AccessRequests/>
    <div className="settings-section"><h2>Seguridad de los envíos</h2><div className="setting-row"><div><strong>Envíos de WhatsApp</strong><p>Al pausar, ninguna línea puede enviar. Cada línea tiene además su propio interruptor en Líneas.</p></div><GlobalSending/></div><div className="setting-row"><div><strong>Confirmaciones de lectura</strong><p>Los clientes no reciben confirmaciones automáticas</p></div><span className="offline-label">Desactivadas</span></div></div>
    {role === 'admin' && <MonitorSettings/>}
    {role === 'admin' && <Retention/>}
    {role === 'admin' && <ClearCache/>}
    {user && <Activity/>}
  </main>;
}

function Rules({ org }: { org: OrgSettings }) {
  const { role } = useAuth(); const request = useServerFn(saveOrgSettings); const client = useQueryClient(); const admin = role === 'admin';
  const [form, setForm] = useState<SettingsInput>(() => ({ ...org.config.business_hours, sla: org.config.sla_minutes, cold: org.config.cold_after_hours, waitMinutes: org.alerts.waitMinutes, repeatMinutes: org.alerts.repeatMinutes, retentionDays: org.retentionDays }));
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); const parsed = settingsInput.safeParse(form);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setError(''); setBusy(true); const r = await request({ data: parsed.data }).catch(() => OFFLINE); setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    toast.success('Configuración guardada'); void client.invalidateQueries({ queryKey: ['crm-org'] }); void client.invalidateQueries({ queryKey: ['crm-conversations'] });
  }
  const amount = (label: string, help: string, key: 'sla' | 'cold' | 'waitMinutes' | 'repeatMinutes' | 'retentionDays', unit: string) => <div className="setting-row"><div><strong>{label}</strong><p>{help}</p></div><label><input type="number" aria-label={label} value={Number.isNaN(form[key]) ? '' : form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value === '' ? NaN : Number(e.target.value) })}/>{unit}</label></div>;
  return <form className="settings-section" onSubmit={(e) => void submit(e)}><fieldset className="contact-fields" disabled={!admin || busy}><h2>Horario, atención y alertas</h2>
    <div className="setting-row"><div><strong>Horario laboral</strong><p>Hora de Colombia. Los tiempos de espera solo corren dentro de este horario.</p></div><span className="hours"><input type="time" aria-label="Hora de apertura" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })}/>a<input type="time" aria-label="Hora de cierre" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })}/></span></div>
    <div className="setting-row"><div><strong>Días de atención</strong></div><span className="day-picker">{DAYS.map((d, i) => <label key={d}><input type="checkbox" checked={form.days.includes(i)} onChange={(e) => setForm({ ...form, days: e.target.checked ? [...form.days, i] : form.days.filter((x) => x !== i) })}/>{d}</label>)}</span></div>
    {amount('Límite de respuesta (SLA)', 'Una respuesta más lenta cuenta como fuera de tiempo.', 'sla', 'minutos')}
    {amount('Conversación fría', 'Tiempo sin respuesta del cliente.', 'cold', 'horas')}
    {amount('Avisar si un cliente espera', 'Aparece un aviso a quien atiende ese chat.', 'waitMinutes', 'minutos')}
    {amount('Repetir el aviso cada', 'Mientras el cliente siga sin respuesta.', 'repeatMinutes', 'minutos')}
    {amount('Conservar los chats', 'Nada se borra solo. Al cumplirse, podrás eliminarlos más abajo.', 'retentionDays', 'días')}
    {error && <div role="alert" className="form-error">{error}</div>}
    {admin ? <Button type="submit"><Save size={16}/>{busy ? 'Guardando…' : 'Guardar cambios'}</Button> : <p>Solo un administrador puede cambiar estos ajustes.</p>}
  </fieldset></form>;
}

function GlobalSending() {
  const { user, role } = useAuth(); const paused = useSendingPaused(); const change = useServerFn(changeGlobalSending); const client = useQueryClient(); const [busy, setBusy] = useState(false);
  async function save(enabled: boolean) {
    setBusy(true); const r = await change({ data: { enabled } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor.' }));
    if (r.ok) await client.invalidateQueries({ queryKey: ['crm-sending'] });
    setBusy(false);
    if (r.ok) toast.success(enabled ? 'Envíos permitidos' : 'Todos los envíos quedaron pausados'); else toast.error(r.error);
  }
  if (!user) return <span className="offline-label">Desactivados</span>;
  return <label><Switch checked={paused === false} disabled={busy || paused === undefined || role !== 'admin'} onCheckedChange={(on) => void save(on)} aria-label="Permitir envíos de WhatsApp"/>{paused === undefined ? 'Cargando…' : paused ? 'Pausados' : 'Permitidos'}</label>;
}

function Retention() {
  const { user } = useAuth(); const load = useServerFn(getRetention); const run = useServerFn(purgeOldChats); const client = useQueryClient(); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const { data, error } = useQuery({ queryKey: ['crm-retention', user?.id], queryFn: async () => { const r = await load(); if (!r.ok) throw new Error(r.error); return r.data; } });
  async function purge() {
    setBusy(true); let deleted = 0;
    // Por tandas: si se corta la conexión, lo que falta queda para la próxima vez.
    for (;;) {
      const r = await run().catch(() => ({ ok: false as const, error: 'Se cortó la conexión.' }));
      if (!r.ok) { toast.error(`${r.error} Se alcanzaron a eliminar ${deleted}.`); break; }
      deleted += r.data.deleted;
      if (!r.data.left || !r.data.deleted) { toast.success(`Se eliminaron los datos de ${deleted} clientes`); break; }
    }
    setBusy(false); setOpen(false); void client.invalidateQueries();
  }
  return <div className="settings-section"><h2>Datos personales (Ley 1581)</h2><div className="setting-row"><div><strong>Clientes sin actividad</strong><p>{error ? 'No se pudo consultar.' : !data ? 'Consultando…' : data.count ? `${data.count} clientes llevan más de ${data.days} días sin escribir.` : `Nadie lleva más de ${data.days} días sin escribir.`}</p></div><Button variant="outline" size="sm" disabled={!data?.count} onClick={() => setOpen(true)}>Eliminar sus datos</Button></div>
    <p className="text-muted-foreground">Para un cliente en particular, abre su ficha en Clientes: ahí registras su autorización, descargas sus datos o los eliminas.</p>
    <Dialog open={open} onOpenChange={(o) => { if (!busy) setOpen(o); }}><DialogContent><DialogHeader><DialogTitle>Eliminar datos de {data?.count} clientes</DialogTitle><DialogDescription>Se borran sus chats, notas y datos de contacto de más de {data?.days} días sin actividad. No se puede deshacer.</DialogDescription></DialogHeader><DialogFooter className="gap-2"><Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancelar</Button><Button variant="destructive" disabled={busy} onClick={() => void purge()}>{busy ? 'Eliminando…' : 'Eliminar para siempre'}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}

/** Deja el CRM sin clientes, para empezar de cero o hacer pruebas. Pide escribir la frase exacta. */
function ClearCache() {
  const { user } = useAuth(); const count = useServerFn(countCustomers); const run = useServerFn(resetCustomers); const client = useQueryClient();
  const [open, setOpen] = useState(false); const [phrase, setPhrase] = useState(''); const [busy, setBusy] = useState(false); const [left, setLeft] = useState<number | null>(null); const [error, setError] = useState('');
  const { data } = useQuery({ queryKey: ['crm-reset-count', user?.id], queryFn: async () => { const r = await count(); if (!r.ok) throw new Error(r.error); return r.data; } });
  const matches = phrase === RESET_PHRASE;
  const toggle = (next: boolean) => { if (busy) return; setOpen(next); setPhrase(''); setError(''); setLeft(null); };
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!matches || busy) return;
    setBusy(true); setError(''); let failed = '', last = Infinity, stuck = 0;
    // Por tandas. Si se corta, lo que falta se borra al repetirlo.
    for (let first = true; ; first = false) {
      const r = await run({ data: { phrase: RESET_PHRASE, first } }).catch(() => ({ ok: false as const, error: 'Se cortó la conexión.' }));
      if (!r.ok) { failed = r.error; break; }
      if (r.data.done) break;
      stuck = r.data.left < last ? 0 : stuck + 1; last = r.data.left; setLeft(last);
      if (stuck >= 5) { failed = 'Siguen entrando mensajes nuevos.'; break; }
    }
    setBusy(false);
    if (failed) { setError(`${failed} Puede quedar una parte sin borrar: vuelve a pulsar el botón para terminar.`); void client.invalidateQueries(); return; }
    setOpen(false); setPhrase(''); setLeft(null); toast.success('Listo: el CRM quedó sin datos de clientes'); void client.resetQueries();
  }
  return <div className="settings-section"><h2>Borrar caché</h2><div className="setting-row"><div><strong>Borrar los datos de todos los clientes</strong><p>Para empezar de cero o hacer pruebas. {data ? `Hay ${data.count} clientes guardados.` : ''}</p></div><Button variant="destructive" size="sm" onClick={() => toggle(true)}><Trash2 size={15}/>Borrar caché</Button></div>
    <Dialog open={open} onOpenChange={toggle}><DialogContent><form className="reset-form" onSubmit={(e) => void submit(e)}><DialogHeader><DialogTitle>Borrar los datos de todos los clientes</DialogTitle><DialogDescription>No se puede deshacer. Si necesitas una copia, descarga antes un exporte.</DialogDescription></DialogHeader>
      <p><strong>Se borra:</strong> clientes, chats, mensajes, notas, seguimientos, análisis, cifras del tablero, borradores y lo que Respi aprendió de esos chats. También las autorizaciones de datos y la marca de «no contactar».</p>
      <p><strong>Se conserva:</strong> inventario, entrenamiento, equipo, líneas, claves, configuración y registro de actividad. Los chats de WhatsApp en el teléfono no se tocan.</p>
      <label>Para confirmar, escribe <strong>{RESET_PHRASE}</strong><input autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label="Frase de confirmación" disabled={busy} value={phrase} onChange={(e) => setPhrase(e.target.value)}/></label>
      {phrase && !matches && !RESET_PHRASE.startsWith(phrase) && <small>No coincide. Escríbelo igual, en minúsculas y sin tilde.</small>}
      {error && <div role="alert" className="form-error">{error}</div>}
      <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => toggle(false)}>Cancelar</Button><Button type="submit" variant="destructive" disabled={!matches || busy}>{busy ? left === null ? 'Borrando…' : `Borrando… faltan ${left}` : 'Borrar todo'}</Button></DialogFooter></form></DialogContent></Dialog>
  </div>;
}

const ACTIONS: Record<string, string> = {
  sending_global: 'Cambió la pausa general de envíos', sending_line: 'Cambió los envíos de una línea', ai_line_paused: 'Pausó a Respi en una línea', ai_line_resumed: 'Activó a Respi en una línea', settings_saved: 'Cambió la configuración',
  export_created: 'Descargó un exporte', contact_exported: 'Descargó los datos de un cliente', contact_erased: 'Eliminó los datos de un cliente', retention_purge: 'Eliminó clientes sin actividad', consent_granted: 'Registró una autorización de datos', consent_revoked: 'Registró el retiro de una autorización',
  contact_updated: 'Editó la ficha de un cliente', chat_assigned: 'Asignó un chat', member_created: 'Creó una cuenta', member_updated: 'Cambió una cuenta', member_password_reset: 'Restableció una contraseña', inventory_imported: 'Cargó el inventario',
  ai_key_saved: 'Guardó una clave de IA', ai_key_removed: 'Quitó una clave de IA', ai_auto_send: 'Cambió el contador de respuesta', customers_reset: 'Borró los datos de todos los clientes',
  ai_on: 'Encendió a Respi', ai_off: 'Apagó a Respi', ai_night_on: 'Encendió el modo noche', ai_night_off: 'Apagó el modo noche', monitor_saved: 'Cambió el monitoreo', ad_review_removed: 'Eliminó el análisis de un anuncio',
};
const PAGE = 20;
function Activity() {
  const { user } = useAuth(); const { nameOf } = usePeople(); const [limit, setLimit] = useState(PAGE);
  const { data, error } = useQuery({ queryKey: ['crm-activity', user?.id, limit], queryFn: async () => {
    const r = await supabase.from('audit_log').select('id,action,user_id,at').order('id', { ascending: false }).limit(limit);
    if (r.error) throw r.error;
    return r.data;
  } });
  return <div className="settings-section"><h2>Registro de actividad</h2>{error ? <p role="alert">No se pudo cargar el registro.</p> : !data ? <p>Cargando…</p> : !data.length ? <p>Todavía no hay movimientos.</p> : <div className="table-scroll"><table className="crm-table"><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué hizo</th></tr></thead><tbody>{data.map((a) => <tr key={a.id}><td>{a.at ? shortDate(a.at) : ''}</td><td>{a.user_id ? nameOf(a.user_id) : 'Sistema'}</td><td>{ACTIONS[a.action] ?? a.action.replace(/_/g, ' ')}</td></tr>)}</tbody></table></div>}
    {data && data.length === limit && <Button variant="outline" size="sm" className="load-more" onClick={() => setLimit(limit + 50)}>Ver más</Button>}</div>;
}
