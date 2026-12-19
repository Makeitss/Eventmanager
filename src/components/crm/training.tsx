import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { CircleAlert, KeyRound, Moon, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { aloneInput, autoInput, behaviour, emptyBehaviour, exampleInput, keyInput, KINDS, lineKeyInput, knowledgeInput, MODELS, PROVIDERS, starter, type AloneSettings, type Behaviour, type KnowledgeInput, type Provider, type Reply, type TrainingData } from '@/lib/ai';
import { getTraining, removeExample, removeKnowledge, saveAiKey, saveAloneMode, saveAutoSend, saveRespiLineKey, saveExample, saveKnowledge, saveTraining, testTraining } from '@/lib/ai.functions';
import type { Result } from '@/lib/commerce';
import { useAuth } from '@/lib/crm/auth';
import { shortDate } from '@/lib/crm/commerce';
import { RespiSwitches } from './respi-switches';
import { InventoryAdmin } from './inventory';
import { Respi } from './respi';

export type Save = (request: Promise<Result<unknown>>, done: string) => Promise<boolean>;
type Knowledge = TrainingData['knowledge'][number];
type Example = TrainingData['examples'][number];

export function Training() {
  const { user, profileReady } = useAuth(); const load = useServerFn(getTraining); const client = useQueryClient(); const queryKey = ['crm-training', user?.id];
  const { data, error } = useQuery({ queryKey, enabled: !!user && profileReady, queryFn: async () => { const r = await load(); if (!r.ok) throw new Error(r.error); return r.data; } });
  const [who, setWho] = useState<string | null>(null); const [stock, setStock] = useState(false);
  const save: Save = async (request, done) => {
    const r = await request.catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' }));
    if (r.ok) toast.success(done); else toast.error(r.error);
    await Promise.all([client.invalidateQueries({ queryKey }), client.invalidateQueries({ queryKey: ['crm-org'] })]);
    return r.ok;
  };
  return <main className="standard-page"><div className="page-heading"><div><h1>Entrenamiento IA</h1><p>Enséñale a Respi cómo responde tu equipo. Respi propone; una persona revisa y envía.</p></div></div>
    {error ? <p role="alert">{error.message}</p> : !data ? <div className="empty-state"><Respi mood="loading"/>Cargando…</div> : <>
      <div className="training-tabs" role="tablist" aria-label="Entrenamiento de"><Button role="tab" aria-selected={stock} size="sm" variant={stock ? 'secondary' : 'ghost'} onClick={() => setStock(true)}>Inventario</Button>{[{ id: null, name: 'General' }, ...data.people].map((p) => <Button key={p.id ?? 'general'} role="tab" aria-selected={!stock && who === p.id} size="sm" variant={!stock && who === p.id ? 'secondary' : 'ghost'} onClick={() => { setStock(false); setWho(p.id); }}>{p.name}</Button>)}</div>
      {stock ? <InventoryAdmin/> : <><p className="training-help">{who === null ? 'Lo general lo usan todos los asesores: datos del negocio y políticas.' : who === data.alone.advisorId ? 'Esta es la cuenta de Respi: aquí va cómo atiende cuando está sola. De General solo usa los datos del negocio y la base de conocimiento. El probador muestra cuándo pasaría el chat.' : 'Solo lo que distingue a esta persona, como su tono. Lo general también se le aplica.'}</p>
      <div className="training-grid" key={who ?? 'general'}><div>{(who === null || who === data.alone.advisorId) && <RespiSwitches data={data} save={save}/>}<Connection data={data} who={who} save={save}/>{who === null && <><AutoSend data={data} save={save}/><AloneMode data={data} save={save}/></>}<BehaviourForm data={data} who={who} save={save}/><KnowledgeList data={data} who={who} save={save}/><ExampleList data={data} who={who} save={save}/></div><Playground who={who} handoffMessage={data.alone.message} nightOn={data.night.enabled && !data.off}/></div></>}
    </>}</main>;
}
export const Section = ({ title, hint, action, children }: { title: string; hint: string; action?: ReactNode; children?: ReactNode }) => <section className="training-card"><header><div><h2>{title}</h2><p>{hint}</p></div>{action}</header>{children}</section>;
interface Part { data: TrainingData; who: string | null; save: Save }

const PROVIDER_INFO: Record<Provider, { name: string; placeholder: string }> = { groq: { name: 'Groq', placeholder: 'gsk_…' }, nvidia: { name: 'NVIDIA', placeholder: 'nvapi-…' } };
function Connection({ data, who, save }: Part) {
  return <Section title="Conexión con la IA" hint="Si una IA se cae o llega a su límite, responde la otra. Conviene tener las dos.">
    {PROVIDERS.map((p) => <KeyRow key={p} provider={p} data={data} who={who} save={save}/>)}
    <p className="training-help">Las claves se comprueban, se guardan cifradas y no se vuelven a mostrar. Los mensajes del chat se envían a estos proveedores; antes se ocultan correos, celulares, cédulas y tarjetas.</p>
  </Section>;
}
function KeyRow({ provider, data, who, save }: Part & { provider: Provider }) {
  const request = useServerFn(saveAiKey); const [key, setKey] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const { name, placeholder } = PROVIDER_INFO[provider];
  const own = data.profiles.find((p) => p.advisorId === who)?.keys[provider] ?? false; const general = data.serverKeys[provider] || !!data.profiles.find((p) => p.advisorId === null)?.keys[provider];
  async function submit(value: string | null) {
    const parsed = keyInput.safeParse({ advisorId: who, provider, key: value });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa la clave.'); return; }
    setError(''); setBusy(true); const ok = await save(request({ data: parsed.data }), value ? `${name} aceptó la clave` : 'Clave eliminada'); setBusy(false); if (ok) setKey('');
  }
  return <div className="key-row"><div><strong>{name}</strong><span className={own || general ? 'online-label' : 'offline-label'}>{own ? 'Conectada' : general ? 'Usa la clave general' : 'Sin conectar'}</span></div>
    {data.canSetKey && <form className="key-form" onSubmit={(e) => { e.preventDefault(); void submit(key); }}><input type="password" autoComplete="off" aria-label={`Clave de ${name}`} placeholder={own ? 'Escribe otra para reemplazarla' : placeholder} value={key} onChange={(e) => setKey(e.target.value)}/><Button type="submit" disabled={busy || !key.trim()}><KeyRound size={15}/>{busy ? 'Comprobando…' : 'Guardar'}</Button>{own && <Button type="button" variant="outline" disabled={busy} onClick={() => void submit(null)}>Quitar</Button>}</form>}
    {error && <div role="alert" className="form-error">{error}</div>}</div>;
}

function AutoSend({ data, save }: Omit<Part, 'who'>) {
  const request = useServerFn(saveAutoSend); const [form, setForm] = useState(data.auto); const [busy, setBusy] = useState(false); const [asking, setAsking] = useState(false);
  const dirty = form.minutes !== data.auto.minutes || form.businessOnly !== data.auto.businessOnly;
  async function submit(next: typeof form) {
    const parsed = autoInput.safeParse(next); if (!parsed.success) { toast.error('Escribe entre 1 y 60 minutos.'); return; }
    setBusy(true); if (await save(request({ data: parsed.data }), parsed.data.enabled ? `Encendido: espera ${parsed.data.minutes} min` : 'Guardado. El envío automático está apagado.')) setForm(parsed.data); setBusy(false);
  }
  return <Section title="Contador de respuesta" hint="Respi prepara un borrador cuando llega un mensaje. Si nadie responde a tiempo, lo envía." action={<label className="training-switch"><Switch checked={data.auto.enabled} disabled={busy || !data.canSetKey} aria-label="Enviar al vencer el contador" onCheckedChange={(on) => (on ? setAsking(true) : void submit({ ...form, enabled: false }))}/>{data.auto.enabled ? 'Encendido' : 'Apagado'}</label>}>
    <div className="auto-row"><label>Esperar <input type="number" min={1} max={60} disabled={!data.canSetKey} value={form.minutes || ''} onChange={(e) => setForm({ ...form, minutes: Number(e.target.value) })}/> minutos</label><label className="check-row"><input type="checkbox" disabled={!data.canSetKey} checked={form.businessOnly} onChange={(e) => setForm({ ...form, businessOnly: e.target.checked })}/>Solo en horario laboral</label>{dirty && <Button size="sm" disabled={busy} onClick={() => void submit({ ...form, enabled: data.auto.enabled })}>Guardar</Button>}</div>
    <p className="training-help">Nunca se envía solo si Respi no sabe la respuesta, si el cliente habla de reclamos, garantías o pagos, si propone un precio, o después de 3 respuestas automáticas seguidas.</p>
    <Dialog open={asking} onOpenChange={setAsking}><DialogContent><DialogHeader><DialogTitle>Encender el envío automático</DialogTitle><DialogDescription>Si nadie responde en {form.minutes} {form.minutes === 1 ? 'minuto' : 'minutos'}, Respi enviará su borrador al cliente sin que una persona lo lea. Vale para todas las líneas con envíos activos.</DialogDescription></DialogHeader><DialogFooter className="gap-2"><Button variant="outline" onClick={() => setAsking(false)}>Cancelar</Button><Button onClick={() => { setAsking(false); void submit({ ...form, enabled: true }); }}>Encender</Button></DialogFooter></DialogContent></Dialog>
  </Section>;
}

function AloneMode({ data, save }: Omit<Part, 'who'>) {
  const request = useServerFn(saveAloneMode); const [form, setForm] = useState<AloneSettings>(data.alone); const [busy, setBusy] = useState(false); const [asking, setAsking] = useState(false);
  const name = (id: string | null) => data.people.find((p) => p.id === id)?.name ?? '';
  const dirty = JSON.stringify(form) !== JSON.stringify(data.alone); const edit = !data.canSetKey || busy;
  // Quién recibe los chats de una línea si no se elige: su dueño o un miembro, que no sea Respi.
  const suggested = (l: TrainingData['lines'][number]) => [l.owner, ...l.members].find((x) => x && x !== form.advisorId && data.people.some((p) => p.id === x)) ?? '';
  const entry = (lineId: string) => form.lines.find((x) => x.lineId === lineId);
  const setLine = (lineId: string, handoffTo: string | null) => setForm({ ...form, lines: handoffTo === null ? form.lines.filter((x) => x.lineId !== lineId) : entry(lineId) ? form.lines.map((x) => (x.lineId === lineId ? { lineId, handoffTo } : x)) : [...form.lines, { lineId, handoffTo }] });
  async function submit(next: AloneSettings) {
    // Con líneas elegidas, la persona única de la forma anterior ya no se usa.
    const parsed = aloneInput.safeParse(next.lines.length ? { ...next, handoffTo: null } : next);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    if (parsed.data.lines.some((l) => !l.handoffTo)) { toast.error('Elige a quién pasa los chats cada línea.'); return; }
    setBusy(true); if (await save(request({ data: parsed.data }), parsed.data.enabled ? `Respi atiende sola ${parsed.data.lines.length ? `${parsed.data.lines.length} ${parsed.data.lines.length === 1 ? 'línea' : 'líneas'}` : 'sus líneas'}` : 'Guardado. Respi no atiende sola.')) setForm(parsed.data); setBusy(false);
  }
  const people = data.people.filter((p) => p.id !== form.advisorId);
  const lineNames = form.lines.map((l) => data.lines.find((x) => x.id === l.lineId)?.name).filter(Boolean).join(', ');
  return <Section title="Respi atiende sola" hint="Elige las líneas donde Respi responde sin esperar a nadie. Lo que no puede resolver se lo pasa al asesor de esa línea." action={<label className="training-switch"><Switch checked={data.alone.enabled} disabled={edit} aria-label="Respi atiende sola" onCheckedChange={(on) => (on ? setAsking(true) : void submit({ ...form, enabled: false }))}/>{data.alone.enabled ? 'Encendido' : 'Apagado'}</label>}>
    <div className="member-form">
      <label>Cuenta de Respi<select disabled={edit} value={form.advisorId ?? ''} onChange={(e) => setForm({ ...form, advisorId: e.target.value || null })}><option value="">Elige una persona…</option>{data.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <div className="alone-lines">
        <strong>Líneas que atiende</strong>
        {!data.lines.length && <p className="training-help">Todavía no hay líneas.</p>}
        {data.lines.map((l) => { const on = entry(l.id); return <div key={l.id} className="alone-line">
          <label className="check-row"><input type="checkbox" disabled={edit || !form.advisorId} checked={!!on} onChange={(e) => setLine(l.id, e.target.checked ? suggested(l) : null)}/>{l.name}</label>
          {on && <label>Pasa los chats a<select disabled={edit} value={on.handoffTo} onChange={(e) => setLine(l.id, e.target.value)}><option value="">Elige una persona…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
          {on && data.alone.advisorId && data.alone.advisorId === form.advisorId && <LineKey line={l} canSet={data.canSetKey} save={save}/>}
        </div>; })}
        {!form.lines.length && form.handoffTo && <p className="training-help">Ahora atiende todas las líneas de {name(form.advisorId) || 'Respi'} y pasa los chats a {name(form.handoffTo)}. Elige las líneas para que cada una pase sus chats a su propio asesor.</p>}
      </div>
      <div className="alone-lines">
        <strong>Quién recibe cada tipo de caso</strong>
        <p className="training-help">Según la guía de traspasos. Si no eliges a nadie, lo recibe el asesor de la línea.</p>
        {ROLES.map(([role, label, help]) => <label key={role}>{label}<select disabled={edit || !form.advisorId} value={form.roles[role] ?? ''} onChange={(e) => setForm({ ...form, roles: { ...form.roles, [role]: e.target.value || null } })}><option value="">El asesor de la línea</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><small className="training-help">{help}</small></label>)}
      </div>
      <div className="auto-row"><label>Responde entre <input type="number" min={15} max={600} disabled={edit} value={form.minSeconds || ''} onChange={(e) => setForm({ ...form, minSeconds: Number(e.target.value) })}/> y <input type="number" min={15} max={900} disabled={edit} value={form.maxSeconds || ''} onChange={(e) => setForm({ ...form, maxSeconds: Number(e.target.value) })}/> segundos</label></div>
      <label className="training-field"><span>Mensaje de espera general<em>{form.message.length} / 300</em></span><textarea rows={2} maxLength={300} disabled={edit} placeholder="Por ejemplo: Dame un momento y te confirmo." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })}/></label>
      {dirty && <div className="training-save"><Button disabled={busy} onClick={() => void submit({ ...form, enabled: data.alone.enabled })}>Guardar</Button></div>}
    </div>
    <p className="training-help">Los chats que atiende Respi salen en la pestaña «Respi» de la Bandeja del asesor de esa línea. Cuando Respi pasa un chat según la guía de traspasos, le envía al cliente el mensaje de espera de ese caso y deja de escribir. El chat queda a nombre de quien lo recibe y le aparece en «Mías», con un resumen de la conversación, un seguimiento urgente (5 minutos) o normal (15 minutos) y el borrador de Respi. El mensaje de espera general se usa en los casos que la guía no da uno propio; si pregunta si es un bot, no le escribe nada. La clave de Groq de una línea reparte las consultas: si no tiene, usa la de la cuenta de Respi o la general.</p>
    <Dialog open={asking} onOpenChange={setAsking}><DialogContent><DialogHeader><DialogTitle>Respi atenderá sola</DialogTitle><DialogDescription>Respi les escribirá a los clientes de {lineNames ? `las líneas ${lineNames}` : 'las líneas de la cuenta elegida'} sin que una persona lea antes, entre {form.minSeconds} y {form.maxSeconds} segundos después de cada mensaje. Lo que no pueda resolver pasará al asesor de cada línea. Los chats de esas líneas que no son de nadie quedarán a nombre de Respi.</DialogDescription></DialogHeader><DialogFooter className="gap-2"><Button variant="outline" onClick={() => setAsking(false)}>Cancelar</Button><Button onClick={() => { setAsking(false); void submit({ ...form, enabled: true }); }}>Encender</Button></DialogFooter></DialogContent></Dialog>
  </Section>;
}
const ROLES: ['supervisor' | 'tecnico' | 'comercial', string, string][] = [
  ['supervisor', 'Supervisor', 'Insultos, acusaciones de estafa, denuncias, abogado o policía, posible fraude, devoluciones, cambios, cobros y cuando piden al gerente.'],
  ['tecnico', 'Servicio técnico', 'Fallas del equipo y garantías de algo que ya compraron.'],
  ['comercial', 'Gerente comercial', 'Mayoristas, empresas, cotizaciones formales y facturación a NIT.'],
];
/** Clave de Groq propia de una línea de Respi. Se comprueba antes de guardarla y nunca se vuelve a mostrar. */
function LineKey({ line, canSet, save }: { line: TrainingData['lines'][number]; canSet: boolean; save: Save }) {
  const request = useServerFn(saveRespiLineKey); const [key, setKey] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(value: string | null) {
    const parsed = lineKeyInput.safeParse({ lineId: line.id, key: value });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa la clave.'); return; }
    setError(''); setBusy(true); const ok = await save(request({ data: parsed.data }), value ? `Groq aceptó la clave de ${line.name}` : 'Clave de la línea eliminada'); setBusy(false); if (ok) setKey('');
  }
  return <div className="key-row"><div><strong>Clave de Groq de esta línea</strong><span className={line.hasKey ? 'online-label' : 'offline-label'}>{line.hasKey ? 'Propia' : 'Usa la de Respi'}</span></div>
    {canSet && <form className="key-form" onSubmit={(e) => { e.preventDefault(); void submit(key); }}><input type="password" autoComplete="off" aria-label={`Clave de Groq de ${line.name}`} placeholder={line.hasKey ? 'Escribe otra para reemplazarla' : 'gsk_…'} value={key} onChange={(e) => setKey(e.target.value)}/><Button type="submit" disabled={busy || !key.trim()}><KeyRound size={15}/>{busy ? 'Comprobando…' : 'Guardar'}</Button>{line.hasKey && <Button type="button" variant="outline" disabled={busy} onClick={() => void submit(null)}>Quitar</Button>}</form>}
    {error && <div role="alert" className="form-error">{error}</div>}</div>;
}

