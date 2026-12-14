import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, CircleAlert, CircleCheck, Info, KeyRound, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/crm/auth';
import { analystKeyInput, clock, PERIODS, spell, spellSeconds, type Advisor, type Analysis as Answer, type Client, type Insights, type Period } from '@/lib/insights';
import { askAnalyst, getInsights, setAnalystKey } from '@/lib/insights.functions';
import { Respi } from './respi';

const IDEAS = ['¿Cuántas personas hay en visto en este momento?', '¿Cómo están trabajando los asesores?', '¿Cuántos mensajes por minuto envía cada asesor?', '¿Qué está frenando las ventas?', 'Dame un informe completo de la operación'];
const OFFLINE = 'No hay conexión con el servidor. Intenta de nuevo.';
const n = (value: number) => value.toLocaleString('es-CO');

export function Analysis() {
  const { user, profileReady, role } = useAuth(); const load = useServerFn(getInsights); const [period, setPeriod] = useState<Period>('hoy');
  const query = useQuery({
    queryKey: ['crm-insights', user?.id, period], enabled: !!user && profileReady && role === 'admin', refetchInterval: 60_000, placeholderData: keepPreviousData,
    queryFn: async () => { const r = await load({ data: { period } }); if (!r.ok) throw new Error(r.error); return r.data; },
  });
  const data = query.data; const i = data?.insights;
  return <main className="standard-page analysis-page">
    <div className="page-heading"><div><h1>Análisis</h1><p>Pregunta cómo va tu operación. Las cifras salen de tus datos; la IA las explica.</p></div></div>
    {!user ? <p className="settings-message">La demostración no incluye el análisis. Inicia sesión como administrador para usarlo.</p> : query.error && !i ? <p role="alert">{query.error.message}</p> : !data || !i ? <div className="empty-state"><Respi mood="loading"/>Reuniendo los datos…</div> : <>
      <div className="dashboard-filters"><div className="task-filters">{(Object.keys(PERIODS) as Period[]).map((p) => <Button key={p} size="sm" variant={period === p ? 'secondary' : 'ghost'} aria-pressed={period === p} onClick={() => setPeriod(p)}>{PERIODS[p]}</Button>)}</div><small className="text-muted-foreground">Actualizado a las {clock(i.at)}</small></div>
      {i.partial && <p className="settings-message">Hay más datos de los que se pueden sumar de una vez. Elige un periodo más corto para ver cifras completas.</p>}
      <Live i={i}/>
      <Analyst period={period} ready={data.ready}/>
      <h2 className="section-title">Asesores · {PERIODS[i.period].toLowerCase()}</h2><Advisors rows={i.advisors}/>
      <div className="chart-pair"><Waiting title="Esperan que les respondamos" empty="Nadie espera respuesta." rows={i.waitingList} total={i.live.waiting}/><Waiting title="Nos dejaron en visto" empty="Nadie en los últimos 7 días." rows={i.onReadList} total={i.live.onRead}/></div>
      <details className="glossary"><summary>¿Cómo se calcula?</summary><dl>
        <div><dt>Esperan respuesta</dt><dd>El cliente escribió de último y nadie le ha contestado. El CRM no sabe si alguien lo leyó en el celular.</dd></div>
        <div><dt>Nos dejaron en visto</dt><dd>WhatsApp marcó como leído nuestro último mensaje y el cliente no contestó. Cuenta los últimos 7 días. Si el cliente desactivó las confirmaciones de lectura, no aparece.</dd></div>
        <div><dt>Ritmo</dt><dd>Mensajes por minuto, contando solo los minutos en los que el asesor escribió.</dd></div>
        <div><dt>Respuesta típica</dt><dd>La mitad de las respuestas tardó menos que esto. Solo cuenta el horario laboral; la meta es {i.sla} min.</dd></div>
        <div><dt>Mensajes desde el celular</dt><dd>WhatsApp no dice quién escribió: se cuentan para la persona dueña de la línea. No incluye avisos automáticos ni lo que Respi envía sola.</dd></div>
      </dl></details>
      <KeyForm connected={data.key} ready={data.ready} onSaved={() => void query.refetch()}/>
    </>}
  </main>;
}

