import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Copy, MessageSquare, Phone, PhoneCall, PhoneIncoming, PhoneOutgoing, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import type { RangeInput } from '@/lib/admin';
import { getCalls } from '@/lib/admin.functions';
import { callInfo, callInput, callReport, callTime, isMissed, OUTCOMES, outcomeLabel, type CallRow, type Outcome } from '@/lib/calls';
import { toLocalInput } from '@/lib/commerce';
import { saveCall } from '@/lib/commerce.functions';
import { useAuth } from '@/lib/crm/auth';
import { shortDate, useCanEdit, useSave } from '@/lib/crm/commerce';
import { useLines } from '@/lib/crm/data';
import type { Conversation } from '@/lib/crm/demo';
import { TaskDialog } from './client-tools';

type CallChat = Pick<Conversation, 'id' | 'name' | 'phone' | 'advisor' | 'doNotContact'>;
export function CallButton({ chat, size = 16 }: { chat: CallChat; size?: number }) {
  const canEdit = useCanEdit(); const [open, setOpen] = useState(false); const digits = chat.phone.replace(/\D/g, '');
  const why = !canEdit ? 'No disponible en esta vista' : chat.doNotContact ? 'Este cliente pidió no ser contactado' : digits.length < 7 ? 'WhatsApp oculta este número' : undefined;
  return <><Button variant="ghost" size="icon" disabled={!!why} title={why ?? 'Llamar'} aria-label={`Llamar a ${chat.name}`} onClick={() => setOpen(true)}><Phone size={size}/></Button>{open && <CallDialog chat={chat} onClose={() => setOpen(false)}/>}</>;
}

/** Llama (por WhatsApp o por teléfono) y registra cómo salió. Con `call` completa una que ya estaba. */
export function CallDialog({ chat, call, onClose }: { chat: CallChat; call?: CallRow; onClose: () => void }) {
  const request = useServerFn(saveCall); const save = useSave(); const [id] = useState(() => crypto.randomUUID());
  const [started, setStarted] = useState<number | null>(null); const [direction, setDirection] = useState<'out' | 'in'>(call && !call.out ? 'in' : 'out');
  const [outcome, setOutcome] = useState<Outcome | null>(null); const [minutes, setMinutes] = useState(call?.seconds ? String(Math.max(1, Math.round(call.seconds / 60))) : ''); const [notes, setNotes] = useState(call?.notes ?? '');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [followUp, setFollowUp] = useState(false); const [next, setNext] = useState(false);
  const digits = chat.phone.replace(/\D/g, ''); const phone = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent);
  const start = () => setStarted((s) => s ?? Date.now());
  function choose(o: Outcome) {
    setOutcome(o);
    // Propone la duración desde que se pulsó Llamar; la persona la corrige si hace falta.
    if (o === 'answered' && !minutes && started) setMinutes(String(Math.max(1, Math.round((Date.now() - started) / 60_000))));
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!outcome) { setError('Elige cómo salió la llamada'); return; }
    const seconds = outcome === 'answered' ? Math.round(Number(minutes.replace(',', '.') || 0) * 60) : 0;
    const parsed = callInput.safeParse({ id, conversationId: chat.id, messageId: call?.id ?? null, direction, outcome, startedAt: call?.t ?? new Date(started ?? Date.now()).toISOString(), seconds: Number.isFinite(seconds) ? seconds : -1, notes });
    if (!parsed.success) { setError(parsed.error.issues[0]?.path[0] === 'seconds' ? 'Revisa la duración' : parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setError(''); setBusy(true); const ok = await save(request({ data: parsed.data }), 'Llamada registrada'); setBusy(false);
    if (ok) { if (followUp) setNext(true); else onClose(); }
  }
  if (next) return <TaskDialog chat={{ id: chat.id, name: chat.name }} onClose={onClose}/>;
  return <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}><DialogContent className="call-dialog">
    <DialogHeader><DialogTitle>{call ? 'Completar llamada' : `Llamar a ${chat.name}`}</DialogTitle><DialogDescription>{call ? `${chat.name} · ${shortDate(call.t)}` : chat.phone}</DialogDescription></DialogHeader>
    {!call && <div className="call-ways">
      <Button asChild><a href={phone ? `https://wa.me/${digits}` : `https://web.whatsapp.com/send?phone=${digits}`} target="_blank" rel="noreferrer" onClick={start}><PhoneCall size={16}/>Por WhatsApp</a></Button>
      <Button asChild variant="outline"><a href={`tel:+${digits}`} onClick={start}><Smartphone size={16}/>Llamada normal</a></Button>
      <Button variant="ghost" size="icon" title="Copiar número" aria-label="Copiar número" onClick={() => { void navigator.clipboard.writeText(`+${digits}`).then(() => toast.success('Número copiado')); }}><Copy size={16}/></Button>
      <p>Por WhatsApp se abre el chat del cliente: pulsa el teléfono arriba. Úsalo con el WhatsApp de la línea {chat.advisor} abierto en este navegador.</p>
    </div>}
    <form className="member-form" onSubmit={(e) => void submit(e)}>
      <fieldset><legend>¿Cómo salió?</legend><div className="call-outcomes">{(Object.keys(OUTCOMES) as Outcome[]).map((o) => <Button key={o} type="button" size="sm" variant={outcome === o ? 'default' : 'outline'} aria-pressed={outcome === o} onClick={() => choose(o)}>{direction === 'in' && o !== 'answered' ? (o === 'busy' ? 'Estaba ocupado' : 'No se contestó') : direction === 'in' ? 'Se contestó' : OUTCOMES[o]}</Button>)}</div></fieldset>
      {!call && <label>Quién llamó<select value={direction} onChange={(e) => setDirection(e.target.value as 'out' | 'in')}><option value="out">Yo llamé al cliente</option><option value="in">El cliente me llamó</option></select></label>}
      {outcome === 'answered' && <label>Duración en minutos<input type="text" inputMode="decimal" value={minutes} onChange={(e) => setMinutes(e.target.value)}/></label>}
      <label>De qué hablaron<textarea rows={3} maxLength={1000} placeholder="Qué quiere, qué duda tiene y en qué quedaron" value={notes} onChange={(e) => setNotes(e.target.value)}/></label>
      <label className="member-check"><input type="checkbox" checked={followUp} onChange={(e) => setFollowUp(e.target.checked)}/>Programar un seguimiento al guardar</label>
      {error && <div role="alert" className="form-error">{error}</div>}
      <DialogFooter className="gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar llamada'}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}