const FIELDS: [keyof Behaviour & string, string, string, number, number][] = [
  ['systemPrompt', 'Sobre la empresa', 'Quiénes son, qué venden y qué los hace diferentes', 8000, 6], ['tone', 'Tono', 'Por ejemplo: cercano, mensajes cortos, un emoji', 500, 2], ['businessInfo', 'Datos del negocio', 'Dirección, horario, formas de pago, envíos', 4000, 4],
  ['rulesDo', 'Siempre', 'Qué debe hacer siempre', 2000, 3], ['rulesDont', 'Nunca', 'Qué no debe hacer nunca', 2000, 3], ['escalation', 'Cuándo debe revisarlo una persona', 'Reclamos, garantías, pagos…', 2000, 3], ['signature', 'Firma', 'Opcional', 200, 1],
];
const MAIN = new Set<string>(['systemPrompt', 'businessInfo']);
function BehaviourForm({ data, who, save }: Part) {
  const request = useServerFn(saveTraining); const stored = data.profiles.find((p) => p.advisorId === who); const versions = data.versions.filter((v) => v.advisorId === who);
  const [base, setBase] = useState<Behaviour>(() => stored ? behaviour.parse(stored) : emptyBehaviour); const [form, setForm] = useState(base); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const dirty = (Object.keys(form) as (keyof Behaviour)[]).some((k) => form[k] !== base[k]);
  async function submit(next: Behaviour) {
    const parsed = behaviour.safeParse(next);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setError(''); setBusy(true); const ok = await save(request({ data: { ...parsed.data, advisorId: who } }), 'Entrenamiento guardado'); setBusy(false);
    if (ok) { setBase(parsed.data); setForm(parsed.data); }
  }
  return <Section title="Comportamiento" hint="Cada vez que guardas queda una versión que puedes recuperar." action={<label className="training-switch"><Switch checked={form.enabled} disabled={busy} aria-label="IA activa" onCheckedChange={(enabled) => setForm({ ...form, enabled })}/>{form.enabled ? 'Activa' : 'Pausada'}</label>}>
    <form className="member-form" onSubmit={(e) => { e.preventDefault(); void submit(form); }}>
      {who === null && !form.systemPrompt && <Button type="button" variant="outline" onClick={() => setForm({ ...starter, model: form.model, enabled: form.enabled, businessInfo: form.businessInfo })}>Empezar con una plantilla</Button>}
      <p className="training-note">Aquí solo va la información de la empresa. Cómo asesora Respi, qué puede decir y cuándo pasa un chat ya viene incluido.</p>
      {[FIELDS.filter(([n]) => MAIN.has(n)), FIELDS.filter(([n]) => !MAIN.has(n))].map((group, g) => { const list = group.map(([name, label, placeholder, max, rows]) => <label key={name} className="training-field"><span>{label}<em>{String(form[name]).length.toLocaleString('es-CO')} / {max.toLocaleString('es-CO')}</em></span><textarea rows={rows} maxLength={max} placeholder={placeholder} value={String(form[name])} onChange={(e) => setForm({ ...form, [name]: e.target.value })}/></label>); return g ? <details key={g} className="training-extra" open={!!group.some(([n]) => form[n]) || undefined}><summary>Ajustes propios (opcional)</summary>{list}</details> : <Fragment key={g}>{list}</Fragment>; })}
      <label>Modelo<select value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })}>{Object.entries(MODELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      {error && <div role="alert" className="form-error">{error}</div>}
      <div className="training-save"><Button type="submit" disabled={busy || !dirty}>{busy ? 'Guardando…' : 'Guardar entrenamiento'}</Button>
        {versions.length > 1 && <select className="inline-select" aria-label="Recuperar una versión" value="" onChange={(e) => { const v = versions.find((x) => x.id === e.target.value); if (v) { setForm(v.behaviour); toast.info(`Versión ${v.version} cargada. Pulsa Guardar para usarla.`); } }}><option value="">Recuperar una versión…</option>{versions.map((v) => <option key={v.id} value={v.id}>Versión {v.version} · {v.at ? shortDate(v.at) : ''} · {v.by}</option>)}</select>}</div>
    </form></Section>;
}

function RemoveButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  return <><Button size="icon" variant="ghost" title="Eliminar" aria-label={`Eliminar: ${label}`} onClick={() => setOpen(true)}><Trash2 size={14}/></Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Eliminar</DialogTitle><DialogDescription>«{label}» se borrará y no se puede recuperar.</DialogDescription></DialogHeader><DialogFooter className="gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button variant="destructive" onClick={() => { setOpen(false); onRemove(); }}>Eliminar</Button></DialogFooter></DialogContent></Dialog></>;
}

