// Piezas comerciales que comparten la Bandeja, el Pipeline, Clientes y Seguimiento.
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { CalendarClock, Check, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { CONTACTED, contactInput, fromLocalInput, mayChangeTask, parseList, taskInput, toLocalInput, type ContactInput } from '@/lib/commerce';
import { assignChat, changeStage, finishTask, removeTask, saveContact, saveTask } from '@/lib/commerce.functions';
import { useAuth } from '@/lib/crm/auth';
import { dueGroup, shortDate, useCanEdit, useCustomer, usePeople, useSave, useStageHistory, useTasks, type Customer, type Task, type TaskView } from '@/lib/crm/commerce';
import { useLines } from '@/lib/crm/data';
import { initials, stages, type Conversation } from '@/lib/crm/models';
import { attendedBy } from '@/lib/served';
import { PersonalData } from './privacy';

type ChatRef = Pick<Conversation, 'id' | 'name' | 'stage'>;
export const READ_ONLY = 'Vista de solo lectura';

// ---------- Etapa ----------
/** Mueve un chat de etapa. Al perder una venta pide el motivo. `dialog` debe mostrarse en la página. */
export function useStageChange() {
  const request = useServerFn(changeStage); const save = useSave(); const client = useQueryClient();
  const [lost, setLost] = useState<ChatRef | null>(null); const [reason, setReason] = useState('');
  async function apply(chat: ChatRef, stage: string | null, why = '') {
    // Se ve al instante; al guardar (o fallar) se vuelve a leer lo que quedó en la base.
    if (stage) client.setQueriesData<{ rows: Conversation[]; total: number }>({ queryKey: ['crm-conversations'] }, (old) => old && { ...old, rows: old.rows.map((c) => (c.id === chat.id ? { ...c, stage, manualStage: true } : c)) });
    await save(request({ data: { conversationId: chat.id, stage, reason: why } }), stage ? `${chat.name} pasó a ${stage}` : 'La etapa vuelve a ser automática');
  }
  function change(chat: ChatRef, stage: string | null) {
    if (stage === chat.stage) return;
    if (stage === 'Perdido') { setReason(''); setLost(chat); } else void apply(chat, stage);
  }
  const dialog = <Dialog open={!!lost} onOpenChange={(open) => { if (!open) setLost(null); }}><DialogContent>
    <DialogHeader><DialogTitle>¿Por qué se perdió?</DialogTitle><DialogDescription>El motivo queda en el historial de {lost?.name}.</DialogDescription></DialogHeader>
    <form className="member-form" onSubmit={(e) => { e.preventDefault(); if (!lost || !reason.trim()) return; void apply(lost, 'Perdido', reason.trim()); setLost(null); }}>
      <label>Motivo<input autoFocus required maxLength={300} placeholder="Por ejemplo, compró en otro lugar" value={reason} onChange={(e) => setReason(e.target.value)}/></label>
      <DialogFooter className="gap-2"><Button type="button" variant="outline" onClick={() => setLost(null)}>Cancelar</Button><Button type="submit" disabled={!reason.trim()}>Marcar como perdido</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
  return { change, dialog };
}

export function StageSelect({ chat, onChange }: { chat: ChatRef; onChange: (chat: ChatRef, stage: string | null) => void }) {
  return <select className="inline-select" aria-label={`Etapa de ${chat.name}`} value={chat.stage} onChange={(e) => onChange(chat, e.target.value)}>
    {!stages.includes(chat.stage) && <option>{chat.stage}</option>}{stages.map((s) => <option key={s}>{s}</option>)}
  </select>;
}

export function StageHistory({ chatId }: { chatId: string }) {
  const { data, error, isLoading } = useStageHistory(chatId); const { nameOf } = usePeople();
  if (error) return <p>No se pudo cargar el historial.</p>;
  if (isLoading) return <p>Cargando…</p>;
  if (!data?.length) return <p className="text-muted-foreground">Sin cambios de etapa todavía.</p>;
  return <>{data.map((h) => <p key={h.id}><strong>{h.from_stage} → {h.to_stage}</strong><br/>{h.by_user ? nameOf(h.by_user) : 'Automático'}{h.source !== 'manual' && h.by_user ? ' (volvió a automático)' : ''} · {h.at ? shortDate(h.at) : ''}{h.evidence && <><br/>{h.evidence}</>}</p>)}</>;
}

// ---------- Asignar ----------
export function AssignSelect({ chat }: { chat: Pick<Conversation, 'id' | 'name' | 'assignedTo'> }) {
  const { role } = useAuth(); const { people, nameOf } = usePeople(); const request = useServerFn(assignChat); const save = useSave();
  const [target, setTarget] = useState<string | null>(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const manager = role === 'admin' || role === 'supervisor';
  async function confirm() {
    setBusy(true);
    const ok = await save(request({ data: { conversationId: chat.id, userId: target || null, note: note.trim() } }), target ? `Chat traspasado a ${nameOf(target)}` : 'Chat sin asignar');
    setBusy(false); if (ok) setTarget(null);
  }
  return <><select className="inline-select" aria-label="Asesor asignado" value={chat.assignedTo ?? ''} onChange={(e) => { setNote(''); setTarget(e.target.value); }}>
    <option value="" disabled={!manager}>Sin asignar</option>{chat.assignedTo && !people.some((p) => p.id === chat.assignedTo) && <option value={chat.assignedTo}>{nameOf(chat.assignedTo)}</option>}{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
  </select>
  <Dialog open={target !== null} onOpenChange={(open) => { if (!open && !busy) setTarget(null); }}><DialogContent>
    <DialogHeader><DialogTitle>{target ? `Traspasar a ${nameOf(target)}` : 'Dejar sin asignar'}</DialogTitle><DialogDescription>{target ? `Podrá ver y responder el chat de ${chat.name}. Los seguimientos pendientes pasan con él.` : `El chat de ${chat.name} quedará sin responsable.`}{!manager && ' Si el chat no es de tu línea, dejarás de verlo.'}</DialogDescription></DialogHeader>
    <label className="field-label">Nota para el equipo (opcional)<textarea maxLength={500} placeholder="Qué necesita saber quien lo recibe" value={note} onChange={(e) => setNote(e.target.value)}/></label>
    <DialogFooter className="gap-2"><Button variant="outline" disabled={busy} onClick={() => setTarget(null)}>Cancelar</Button><Button disabled={busy} onClick={() => void confirm()}>{target ? 'Traspasar' : 'Dejar sin asignar'}</Button></DialogFooter>
  </DialogContent></Dialog></>;
}

// ---------- Seguimientos ----------
export function TaskDialog({ task, chat, onClose }: { task?: Task; chat?: { id: string; name: string } | undefined; onClose: () => void }) {
  const { user, role } = useAuth(); const { people } = usePeople(); const request = useServerFn(saveTask); const save = useSave();
  const manager = role === 'admin' || role === 'supervisor';
  const [title, setTitle] = useState(task?.title ?? ''); const [due, setDue] = useState(toLocalInput(task?.dueAt ?? null)); const [who, setWho] = useState(task?.assignedTo ?? user?.id ?? ''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const local = (ms: number) => toLocalInput(new Date(ms).toISOString());
  const inDays = (days: number) => `${local(Date.now() + days * 86_400_000).slice(0, 10)}T09:00`;
  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = taskInput.safeParse({ ...(task ? { id: task.id } : {}), conversationId: chat?.id ?? task?.chatId ?? null, title, dueAt: fromLocalInput(due), assignedTo: who });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setBusy(true); const ok = await save(request({ data: parsed.data }), task ? 'Seguimiento actualizado' : 'Seguimiento creado'); setBusy(false);
    if (ok) onClose();
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}><DialogContent>
    <DialogHeader><DialogTitle>{task ? 'Editar seguimiento' : 'Nuevo seguimiento'}</DialogTitle><DialogDescription>{chat ? `Cliente: ${chat.name}` : task?.customer ? `Cliente: ${task.customer}` : 'Sin cliente: es un recordatorio general.'}</DialogDescription></DialogHeader>
    <form className="member-form" onSubmit={(e) => void submit(e)}>
      <label>Qué hay que hacer<input autoFocus required maxLength={200} placeholder="Por ejemplo, confirmar si ya aprobó Addi" value={title} onChange={(e) => setTitle(e.target.value)}/></label>
      <label>Cuándo<input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)}/></label>
      <div className="quick-dates"><Button type="button" size="sm" variant="outline" onClick={() => setDue(local(Date.now() + 3_600_000))}>En 1 hora</Button><Button type="button" size="sm" variant="outline" onClick={() => setDue(inDays(1))}>Mañana 9 a. m.</Button><Button type="button" size="sm" variant="outline" onClick={() => setDue(inDays(3))}>En 3 días</Button></div>
      {manager && <label>Responsable<select value={who} onChange={(e) => setWho(e.target.value)}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {error && <div role="alert" className="form-error">{error}</div>}
      <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}

function FinishDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const request = useServerFn(finishTask); const save = useSave(); const [contacted, setContacted] = useState<(typeof CONTACTED)[number] | null>(null); const [notes, setNotes] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); const ok = await save(request({ data: { id: task.id, done: true, contacted, notes } }), 'Seguimiento completado'); setBusy(false); if (ok) onClose(); }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}><DialogContent>
    <DialogHeader><DialogTitle>Completar seguimiento</DialogTitle><DialogDescription>{task.title}{task.customer && ` · ${task.customer}`}</DialogDescription></DialogHeader>
    <form className="member-form" onSubmit={(e) => void submit(e)}>
      <fieldset><legend>¿Contactaste al cliente?</legend>{CONTACTED.map((c) => <label key={c}><input type="radio" name="contacted" checked={contacted === c} onChange={() => setContacted(c)}/>{c}</label>)}</fieldset>
      <label>Resultado (opcional)<input maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)}/></label>
      <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>Completar</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}

