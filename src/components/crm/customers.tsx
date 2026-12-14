import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Download, MapPin, MessageSquare, Pencil, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/crm/auth';
import { CUSTOMER_PAGE, shortDate, useCanEdit, useCustomerCounts, useCustomers, type Customer } from '@/lib/crm/commerce';
import { useLines } from '@/lib/crm/data';
import { initials, stages } from '@/lib/crm/models';
import { CallButton } from './calls';
import { ClientSheet, useAttended } from './client-tools';
import { ExportDialog } from './export-dialog';
import { StageBadge } from './inbox';

const today = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);

export function Customers() {
  const { user, role } = useAuth(); const lines = useLines(); const canEdit = useCanEdit();
  const [search, setSearch] = useState(''); const [term, setTerm] = useState(''); const [lineId, setLineId] = useState(''); const [stage, setStage] = useState('');
  const [open, setOpen] = useState<string | null>(null); const [downloading, setDownloading] = useState(false);
  useEffect(() => { const t = setTimeout(() => setTerm(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  // La página va unida a los filtros: al cambiar uno se vuelve a la primera.
  const view = JSON.stringify([term, lineId, stage]); const [at, setAt] = useState({ view, page: 0 }); const page = at.view === view ? at.page : 0; const top = useRef<HTMLDivElement>(null);
  const { customers, total, isLoading, isFetching, error } = useCustomers({ search: term, lineId, stage, page }); const pages = Math.max(1, Math.ceil(total / CUSTOMER_PAGE));
  const go = (p: number) => { setAt({ view, page: p }); top.current?.scrollIntoView({ block: 'start' }); };
  useEffect(() => setAt({ view, page: 0 }), [view]);
  const gone = page > 0 && !isLoading && !isFetching && !error && !customers.length;
  useEffect(() => { if (gone) setAt({ view, page: 0 }); }, [gone, view]);
  const counts = useCustomerCounts(lines.map((l) => l.id));
  const filtered = !!(term || lineId || stage);
  return <main className="standard-page">
    <div className="page-heading"><div><h1>Clientes</h1><p>Quién es cada cliente, quién lo atendió y en qué va.</p></div>{user && role === 'admin' && canEdit && <Button onClick={() => setDownloading(true)}><Download size={16}/>Descargar clientes</Button>}</div>
    <div className="client-groups" role="group" aria-label="Clientes por línea">
      {[{ id: '', name: 'Todos', n: counts?.total }, ...lines.map((l) => ({ id: l.id, name: l.name, n: counts?.lines[l.id] }))].map((g) => <button key={g.id} type="button" aria-pressed={lineId === g.id} className={lineId === g.id ? 'selected' : ''} onClick={() => setLineId(g.id)}><strong>{g.n ?? '…'}</strong><span>{g.id ? `Línea de ${g.name}` : g.name}</span></button>)}
    </div>
    <div className="table-toolbar client-filters" ref={top}><div className="search-field"><Search size={16}/><input aria-label="Buscar clientes" placeholder="Nombre, número, correo o etiqueta" value={search} onChange={(e) => setSearch(e.target.value)}/></div>
      <select className="inline-select" aria-label="Etapa" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">Todas las etapas</option>{stages.map((s) => <option key={s}>{s}</option>)}</select>
      {filtered && <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setTerm(''); setLineId(''); setStage(''); }}>Quitar filtros</Button>}
      <span aria-live="polite">{total ? `${page * CUSTOMER_PAGE + 1} a ${Math.min(total, (page + 1) * CUSTOMER_PAGE)} de ${total.toLocaleString('es-CO')} clientes` : '0 clientes'}</span></div>
    {error ? <p role="alert">No se pudieron cargar los clientes.</p> : isLoading ? <p>Cargando…</p> : !customers.length ? <p className="settings-message">{filtered ? 'Ningún cliente coincide con esta búsqueda.' : 'Todavía no hay clientes. Aparecerán cuando escriban por WhatsApp.'}</p>
      : <ul className={`client-grid ${isFetching ? 'is-loading' : ''}`} aria-busy={isFetching}>{customers.map((c) => <ClientCard key={c.id} client={c} canEdit={canEdit} onOpen={() => setOpen(c.id)}/>)}</ul>}
    {pages > 1 && !error && <nav className="client-pages" aria-label="Páginas de clientes"><Button variant="outline" size="sm" disabled={page === 0 || isFetching} onClick={() => go(page - 1)}><ChevronLeft size={15}/>Anterior</Button>
      <label>Página <select className="inline-select" value={page} disabled={isFetching} onChange={(e) => go(Number(e.target.value))}>{Array.from({ length: pages }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}</select> de {pages}</label>
      <Button variant="outline" size="sm" disabled={page >= pages - 1 || isFetching} onClick={() => go(page + 1)}>Siguiente<ChevronRight size={15}/></Button></nav>}
    {open && <ClientSheet contactId={open} onClose={() => setOpen(null)}/>}
    {downloading && <ExportDialog title="Descargar clientes" kinds={['clientes', 'google']} range={{ from: today(), to: today(), lineId: lineId || null }} onClose={() => setDownloading(false)}/>}
  </main>;
}

function ClientCard({ client: c, canEdit, onOpen }: { client: Customer; canEdit: boolean; onOpen: () => void }) {
  const people = useAttended(c.chats); const lines = useLines(); const last = c.chats[0]; const advisor = lines.find((l) => l.id === last?.lineId)?.name ?? '';
  const tone = [...c.id].reduce((n, x) => n + x.charCodeAt(0), 0) % 4;
  return <li className="client-card">
    <header><span className={`contact-avatar avatar-tone-${tone}`}>{initials(c.name)}</span><div><h2>{c.name}</h2><span>{c.phone}</span></div>{last && <StageBadge stage={last.stage}/>}</header>
    <div className="client-served"><h3>Lo atendió</h3>{people.length ? <ul>{people.slice(0, 3).map((p) => <li key={p.name} title={p.n === null ? 'Línea a la que escribió' : `${p.n} ${p.n === 1 ? 'respuesta' : 'respuestas'}`}><span className="mini-avatar">{initials(p.name)}</span>{p.name}</li>)}{people.length > 3 && <li>y {people.length - 3} más</li>}</ul> : <p>Nadie le ha respondido todavía</p>}</div>
    <p className="client-facts"><span><MapPin size={13}/>{c.cities.join(', ') || 'Sin ciudad'}</span><span>{last?.lastT ? `Último mensaje: ${shortDate(last.lastT)}` : ''}</span></p>
    {(c.tags.length > 0 || c.wholesale || c.doNotContact) && <div className="tags-row">{c.doNotContact && <span className="client-stop">No contactar</span>}{c.wholesale && <span>Mayorista</span>}{c.tags.slice(0, 4).map((t) => <span key={t}>{t}</span>)}{c.tags.length > 4 && <span>+{c.tags.length - 4}</span>}</div>}
    <footer><Button variant="outline" size="sm" aria-label={`${canEdit ? 'Editar' : 'Ver'} la ficha de ${c.name}`} onClick={onOpen}>{canEdit && <Pencil size={14}/>}{canEdit ? 'Editar ficha' : 'Ver ficha'}</Button>{last && <><CallButton chat={{ id: last.id, name: c.name, phone: c.phone, advisor, doNotContact: c.doNotContact }}/><Button variant="ghost" size="icon" asChild title="Abrir conversación"><Link to="/app" search={{ chat: last.id }} aria-label={`Abrir la conversación de ${c.name}`}><MessageSquare size={16}/></Link></Button></>}</footer>
  </li>;
}