function KnowledgeList({ data, who, save }: Part) {
  const request = useServerFn(saveKnowledge); const remove = useServerFn(removeKnowledge); const items = data.knowledge.filter((k) => k.advisorId === who); const [editing, setEditing] = useState<Knowledge | 'new' | null>(null);
  const put = (input: KnowledgeInput, done: string) => save(request({ data: input }), done);
  return <Section title="Base de conocimiento" hint="Políticas y preguntas frecuentes. Si algo no está aquí ni en el inventario, Respi no contesta." action={<Button size="sm" variant="outline" onClick={() => setEditing('new')}><Plus size={14}/>Agregar</Button>}>
    {items.length ? <ul className="training-list">{items.map((k) => <li key={k.id} className={k.enabled ? '' : 'disabled'}><Switch checked={k.enabled} aria-label={`Usar ${k.title}`} onCheckedChange={(enabled) => void put({ ...k, enabled }, enabled ? 'Dato activado' : 'Dato desactivado')}/><div><strong>{k.title}</strong><small>{KINDS[k.kind]} · {k.content}</small></div><Button size="icon" variant="ghost" title="Editar" aria-label={`Editar: ${k.title}`} onClick={() => setEditing(k)}><Pencil size={14}/></Button><RemoveButton label={k.title} onRemove={() => void save(remove({ data: { id: k.id } }), 'Dato eliminado')}/></li>)}</ul> : <p>Todavía no hay datos. Empieza por garantía, envíos y formas de pago.</p>}
    {editing && <KnowledgeDialog item={editing === 'new' ? null : editing} who={who} onClose={() => setEditing(null)} onSave={put}/>}</Section>;
}
function KnowledgeDialog({ item, who, onClose, onSave }: { item: Knowledge | null; who: string | null; onClose: () => void; onSave: (input: KnowledgeInput, done: string) => Promise<boolean> }) {
  const [form, setForm] = useState({ kind: item?.kind ?? 'policy' as const, title: item?.title ?? '', content: item?.content ?? '' }); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); const parsed = knowledgeInput.safeParse({ ...form, ...(item ? { id: item.id } : {}), advisorId: who, enabled: item?.enabled ?? true });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setBusy(true); const ok = await onSave(parsed.data, 'Dato guardado'); setBusy(false); if (ok) onClose();
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}><DialogContent><DialogHeader><DialogTitle>{item ? 'Editar dato' : 'Nuevo dato'}</DialogTitle><DialogDescription>Los precios van en Inventario: los que escribas aquí, Respi no los usa.</DialogDescription></DialogHeader><form className="member-form" onSubmit={(e) => void submit(e)}>
    <label>Tipo<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Knowledge['kind'] })}>{Object.entries(KINDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label><label>Título<input required maxLength={150} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/></label><label className="training-field">Contenido<textarea required rows={5} maxLength={4000} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })}/></label>{error && <div role="alert" className="form-error">{error}</div>}
    <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>Guardar</Button></DialogFooter></form></DialogContent></Dialog>;
}