function Live({ i }: { i: Insights }) {
  const t = i.totals; const p = i.previous; const versus = (now: number, before: number) => `${n(before)} en el periodo anterior${now === before ? '' : now > before ? ' ↑' : ' ↓'}`;
  const tiles: [string, string, string][] = [
    ['Esperan respuesta ahora', n(i.live.waiting), i.live.waiting ? `${n(i.live.overdue)} pasaron la meta · la más larga, ${spell(i.live.longest)}` : 'Todo al día'],
    ['Nos dejaron en visto', n(i.live.onRead), `${n(i.live.unseen)} aún no leen nuestro mensaje`],
    ['Mensajes por minuto', n(i.live.perMinute), `${n(i.live.sentLastHour)} del equipo en la última hora`],
    ['Enviados', n(t.sent), versus(t.sent, p.sent)],
    ['Recibidos', n(t.received), versus(t.received, p.received)],
    ['Respuesta típica', spellSeconds(t.response), `${n(t.late)} de ${n(t.replies)} fuera de tiempo`],
    ['Ventas cerradas', n(t.won), versus(t.won, p.won)],
  ];
  return <dl className="kpi-grid analysis-kpis">{tiles.map(([label, value, hint]) => <div key={label}><dt>{label}</dt><dd>{value}</dd><small>{hint}</small></div>)}</dl>;
}

/** Cambia [C1] por el nombre del cliente, con enlace a su chat. La IA nunca recibió ese nombre. */
function Rich({ text, clients }: { text: string; clients: Client[] }) {
  return <>{text.split(/(\[C\d+\])/g).map((part, k) => { const c = clients[Number(/^\[C(\d+)\]$/.exec(part)?.[1]) - 1]; return c ? <Link key={k} to="/app" search={{ chat: c.id }}>{c.name || 'este cliente'}</Link> : <Fragment key={k}>{part}</Fragment>; })}</>;
}
const ICON = { bien: CircleCheck, atencion: CircleAlert, dato: Info };
function Analyst({ period, ready }: { period: Period; ready: boolean }) {
  const request = useServerFn(askAnalyst); const [talk, setTalk] = useState<Answer[]>([]); const [question, setQuestion] = useState(''); const [asking, setAsking] = useState(''); const [error, setError] = useState(''); const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (talk.length || asking || error) end.current?.scrollIntoView({ block: 'nearest' }); }, [talk.length, asking, error]);
  async function ask(text: string) {
    const q = text.trim(); if (q.length < 3 || asking) return;
    setAsking(q); setError(''); setQuestion('');
    const r = await request({ data: { question: q, period, before: talk.slice(-3).map((a) => ({ question: a.question, answer: a.answer })) } }).catch(() => ({ ok: false as const, error: OFFLINE }));
    setAsking(''); if (r.ok) setTalk((t) => [...t, r.data]); else { setError(r.error); setQuestion(q); }
  }
  return <section className="analyst" aria-label="Pregúntale a la IA">
    <header><Respi mood={asking ? 'loading' : 'thinking'}/><div><h2>Pregúntale a tu analista</h2><p>Solo tú, como administrador, ves estas respuestas.</p></div></header>
    {(talk.length > 0 || asking || error) && <div className="analyst-talk" aria-live="polite">
      {talk.map((a, k) => <article key={k}><h3>{a.question}</h3><p className="analyst-answer"><Rich text={a.answer} clients={a.clients}/></p>
        {a.points.length > 0 && <ul>{a.points.map((p, j) => { const Icon = ICON[p.kind]; return <li key={j} className={p.kind}><Icon size={16} aria-label={p.kind === 'bien' ? 'Va bien' : p.kind === 'atencion' ? 'Requiere atención' : 'Dato'}/><span><Rich text={p.text} clients={a.clients}/></span></li>; })}</ul>}
        {a.actions.length > 0 && <div className="analyst-actions"><strong>Qué hacer ahora</strong><ol>{a.actions.map((x, j) => <li key={j}><Rich text={x} clients={a.clients}/></li>)}</ol></div>}
        <small>{PERIODS[a.period]} · datos de las {clock(Date.parse(a.at))}{a.note && ` · ${a.note}`}</small></article>)}
      {asking && <article><h3>{asking}</h3><p>Revisando tus datos…</p></article>}
      {error && <p role="alert" className="form-error">{error}</p>}<div ref={end}/>
    </div>}
    {ready ? <><div className="analyst-ideas">{IDEAS.map((x) => <Button key={x} type="button" variant="outline" size="sm" disabled={!!asking} onClick={() => void ask(x)}>{x}</Button>)}</div>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(question); }}><input aria-label="Tu pregunta para el analista" maxLength={400} placeholder="Pregunta algo sobre tu equipo, los chats o las ventas" value={question} onChange={(e) => setQuestion(e.target.value)}/><Button type="submit" disabled={!!asking || question.trim().length < 3}><Send size={15}/>Preguntar</Button></form></>
      : <p className="settings-message">Para hacer preguntas, conecta la IA al final de esta página.</p>}
  </section>;
}

