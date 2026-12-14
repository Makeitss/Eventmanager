import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { MessageSquare, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/crm/auth';
import { dueGroup, useCanEdit, useCustomers, usePeople, useTasks, type Due } from '@/lib/crm/commerce';
import { PAGE, useConversations } from '@/lib/crm/data';
import { cop, initials, interestLabel, NO_DATA, pricesLabel, stages } from '@/lib/crm/demo';
import { ClientSheet, StageSelect, TaskDialog, TaskItem, useStageChange } from './client-tools';
import { StageBadge } from './inbox';

function PageHeading({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{children}</div>;
}
function useDebounced(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = setTimeout(() => setSettled(value), 300); return () => clearTimeout(t); }, [value]);
  return settled;
}

export function Pipeline() {
  const { conversations, total, isLoading, error } = useConversations(); const canEdit = useCanEdit(); const { change, dialog } = useStageChange();
  const [dragged, setDragged] = useState<string | null>(null); const [over, setOver] = useState<string | null>(null);
  // También en dragenter: al soltar muy rápido, el navegador no alcanza a enviar dragover.
  const accept = (e: DragEvent, stage: string) => { if (!dragged) return; e.preventDefault(); if (over !== stage) setOver(stage); };
  const drop = (stage: string) => { const chat = conversations.find((c) => c.id === dragged); setDragged(null); setOver(null); if (chat) change(chat, stage); };
  return <main className="standard-page"><PageHeading title="Pipeline de ventas" subtitle={canEdit ? 'Arrastra una tarjeta o usa su lista para cambiarla de etapa.' : 'Una visión clara de cada oportunidad.'}/>
    {error ? <p role="alert">No se pudo cargar el pipeline.</p> : isLoading ? <p>Cargando…</p> : <>
      {conversations.length < total && <p className="settings-message">Se muestran los {conversations.length} chats más recientes de {total}.</p>}
      <div className="pipeline-board">{stages.map((s) => {
        const cards = conversations.filter((c) => c.stage === s);
        return <section key={s} aria-label={s} className={`pipeline-column ${over === s ? 'drop-target' : ''}`} onDragEnter={(e) => accept(e, s)} onDragOver={(e) => accept(e, s)} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }} onDrop={(e) => { e.preventDefault(); drop(s); }}>
          <h2><span className="status-dot"/>{s}<span>{cards.length}</span></h2><p className="pipeline-total">{cop(cards.reduce((sum, c) => sum + (c.prices[0] ?? 0), 0))}</p>
          {cards.map((c) => <article key={c.id} className={`pipeline-card ${dragged === c.id ? 'dragging' : ''}`} draggable={canEdit} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); setDragged(c.id); }} onDragEnd={() => { setDragged(null); setOver(null); }}>
            <Link to="/app" search={{ chat: c.id }} draggable={false}><span className="pipeline-card-name"><span className="mini-avatar">{initials(c.name)}</span><strong>{c.name}</strong></span><p>{interestLabel(c)}</p><strong>{c.prices.length ? pricesLabel(c) : 'Sin precio'}</strong></Link>
            <div><span>{c.advisor}</span><span className="wait-label">{c.waiting ? `${c.minutes} min` : c.manualStage ? 'Etapa manual' : 'Automática'}</span></div>
            {canEdit && <StageSelect chat={c} onChange={change}/>}
          </article>)}
        </section>;
      })}</div></>}{dialog}</main>;
}

export function Customers() {
  const [search, setSearch] = useState(''); const term = useDebounced(search.trim()); const [limit, setLimit] = useState(PAGE); const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setLimit(PAGE), [term]);
  const { customers, total, isLoading, error } = useCustomers(term, limit);
  return <main className="standard-page"><PageHeading title="Clientes" subtitle="Una sola ficha por cliente, aunque escriba a varias líneas."/>
    <div className="table-toolbar"><div className="search-field"><Search size={16}/><input aria-label="Buscar clientes" placeholder="Nombre, número, correo o etiqueta" value={search} onChange={(e) => setSearch(e.target.value)}/></div><span>{customers.length} de {total} clientes</span></div>
    {error ? <p role="alert">No se pudieron cargar los clientes.</p> : isLoading ? <p>Cargando…</p> : <div className="table-scroll"><table className="crm-table"><thead><tr><th>Cliente</th><th>Ciudad</th><th>Etiquetas</th><th>Etapa</th><th>Chats</th><th/></tr></thead><tbody>
      {customers.map((c) => <tr key={c.id}><td><button type="button" className="link-cell" onClick={() => setOpen(c.id)}><strong>{c.name}</strong><small>{c.phone}{c.doNotContact && ' · No contactar'}</small></button></td><td>{c.cities.join(', ') || NO_DATA}</td><td>{c.tags.join(', ') || '—'}</td><td>{c.chats[0] ? <StageBadge stage={c.chats[0].stage}/> : '—'}</td><td>{c.chats.length}</td><td>{c.chats[0] && <Button variant="ghost" size="icon" asChild title="Abrir conversación"><Link to="/app" search={{ chat: c.chats[0].id }}><MessageSquare/></Link></Button>}</td></tr>)}
      {!customers.length && <tr><td colSpan={6}>Ningún cliente coincide.</td></tr>}
    </tbody></table></div>}
    {customers.length < total && <Button variant="outline" size="sm" className="load-more" onClick={() => setLimit(limit + PAGE)}>Cargar más</Button>}
    {open && <ClientSheet contactId={open} onClose={() => setOpen(null)}/>}</main>;
}