function ExampleList({ data, who, save }: Part) {
  const request = useServerFn(saveExample); const remove = useServerFn(removeExample); const items = data.examples.filter((x) => x.advisorId === who); const [editing, setEditing] = useState<Example | 'new' | null>(null); const [customer, setCustomer] = useState(''); const [reply, setReply] = useState('');
  const open = (x: Example | 'new') => { setCustomer(x === 'new' ? '' : x.customer); setReply(x === 'new' ? '' : x.reply); setEditing(x); };
  async function submit(e: FormEvent) {
    e.preventDefault(); const parsed = exampleInput.safeParse({ ...(editing && editing !== 'new' ? { id: editing.id } : {}), advisorId: who, customer, reply });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    if (await save(request({ data: parsed.data }), 'Ejemplo guardado')) setEditing(null);
  }
  return <Section title="Ejemplos" hint="«Así sí se responde». Respi imita el estilo, no los precios. Cada hora aprende sola de las correcciones de los asesores y de los chats que terminaron en venta, visita o financiación; si uno no te gusta, elimínalo." action={<Button size="sm" variant="outline" onClick={() => open('new')}><Plus size={14}/>Agregar</Button>}>
    {items.length ? <ul className="training-list">{items.map((x) => <li key={x.id}><div><strong>{x.customer}</strong><small>{x.reply}</small>{x.learned && <em className="training-learned">{x.learned}</em>}</div><Button size="icon" variant="ghost" title="Editar" aria-label={`Editar: ${x.customer}`} onClick={() => open(x)}><Pencil size={14}/></Button><RemoveButton label={x.customer} onRemove={() => void save(remove({ data: { id: x.id } }), 'Ejemplo eliminado')}/></li>)}</ul> : <p>Sin ejemplos todavía.</p>}
    <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}><DialogContent><DialogHeader><DialogTitle>Ejemplo de respuesta</DialogTitle><DialogDescription>No incluyas nombres ni datos reales de clientes.</DialogDescription></DialogHeader><form className="member-form" onSubmit={(e) => void submit(e)}><label className="training-field">El cliente escribe<textarea required rows={2} maxLength={1000} value={customer} onChange={(e) => setCustomer(e.target.value)}/></label><label className="training-field">La respuesta ideal<textarea required rows={4} maxLength={1500} value={reply} onChange={(e) => setReply(e.target.value)}/></label><DialogFooter className="gap-2"><Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button><Button type="submit">Guardar</Button></DialogFooter></form></DialogContent></Dialog></Section>;
}

