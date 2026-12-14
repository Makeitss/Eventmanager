import { useMemo, useState, type DragEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CalendarPlus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/crm/auth';
import { shortDate, useCanEdit, usePeople, useTasks } from '@/lib/crm/commerce';
import { useConversations, useLines } from '@/lib/crm/data';
import { cop, initials, interestLabel, pricesLabel, stages, type Conversation } from '@/lib/crm/models';
import { attention, CHANCE, daysIn, isOpen, pipelineSummary, STUCK_DAYS } from '@/lib/pipeline';
import { CallButton } from './calls';
import { StageSelect, TaskDialog, useStageChange } from './client-tools';

/** Cuándo entró cada chat a su etapa actual. */
function useStageSince() {
  const { user, profileReady } = useAuth();
  const { data } = useQuery({
    queryKey: ['crm-history', 'since', user?.id], enabled: !!user && profileReady,
    queryFn: async () => {
      const r = await supabase.from('stage_history').select('conversation_id,at').order('id', { ascending: false }).limit(1000);
      if (r.error) throw r.error;
      const since = new Map<string, string>();
      for (const h of r.data) if (h.conversation_id && h.at && !since.has(h.conversation_id)) since.set(h.conversation_id, h.at);
      return since;
    },
  });
  return data;
}

const COLUMN = 20;
export function Pipeline() {
  const { user } = useAuth(); const { conversations, total, isLoading, error } = useConversations(); const canEdit = useCanEdit(); const { change, dialog } = useStageChange();
  const since = useStageSince(); const { tasks } = useTasks(); const lines = useLines(); const { people, nameOf } = usePeople();
  const [search, setSearch] = useState(''); const [lineId, setLineId] = useState(''); const [owner, setOwner] = useState(''); const [onlyAlert, setOnlyAlert] = useState(false); const [more, setMore] = useState<Record<string, number>>({});
  const [dragged, setDragged] = useState<string | null>(null); const [over, setOver] = useState<string | null>(null); const [task, setTask] = useState<Conversation | null>(null);

  const deals = useMemo(() => {
    const next = new Map<string, { title: string; dueAt: string | null }>();
    for (const t of tasks) if (t.chatId && !next.has(t.chatId)) next.set(t.chatId, t); // Vienen del más próximo al más lejano.
    return conversations.map((c) => { const step = next.get(c.id); const d = { ...c, since: since?.get(c.id) ?? c.firstT ?? null, dueAt: step?.dueAt ?? null, step: step?.title ?? null }; return { ...d, alert: attention(d) }; });
  }, [conversations, tasks, since]);
  const term = search.trim().toLowerCase();
  const inView = deals.filter((d) => (!lineId || d.lineId === lineId) && (!owner || (owner === 'none' ? !d.assignedTo : d.assignedTo === owner)) && (!term || [d.name, d.phone, interestLabel(d)].join(' ').toLowerCase().includes(term)));
  const sum = pipelineSummary(inView); const alerts = inView.filter((d) => d.alert).length;
  const shown = onlyAlert ? inView.filter((d) => d.alert) : inView;

  // También en dragenter: al soltar muy rápido, el navegador no alcanza a enviar dragover.
  const accept = (e: DragEvent, stage: string) => { if (!dragged) return; e.preventDefault(); if (over !== stage) setOver(stage); };
  const drop = (stage: string) => { const chat = conversations.find((c) => c.id === dragged); setDragged(null); setOver(null); if (chat) change(chat, stage); };

  return <main className="standard-page">
    <div className="page-heading"><div><h1>Pipeline de ventas</h1><p>{canEdit ? 'Arrastra una tarjeta o usa su lista para cambiarla de etapa.' : 'Una visión clara de cada oportunidad.'}</p></div></div>
    {error ? <p role="alert">No se pudo cargar el pipeline.</p> : isLoading ? <p>Cargando…</p> : <>
      <dl className="kpi-grid pipeline-kpis">
        <div><dt>Ventas abiertas</dt><dd>{sum.open}</dd><small>{cop(sum.openValue)} cotizados</small></div>
        <div title="Suma lo cotizado según qué tan cerca de cerrar está cada etapa. Es una estimación."><dt>Pronóstico estimado</dt><dd>{cop(sum.forecast)}</dd><small>Según la etapa</small></div>
        <div><dt>Ganadas</dt><dd>{sum.won}</dd><small>{cop(sum.wonValue)} según lo cotizado</small></div>
        <div><dt>Tasa de cierre</dt><dd>{sum.rate === null ? '—' : `${Math.round(sum.rate * 100)} %`}</dd><small>{sum.won} ganadas, {sum.lost} perdidas</small></div>
        <button type="button" className={onlyAlert ? 'selected' : ''} aria-pressed={onlyAlert} onClick={() => setOnlyAlert(!onlyAlert)}><span>Necesitan atención</span><strong>{alerts}</strong><small>{onlyAlert ? 'Ver todas' : 'Ver solo estas'}</small></button>
      </dl>
      <div className="table-toolbar pipeline-filters"><div className="search-field"><Search size={16}/><input aria-label="Buscar en el pipeline" placeholder="Cliente, número o producto" value={search} onChange={(e) => setSearch(e.target.value)}/></div>
        <select className="inline-select" aria-label="Línea" value={lineId} onChange={(e) => setLineId(e.target.value)}><option value="">Todas las líneas</option>{lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
        {user && <select className="inline-select" aria-label="Responsable" value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">Todos los responsables</option><option value="none">Sin asignar</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      </div>
      {conversations.length < total && <p className="settings-message">Se muestran los {conversations.length} chats más recientes de {total}. Las cifras de arriba solo cuentan estos.</p>}
      <div className="pipeline-board">{stages.map((s) => {
        const cards = shown.filter((c) => c.stage === s).sort((a, b) => Number(!!b.alert) - Number(!!a.alert)); const limit = more[s] ?? COLUMN;
        return <section key={s} aria-label={s} className={`pipeline-column ${over === s ? 'drop-target' : ''}`} onDragEnter={(e) => accept(e, s)} onDragOver={(e) => accept(e, s)} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }} onDrop={(e) => { e.preventDefault(); drop(s); }}>
          <h2><span className="status-dot"/>{s}<span>{cards.length}</span></h2><p className="pipeline-total">{cop(cards.reduce((n, c) => n + (c.prices[0] ?? 0), 0))}{CHANCE[s] !== undefined && <span title="Probabilidad de cierre que se usa para el pronóstico">{Math.round(CHANCE[s] * 100)} %</span>}</p>
          {cards.slice(0, limit).map((c) => { const days = daysIn(c.since); const open = isOpen(c.stage); return <article key={c.id} className={`pipeline-card ${dragged === c.id ? 'dragging' : ''} ${c.alert ? 'needs-attention' : ''}`} draggable={canEdit} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); setDragged(c.id); }} onDragEnd={() => { setDragged(null); setOver(null); }}>
            <Link to="/app" search={{ chat: c.id }} draggable={false}><span className="pipeline-card-name"><span className="mini-avatar">{initials(c.name)}</span><strong>{c.name}</strong></span><p>{interestLabel(c)}</p><strong>{c.prices.length ? pricesLabel(c) : 'Sin precio'}</strong></Link>
            {c.alert && <p className="deal-alert">{c.alert}{c.waiting && ` · ${c.minutes} min`}</p>}
            {open && user && <p className="deal-step"><CalendarClock size={12}/>{c.step ? <span title={c.step}>{c.step}{c.dueAt && ` · ${shortDate(c.dueAt)}`}</span> : 'Sin próximo paso'}</p>}
            <div><span>{user && c.assignedTo ? nameOf(c.assignedTo) : c.advisor}</span><span className={open && days !== null && days >= STUCK_DAYS ? 'wait-label' : ''} title={c.manualStage ? 'La etapa se puso a mano' : 'La etapa se calcula sola'}>{days === null ? '' : days === 0 ? 'Hoy en esta etapa' : `${days} ${days === 1 ? 'día' : 'días'} en esta etapa`}</span></div>
            {canEdit && <div className="deal-actions"><StageSelect chat={c} onChange={change}/>{open && <><CallButton chat={c}/><Button variant="ghost" size="icon" title="Programar seguimiento" aria-label={`Programar seguimiento de ${c.name}`} onClick={() => setTask(c)}><CalendarPlus size={16}/></Button></>}</div>}
          </article>; })}
          {cards.length > limit && <Button variant="ghost" size="sm" onClick={() => setMore({ ...more, [s]: limit + COLUMN })}>Ver {Math.min(COLUMN, cards.length - limit)} más</Button>}
          {!cards.length && <p className="pipeline-empty">Sin chats</p>}
        </section>;
      })}</div></>}
    {dialog}{task && <TaskDialog chat={{ id: task.id, name: task.name }} onClose={() => setTask(null)}/>}</main>;
}