export function TaskItem({ task, showCustomer = false }: { task: Task; showCustomer?: boolean }) {
  const { user, role } = useAuth(); const canEdit = useCanEdit() && mayChangeTask(task.assignedTo, { id: user?.id ?? '', admin: role === 'admin' }); const { nameOf } = usePeople(); const remove = useServerFn(removeTask); const reopen = useServerFn(finishTask); const save = useSave();
  const [open, setOpen] = useState<'edit' | 'finish' | 'remove' | null>(null); const close = () => setOpen(null); const late = !task.done && dueGroup(task.dueAt) === 'Vencidos';
  return <div className={`task-item ${late ? 'late' : ''}`}>
    <div><strong>{task.title}</strong><small><CalendarClock size={12}/>{task.dueAt ? shortDate(task.dueAt) : 'Sin fecha'}{task.assignedTo !== user?.id && ` · ${nameOf(task.assignedTo)}`}</small>
      {showCustomer && task.customer && (task.chatId ? <Link to="/app" search={{ chat: task.chatId }}>{task.customer}</Link> : <small>{task.customer}</small>)}
      {task.done && <small>{task.contacted ? `Contactado: ${task.contacted}` : 'Completado'}{task.notes && ` · ${task.notes}`}</small>}</div>
    {canEdit && <div className="task-actions">{task.done ? <Button size="sm" variant="ghost" onClick={() => void save(reopen({ data: { id: task.id, done: false, contacted: null, notes: '' } }), 'Seguimiento reabierto')}>Reabrir</Button> : <>
      <Button size="icon" variant="ghost" title="Completar" aria-label={`Completar: ${task.title}`} onClick={() => setOpen('finish')}><Check size={15}/></Button>
      <Button size="icon" variant="ghost" title="Editar" aria-label={`Editar: ${task.title}`} onClick={() => setOpen('edit')}><Pencil size={14}/></Button></>}
      <Button size="icon" variant="ghost" title="Eliminar" aria-label={`Eliminar: ${task.title}`} onClick={() => setOpen('remove')}><Trash2 size={14}/></Button></div>}
    {open === 'edit' && <TaskDialog task={task} onClose={close}/>}{open === 'finish' && <FinishDialog task={task} onClose={close}/>}
    <Dialog open={open === 'remove'} onOpenChange={(o) => { if (!o) close(); }}><DialogContent><DialogHeader><DialogTitle>Eliminar seguimiento</DialogTitle><DialogDescription>«{task.title}» se borrará y no se puede recuperar.</DialogDescription></DialogHeader><DialogFooter className="gap-2"><Button variant="outline" onClick={close}>Cancelar</Button><Button variant="destructive" onClick={() => { close(); void save(remove({ data: { id: task.id } }), 'Seguimiento eliminado'); }}>Eliminar</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}