const GROUPS: Due[] = ['Vencidos', 'Hoy', 'Próximos', 'Sin fecha'];
export function FollowUp() {
  const { user } = useAuth(); const canEdit = useCanEdit(); const { people } = usePeople(); const [who, setWho] = useState(''); const [done, setDone] = useState(false); const [adding, setAdding] = useState(false);
  const { tasks, isLoading, error } = useTasks({ done, ...(who ? { assignedTo: who } : {}) });
  const urgent = useConversations({ sort: 'prioridad', limit: PAGE });
  return <main className="standard-page"><PageHeading title="Seguimiento" subtitle="Lo que hay que hacer hoy y los chats que necesitan atención.">{canEdit && <Button onClick={() => setAdding(true)}><Plus size={16}/>Nuevo recordatorio</Button>}</PageHeading>
    <div className="table-toolbar"><div className="task-filters"><Button size="sm" variant={done ? 'ghost' : 'secondary'} onClick={() => setDone(false)}>Pendientes</Button><Button size="sm" variant={done ? 'secondary' : 'ghost'} onClick={() => setDone(true)}>Completados</Button></div>{user && <select className="inline-select" aria-label="Responsable" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Todo el equipo</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</div>
    {!user ? <p className="settings-message">La demostración no guarda seguimientos.</p> : error ? <p role="alert">No se pudieron cargar los seguimientos.</p> : isLoading ? <p>Cargando…</p> : !tasks.length ? <p className="settings-message">{done ? 'Todavía no hay seguimientos completados.' : 'No hay seguimientos pendientes. Puedes crearlos desde aquí o desde la ficha de cada chat.'}</p>
      : done ? <div className="task-list">{tasks.map((t) => <TaskItem key={t.id} task={t} showCustomer/>)}</div>
      : GROUPS.map((g) => { const group = tasks.filter((t) => dueGroup(t.dueAt) === g); return group.length > 0 && <section key={g}><h2 className="section-title">{g} · {group.length}</h2><div className="task-list">{group.map((t) => <TaskItem key={t.id} task={t} showCustomer/>)}</div></section>; })}
    <h2 className="section-title">Chats por prioridad</h2>
    <ChatTable view={urgent} column="Prioridad" value={(c) => c.priority ?? NO_DATA}/>
    {adding && <TaskDialog onClose={() => setAdding(false)}/>}</main>;
}

const LEVELS = { Todas: 0, 'Alta (60 o más)': 60, 'Media o alta (35 o más)': 35 } as const;
export function Opportunities() {
  const [level, setLevel] = useState<keyof typeof LEVELS>('Todas'); const [limit, setLimit] = useState(PAGE);
  const view = useConversations({ sort: 'puntaje', minScore: LEVELS[level], limit });
  return <main className="standard-page"><PageHeading title="Oportunidades de cierre" subtitle="Ventas abiertas, de la más cercana a comprar a la más lejana."/>
    <div className="table-toolbar"><select className="inline-select" aria-label="Nivel" value={level} onChange={(e) => { setLevel(e.target.value as keyof typeof LEVELS); setLimit(PAGE); }}>{Object.keys(LEVELS).map((l) => <option key={l}>{l}</option>)}</select><span>{view.conversations.length} de {view.total}</span></div>
    <ChatTable view={view} column="Puntaje" value={(c) => (c.score === null ? NO_DATA : `${c.score}/100`)}/>
    {view.conversations.length < view.total && <Button variant="outline" size="sm" className="load-more" onClick={() => setLimit(limit + PAGE)}>Cargar más</Button>}</main>;
}

type Chats = ReturnType<typeof useConversations>;
function ChatTable({ view, column, value }: { view: Chats; column: string; value: (c: Chats['conversations'][number]) => string }) {
  if (view.error) return <p role="alert">No se pudieron cargar los chats.</p>;
  if (view.isLoading) return <p>Cargando…</p>;
  return <div className="table-scroll"><table className="crm-table"><thead><tr><th>Cliente</th><th>Línea</th><th>Etapa</th><th>Producto</th><th>Precio</th><th>{column}</th><th/></tr></thead><tbody>
    {view.conversations.map((c) => <tr key={c.id}><td><strong>{c.name}</strong><small>{c.waiting ? `Esperando ${c.minutes} min` : c.phone}</small></td><td>{c.advisor}</td><td><StageBadge stage={c.stage}/></td><td>{interestLabel(c)}</td><td>{pricesLabel(c)}</td><td>{value(c)}</td><td><Button variant="ghost" size="icon" asChild title="Abrir conversación"><Link to="/app" search={{ chat: c.id }}><MessageSquare/></Link></Button></td></tr>)}
    {!view.conversations.length && <tr><td colSpan={7}>Nada por aquí.</td></tr>}
  </tbody></table></div>;
}