function Advisors({ rows }: { rows: Advisor[] }) {
  return <div className="table-scroll"><table className="crm-table"><thead><tr><th>Asesor</th><th>Mensajes</th><th>Última hora</th><th title="Mensajes por minuto, solo en los minutos en que escribió">Ritmo / min</th><th>Clientes</th><th>Respuesta típica</th><th>Fuera de tiempo</th><th>Le esperan</th><th>En visto</th><th>Ventas</th><th>Llamadas</th><th>Tareas vencidas</th><th>Actividad</th></tr></thead><tbody>
    {rows.map((a) => <tr key={a.id}><td><strong>{a.name}</strong><small className="table-hint">Línea {a.line}</small></td><td>{n(a.sent)}</td><td>{n(a.lastHour)}</td><td>{n(a.pace)}</td><td>{n(a.chats)}</td><td>{spellSeconds(a.response)}</td><td>{n(a.late)} de {n(a.replies)}</td><td>{n(a.waiting)}</td><td>{n(a.onRead)}</td><td>{n(a.won)}</td><td>{n(a.callsOut)}</td><td>{n(a.tasksLate)}</td><td>{a.first === null ? 'Sin mensajes' : `${clock(a.first)} a ${clock(a.last)}`}</td></tr>)}
    {!rows.length && <tr><td colSpan={13}>Todavía no hay líneas ni mensajes.</td></tr>}
  </tbody></table></div>;
}
function Waiting({ title, empty, rows, total }: { title: string; empty: string; rows: Client[]; total: number }) {
  return <section className="chart-card" aria-label={title}><h2>{title} ({n(total)})</h2>{!rows.length ? <p className="text-muted-foreground">{empty}</p> : <ul className="waiting-list">{rows.map((c) => <li key={c.id}><Link to="/app" search={{ chat: c.id }}><span><strong>{c.name}</strong><small>{[c.advisor, c.stage, c.interest].filter(Boolean).join(' · ')}</small></span><em>{spell(c.minutes)}</em><ArrowRight size={14}/></Link></li>)}</ul>}{total > rows.length && <p className="text-muted-foreground">Se muestran {rows.length} de {n(total)}.</p>}</section>;
}

function KeyForm({ connected, ready, onSaved }: { connected: boolean; ready: boolean; onSaved: () => void }) {
  const request = useServerFn(setAnalystKey); const [key, setKey] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(value: string | null) {
    const parsed = analystKeyInput.safeParse({ key: value }); if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa la clave.'); return; }
    setError(''); setBusy(true); const r = await request({ data: parsed.data }).catch(() => ({ ok: false as const, error: OFFLINE })); setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setKey(''); toast.success(value ? 'Groq aceptó la clave' : 'Clave eliminada'); onSaved();
  }
  return <details className="glossary" open={!ready}><summary>Conexión con la IA · {connected ? 'clave propia conectada' : ready ? 'usa la clave de Entrenamiento IA' : 'sin conectar'}</summary>
    <div className="key-row"><form className="key-form" onSubmit={(e) => { e.preventDefault(); void submit(key); }}><input type="password" autoComplete="off" aria-label="Clave de Groq para el análisis" placeholder={connected ? 'Escribe otra para reemplazarla' : 'gsk_…'} value={key} onChange={(e) => setKey(e.target.value)}/><Button type="submit" disabled={busy || !key.trim()}><KeyRound size={15}/>{busy ? 'Comprobando…' : 'Guardar'}</Button>{connected && <Button type="button" variant="outline" disabled={busy} onClick={() => void submit(null)}>Quitar</Button>}</form>
      {error && <div role="alert" className="form-error">{error}</div>}
      <p className="training-help">La clave se comprueba, se guarda cifrada y no se vuelve a mostrar. La IA recibe cifras y los nombres de tu equipo; nunca mensajes, teléfonos ni nombres de clientes. En Groq el límite es por cuenta: otra clave de la misma cuenta no da más cupo.</p></div></details>;
}