export function TaskPanel({ view, chat }: { view: TaskView; chat?: { id: string; name: string } | undefined }) {
  const canEdit = useCanEdit(); const { tasks, isLoading, error } = useTasks(view); const [adding, setAdding] = useState(false);
  return <div className="task-panel">{error ? <p>No se pudieron cargar los seguimientos.</p> : isLoading ? <p>Cargando…</p> : tasks.length ? tasks.map((t) => <TaskItem key={t.id} task={t}/>) : <p className="text-muted-foreground">Sin seguimientos pendientes.</p>}
    {canEdit && chat && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus size={13}/>Nuevo seguimiento</Button>}{adding && <TaskDialog chat={chat} onClose={() => setAdding(false)}/>}</div>;
}

// ---------- Ficha única del cliente ----------
export function ClientSheet({ contactId, onClose }: { contactId: string; onClose: () => void }) {
  const { data, error, isLoading } = useCustomer(contactId); const canEdit = useCanEdit(); const { role } = useAuth(); const lines = useLines(); const { nameOf } = usePeople();
  const main = data?.chats[0];
  return <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}><SheetContent className="client-sheet">
    <SheetHeader><SheetTitle>{data?.name ?? 'Ficha del cliente'}</SheetTitle><SheetDescription>{data?.phone ?? ''}</SheetDescription></SheetHeader>
    {error ? <p role="alert">No se pudo cargar la ficha.</p> : isLoading ? <p>Cargando…</p> : !data ? <p>Este cliente ya no está disponible.</p> : <>
      <ContactForm key={data.id} customer={data} readOnly={!canEdit}/>
      <Section title="Quién lo atendió"><AttendedList chats={data.chats}/></Section>
      <Section title="Conversaciones">{data.chats.length ? data.chats.map((c) => <Link key={c.id} to="/app" search={{ chat: c.id }} onClick={onClose} className="sheet-chat"><MessageSquare size={15}/><span><strong>Línea {lines.find((l) => l.id === c.lineId)?.name ?? ''} · {c.stage}</strong><small>{c.lastT ? shortDate(c.lastT) : ''}{c.assignedTo && ` · ${nameOf(c.assignedTo)}`}</small></span></Link>) : <p>Sin conversaciones.</p>}</Section>
      <Section title="Seguimientos pendientes"><TaskPanel view={{ contactId: data.id }} chat={main && { id: main.id, name: data.name }}/></Section>
      {canEdit && (role === 'admin' || role === 'supervisor') && <PersonalData contactId={data.id} name={data.name} onErased={onClose}/>}
    </>}
  </SheetContent></Sheet>;
}
const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="sheet-section"><h3>{title}</h3>{children}</section>;

