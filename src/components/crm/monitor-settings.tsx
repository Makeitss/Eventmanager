import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { getMonitorSettings, saveMonitorSettings } from '@/lib/admin.functions';
import { useAuth } from '@/lib/crm/auth';
import { cleanExcluded, monitorInput, type MonitorInput } from '@/lib/monitor';
import type { MonitorView } from '@/lib/monitor.server';

/** Configuración → Monitoreo: números internos, anuncios de origen y revisión con IA. Solo administradores. */
export function MonitorSettings() {
  const { user } = useAuth(); const load = useServerFn(getMonitorSettings);
  const { data, error } = useQuery({ queryKey: ['crm-monitor', user?.id], queryFn: async () => { const r = await load(); if (!r.ok) throw new Error(r.error); return r.data; } });
  return <div className="settings-section"><h2>Monitoreo</h2>{error ? <p role="alert">No se pudieron cargar estos ajustes.</p> : !data ? <p>Cargando…</p> : <Form key={JSON.stringify(data)} saved={data}/>}</div>;
}

function Form({ saved }: { saved: MonitorView }) {
  const request = useServerFn(saveMonitorSettings); const client = useQueryClient();
  const [form, setForm] = useState<MonitorInput>({ excluded: saved.excluded, ads: saved.ads, review: saved.review }); const [adding, setAdding] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  /** Lo escrito en la caja también cuenta, aunque no se haya pulsado Agregar. */
  const withNew = () => cleanExcluded([...form.excluded, ...adding.split(/[\n,;]+/)]);
  function add() { const { items, error: e } = withNew(); setError(e); if (!e) { setForm({ ...form, excluded: items }); setAdding(''); } }
  async function submit(e: FormEvent) {
    e.preventDefault(); const next = withNew(); if (next.error) { setError(next.error); return; }
    const parsed = monitorInput.safeParse({ ...form, excluded: next.items }); if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setError(''); setBusy(true); const r = await request({ data: parsed.data }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' })); setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    toast.success('Monitoreo guardado'); void client.invalidateQueries();
  }
  const ad = (i: number, change: Partial<MonitorInput['ads'][number]>) => setForm({ ...form, ads: form.ads.map((a, k) => (k === i ? { ...a, ...change } : a)) });
  return <form className="monitor-settings" onSubmit={(e) => void submit(e)}><fieldset className="contact-fields" disabled={busy}>
    <h3>Números o usuarios excluidos</h3><p>Líneas propias, asesores o proveedores. Sus chats no salen en la Bandeja, el tablero, las alertas ni los Excel, y Respi no les contesta. No se borra nada: si quitas uno, vuelve con todo su historial.</p>
    <div className="excluded-add"><textarea rows={2} aria-label="Agregar números o usuarios" placeholder="311 234 5678 o el nombre exacto del contacto. Puedes pegar varios, uno por línea." value={adding} onChange={(e) => setAdding(e.target.value)}/><Button type="button" variant="outline" disabled={!adding.trim()} onClick={add}><Plus size={15}/>Agregar</Button></div>
    {form.excluded.length > 0 && <ul className="excluded-list">{form.excluded.map((x) => <li key={x}><strong>{x}</strong>{saved.hidden[x] !== undefined && <span>{saved.hidden[x] === 1 ? '1 chat oculto' : `${saved.hidden[x]} chats ocultos`}</span>}<button type="button" aria-label={`Quitar ${x}`} onClick={() => setForm({ ...form, excluded: form.excluded.filter((y) => y !== x) })}><X size={14}/></button></li>)}</ul>}
    <h3>Anuncios de origen</h3><p>El mensaje que aparece escrito cuando alguien toca tu anuncio de WhatsApp. Con él se sabe de qué anuncio llegó cada cliente, y ese texto no cuenta como prueba de que sea mayorista.</p>
    {form.ads.map((a, i) => <div className="ad-row" key={i}><label>Nombre<input value={a.name} maxLength={60} onChange={(e) => ad(i, { name: e.target.value })}/></label><label>Mensaje del anuncio<textarea rows={2} maxLength={500} value={a.text} onChange={(e) => ad(i, { text: e.target.value })}/></label><label className="check"><input type="checkbox" checked={a.wholesale} onChange={(e) => ad(i, { wholesale: e.target.checked })}/>Es para mayoristas</label><Button type="button" variant="ghost" size="icon" title="Quitar anuncio" aria-label={`Quitar el anuncio ${a.name}`} onClick={() => setForm({ ...form, ads: form.ads.filter((_, k) => k !== i) })}><Trash2 size={15}/></Button></div>)}
    <Button type="button" variant="outline" size="sm" onClick={() => setForm({ ...form, ads: [...form.ads, { name: '', text: '', wholesale: false }] })}><Plus size={15}/>Agregar anuncio</Button>
    <div className="setting-row"><div><strong>Revisar los chats con IA</strong><p>Fuera del horario laboral, la IA lee los chats de los últimos dos días y anota etapa, resumen, siguiente paso y temperatura. Gasta cupo de tu clave de IA. Apagado, puedes pedirlo chat por chat en el panel del cliente.</p></div><label><Switch checked={form.review} onCheckedChange={(review) => setForm({ ...form, review })} aria-label="Revisar los chats con IA"/>{form.review ? 'Encendido' : 'Apagado'}</label></div>
    {error && <div role="alert" className="form-error">{error}</div>}
    <Button type="submit"><Save size={16}/>{busy ? 'Guardando…' : 'Guardar monitoreo'}</Button></fieldset></form>;
}