function Playground({ who, handoffMessage, nightOn }: { who: string | null; handoffMessage: string; nightOn: boolean }) {
  const [night, setNight] = useState(nightOn);
  // Si enciende o apaga el modo noche, el probador lo sigue y empieza otra charla.
  useEffect(() => { setNight(nightOn); setTurns([]); setError(''); }, [nightOn]);
  const request = useServerFn(testTraining); const [turns, setTurns] = useState<{ out: boolean; body: string; info?: Reply }[]>([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); const body = text.trim(); if (!body || busy) return;
    const next = [...turns, { out: false, body }]; setTurns(next); setText(''); setError(''); setBusy(true);
    const r = await request({ data: { advisorId: who, night, messages: next.filter((t) => !t.info?.silent).slice(-30).map((t) => ({ out: t.out, body: t.body.slice(0, 1500) })) } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor.' }));
    setBusy(false); if (r.ok) setTurns([...next, { out: true, body: r.data.handoff ? (r.data.notice === undefined ? handoffMessage : r.data.notice) || '(No le escribe nada al cliente)' : r.data.silent ? 'Respi no contestaría' : r.data.reply, info: r.data }]); else { setError(r.error); setTurns(turns); setText(body); }
  }
  return <section className="training-card playground"><header><div><h2>Probador</h2><p>Escribe como si fueras el cliente. Usa lo que ya guardaste y no envía nada.</p></div><label className="training-switch"><Moon size={15}/><Switch checked={night} disabled={busy} aria-label="Probar como de noche" onCheckedChange={(on) => { setNight(on); setTurns([]); setError(''); }}/>{night ? 'De noche' : 'De día'}</label>{turns.length > 0 && <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setTurns([]); setError(''); }}>Reiniciar</Button>}</header>
    <div className="playground-chat">{!turns.length && <div className="empty-state"><Respi/>¡Ponme a prueba!</div>}{turns.map((t, i) => <div key={i} className={`message-bubble ${t.out ? 'outgoing' : 'incoming'}`}><p>{t.body}</p>{t.info && <small>{t.info.needsHuman && <><CircleAlert size={12}/> {t.info.handoff ? `Pasaría el chat a ${t.info.handoff}: ` : t.info.silent ? '' : 'Pediría revisión: '}{t.info.reason}<br/></>}{t.info.handoff && <>Borrador que recibe {t.info.handoff}: {t.info.reply}<br/></>}{t.info.byCode && <>{t.info.byCode === 'modo noche' ? 'La escribió la IA del modo noche' : `La armó el código con el inventario; ${t.info.byCode}`}<br/></>}{t.info.nextStep && <>Consejo para el asesor: {t.info.nextStep}<br/></>}{t.info.sources.length ? `Datos relacionados: ${t.info.sources.join(', ')}` : 'Sin datos relacionados'}</small>}</div>)}{busy && <p>Respi está escribiendo…</p>}{error && <div role="alert" className="form-error">{error}</div>}</div>
    <form className="key-form" onSubmit={(e) => void submit(e)}><input aria-label="Mensaje del cliente de prueba" maxLength={1500} placeholder="Busco un celular para fotos" value={text} onChange={(e) => setText(e.target.value)}/><Button type="submit" size="icon" title="Enviar prueba" disabled={busy || !text.trim()}><Send size={15}/></Button></form></section>;
}