/** Personas que le respondieron al cliente, de la más reciente a la más antigua. */
export function useAttended(chats: Customer['chats']) {
  const lines = useLines(); const { nameOf } = usePeople();
  return attendedBy(chats, (id) => lines.find((l) => l.id === id)?.name ?? '', nameOf);
}
function AttendedList({ chats }: { chats: Customer['chats'] }) {
  const people = useAttended(chats);
  if (!people.length) return <p>Nadie le ha respondido todavía.</p>;
  return <ul className="attended-list">{people.map((p) => <li key={p.name}><span className="mini-avatar">{initials(p.name)}</span><span><strong>{p.name}</strong><small>{p.n === null ? 'Línea a la que escribió' : `${p.n} ${p.n === 1 ? 'respuesta' : 'respuestas'}`}{p.last && ` · ${p.n === null ? 'último mensaje' : 'última'}: ${shortDate(p.last)}`}</small></span></li>)}</ul>;
}

function ContactForm({ customer, readOnly }: { customer: Customer; readOnly: boolean }) {
  const { role } = useAuth(); const manager = role === 'admin' || role === 'supervisor'; const request = useServerFn(saveContact); const save = useSave();
  const initial = (c: Customer) => ({ name: c.name, email: c.email ?? '', cities: c.cities.join(', '), tags: c.tags.join(', '), wholesale: c.wholesale, doNotContact: c.doNotContact });
  // Se compara con lo que había al abrir: solo viaja lo que cambió, sin pisar lo que otra persona editó en otro campo.
  const [base, setBase] = useState(() => initial(customer)); const [form, setForm] = useState(base); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const dirty = (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== base[k]);
  async function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    const change: ContactInput = { contactId: customer.id };
    if (form.name !== base.name) change.name = form.name;
    if (form.email !== base.email) change.email = form.email;
    if (form.cities !== base.cities) change.cities = parseList(form.cities);
    if (form.tags !== base.tags) change.tags = parseList(form.tags);
    if (form.wholesale !== base.wholesale) change.wholesale = form.wholesale;
    if (form.doNotContact !== base.doNotContact) change.doNotContact = form.doNotContact;
    const parsed = contactInput.safeParse(change);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setBusy(true); const ok = await save(request({ data: parsed.data }), 'Ficha guardada'); setBusy(false);
    if (ok) setBase(form);
  }
  return <form className="member-form" onSubmit={(e) => void submit(e)}><fieldset disabled={readOnly || busy} className="contact-fields">
    <label>Nombre<input required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label>
    <label>Correo<input type="email" maxLength={200} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></label>
    <label>Ciudad<input value={form.cities} placeholder="Separa varias con comas" onChange={(e) => setForm({ ...form, cities: e.target.value })}/></label>
    <label>Etiquetas<input value={form.tags} placeholder="Por ejemplo, VIP, iPhone" onChange={(e) => setForm({ ...form, tags: e.target.value })}/></label>
    <label className="member-check"><input type="checkbox" checked={form.wholesale} onChange={(e) => setForm({ ...form, wholesale: e.target.checked })}/>Mayorista</label>
    <label className="member-check"><input type="checkbox" checked={form.doNotContact} disabled={base.doNotContact && !manager} onChange={(e) => setForm({ ...form, doNotContact: e.target.checked })}/>No contactar (bloquea los envíos)</label>
  </fieldset>{error && <div role="alert" className="form-error">{error}</div>}{readOnly ? <p>{READ_ONLY}</p> : <Button type="submit" disabled={!dirty || busy}>{busy ? 'Guardando…' : 'Guardar ficha'}</Button>}</form>;
}