function CallItem({ call, children }: { call: CallRow; children?: React.ReactNode }) {
  return <div className={`call-item ${isMissed(call) ? 'missed' : ''}`}>{call.out ? <PhoneOutgoing size={15}/> : <PhoneIncoming size={15}/>}<div>{children}<strong>{outcomeLabel(call, call.out)}{call.seconds ? ` · ${callTime(call.seconds)}` : ''}</strong><small>{call.out ? 'Al cliente' : 'Del cliente'} · {shortDate(call.t)}</small>{call.notes && <p>{call.notes}</p>}</div></div>;
}

/** Llamadas de un chat, en su ficha. */
export function CallHistory({ chat }: { chat: CallChat & { lineId: string } }) {
  const { user, profileReady } = useAuth(); const canEdit = useCanEdit(); const [editing, setEditing] = useState<CallRow | null>(null);
  const { data, error, isLoading } = useQuery({
    queryKey: ['crm-calls', 'chat', chat.id], enabled: !!user && profileReady, refetchInterval: 60_000,
    queryFn: async () => {
      const r = await supabase.from('messages').select('id,t,from_me,duration,extra').eq('conversation_id', chat.id).eq('type', 'call_log').order('t', { ascending: false }).limit(100);
      if (r.error) throw r.error;
      return r.data.map((m): CallRow => ({ id: m.id, chatId: chat.id, lineId: chat.lineId, t: m.t, out: m.from_me, ...callInfo(m.extra, m.duration) }));
    },
  });
  if (!user) return <p className="text-muted-foreground">La demostración no guarda llamadas.</p>;
  if (error) return <p>No se pudieron cargar las llamadas.</p>;
  if (isLoading) return <p>Cargando…</p>;
  if (!data?.length) return <p className="text-muted-foreground">Sin llamadas todavía.</p>;
  return <>{data.map((c) => <CallItem key={c.id} call={c}>{canEdit && !c.notes && <Button className="call-edit" size="sm" variant="ghost" onClick={() => setEditing(c)}>Completar</Button>}</CallItem>)}{editing && <CallDialog chat={chat} call={editing} onClose={() => setEditing(null)}/>}</>;
}

const day = (daysAgo = 0) => new Date(Date.now() - 5 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);
const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? 'a. m.' : 'p. m.'}`;
const percent = (n: number | null) => (n === null ? '—' : `${Math.round(n * 100)} %`);
const SHOW = { todas: 'Todas', devolver: 'Por devolver', perdidas: 'Perdidas', notas: 'Con notas' } as const;

/** Historial y análisis de llamadas de todo el equipo. */
export function CallsReport() {
  const { user, profileReady } = useAuth(); const lines = useLines(); const load = useServerFn(getCalls); const canEdit = useCanEdit();
  const [back, setBack] = useState(6); const [lineId, setLineId] = useState(''); const [show, setShow] = useState<keyof typeof SHOW>('todas'); const [limit, setLimit] = useState(50); const [calling, setCalling] = useState<{ chat: CallChat; call?: CallRow } | null>(null);
  const range: RangeInput = { from: day(back), to: day(), lineId: lineId || null };
  const { data, error, isLoading } = useQuery({ queryKey: ['crm-calls', 'report', user?.id, range], enabled: !!user && profileReady, refetchInterval: 60_000, placeholderData: keepPreviousData, queryFn: async () => { const r = await load({ data: range }); if (!r.ok) throw new Error(r.error); return r.data; } });
  if (!user) return <p className="settings-message">La demostración no guarda llamadas.</p>;
  if (error) return <p role="alert">{error.message}</p>;
  if (isLoading || !data) return <p>Cargando…</p>;
  const report = callReport(data.calls, lines.map((l) => l.id)); const t = report.total; const pending = new Set(data.toReturn);
  const list = data.calls.filter((c) => show === 'todas' || (show === 'devolver' ? pending.has(c.id) : show === 'perdidas' ? !c.out && isMissed(c) : !!c.notes));
  const chatOf = (c: CallRow): CallChat => ({ id: c.chatId, name: data.people[c.chatId]?.name ?? 'Cliente', phone: data.people[c.chatId]?.phone ?? '', advisor: lines.find((l) => l.id === c.lineId)?.name ?? '', doNotContact: data.people[c.chatId]?.doNotContact ?? false });
  return <>
    <div className="dashboard-filters"><div className="task-filters">{([['Hoy', 0], ['7 días', 6], ['30 días', 29]] as const).map(([label, n]) => <Button key={label} size="sm" variant={back === n ? 'secondary' : 'ghost'} onClick={() => setBack(n)}>{label}</Button>)}</div>
      <select className="inline-select" aria-label="Línea" value={lineId} onChange={(e) => setLineId(e.target.value)}><option value="">Todas las líneas</option>{lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
    {data.partial && <p className="settings-message">Hay más llamadas de las que se pueden sumar de una vez. Elige un periodo más corto o una línea.</p>}
    <dl className="kpi-grid">{([['Llamadas', t.total], ['Hechas', t.out], ['Recibidas', t.in], ['Nos contestan', percent(t.rate)], ['Perdidas', t.missedIn], ['Por devolver', pending.size], ['Duración promedio', t.average === null ? '—' : callTime(t.average)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <p className="respi-summary">{report.best === null ? 'Con más llamadas registradas, aquí verás a qué hora contestan más los clientes.' : `Los clientes contestan más hacia las ${hour(report.best)}: ${report.answeredByHour[report.best]} de ${report.outByHour[report.best]} llamadas.`}</p>
    <h2 className="section-title">Por línea</h2>
    <div className="table-scroll"><table className="crm-table"><thead><tr><th>Línea</th><th>Hechas</th><th>Nos contestan</th><th>Recibidas</th><th>Perdidas</th><th>Tiempo hablado</th><th>Promedio</th></tr></thead><tbody>{lines.filter((l) => !lineId || l.id === lineId).map((l) => { const x = report.lines[l.id]!; return <tr key={l.id}><td><strong>{l.name}</strong></td><td>{x.out}</td><td>{percent(x.rate)}</td><td>{x.in}</td><td>{x.missedIn}</td><td>{x.seconds ? callTime(x.seconds) : '—'}</td><td>{x.average === null ? '—' : callTime(x.average)}</td></tr>; })}</tbody></table></div>
    <h2 className="section-title calls-title">Historial</h2>
    <div className="task-filters">{(Object.keys(SHOW) as (keyof typeof SHOW)[]).map((k) => <Button key={k} size="sm" variant={show === k ? 'secondary' : 'ghost'} onClick={() => { setShow(k); setLimit(50); }}>{SHOW[k]}{k === 'devolver' && pending.size > 0 && ` · ${pending.size}`}</Button>)}</div>
    {!list.length ? <p className="settings-message">No hay llamadas aquí en este periodo.</p> : <div className="table-scroll"><table className="crm-table calls-table"><thead><tr><th>Cliente</th><th>Cuándo</th><th>Llamada</th><th>Línea</th><th>De qué hablaron</th><th/></tr></thead><tbody>{list.slice(0, limit).map((c) => { const chat = chatOf(c); return <tr key={c.id}><td><strong>{chat.name}</strong><small>{chat.phone}</small></td><td>{shortDate(c.t)}</td><td>{c.out ? 'Al cliente' : 'Del cliente'}<small className={isMissed(c) ? 'line-trouble' : ''}>{outcomeLabel(c, c.out)}{c.seconds ? ` · ${callTime(c.seconds)}` : ''}</small></td><td>{chat.advisor}</td><td className="call-notes">{c.notes || (canEdit ? <Button size="sm" variant="ghost" onClick={() => setCalling({ chat, call: c })}>Completar</Button> : '—')}</td><td><CallButton chat={chat}/><Button asChild variant="ghost" size="icon" title="Abrir chat"><Link to="/app" search={{ chat: c.chatId }}><MessageSquare size={15}/></Link></Button></td></tr>; })}</tbody></table></div>}
    {list.length > limit && <Button variant="outline" size="sm" className="load-more" onClick={() => setLimit(limit + 50)}>Cargar más</Button>}
    <p className="text-muted-foreground calls-help">Las llamadas que recibe la línea entran solas cuando el puente está conectado. Las que hace el equipo se registran con el botón Llamar.</p>
    {calling && <CallDialog chat={calling.chat} {...(calling.call ? { call: calling.call } : {})} onClose={() => setCalling(null)}/>}
  </>;
}
