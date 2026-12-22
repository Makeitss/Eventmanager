import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MONITOR_PAGE, ONLY, type Only, type RangeInput } from '@/lib/admin';
import { getMonitorChats } from '@/lib/admin.functions';
import { fmtSecs } from '@/lib/analysis/rules';
import { useAuth } from '@/lib/crm/auth';
import { shortDate } from '@/lib/crm/commerce';
import { useLines } from '@/lib/crm/data';
import { stages } from '@/lib/crm/models';
import { StageBadge, useDebounced } from './inbox';

const time = (s: number | null) => (s === null ? '—' : fmtSecs(Math.round(s)));

/** Cada conversación del periodo con sus tiempos, su etapa y su resumen. Al tocar un cliente se abre su chat. */
export function MonitorChats({ range, only, onOnly }: { range: RangeInput; only: Only; onOnly: (only: Only) => void }) {
  const { user, profileReady } = useAuth(); const load = useServerFn(getMonitorChats); const lines = useLines();
  const [stage, setStage] = useState(''); const [search, setSearch] = useState(''); const term = useDebounced(search.trim()); const [limit, setLimit] = useState(MONITOR_PAGE);
  const input = { range, only, stage, search: term, limit };
  const { data, error, isFetching } = useQuery({
    queryKey: ['crm-dashboard', 'chats', user?.id, input], enabled: !!user && profileReady, refetchInterval: 120_000, placeholderData: keepPreviousData,
    queryFn: async () => { const r = await load({ data: input }); if (!r.ok) throw new Error(r.error); return r.data; },
  });
  const lineName = (id: string) => lines.find((l) => l.id === id)?.name ?? 'Línea';
  return <section className="monitor-chats" id="conversaciones" aria-label="Conversaciones del periodo"><h2 className="section-title">Conversaciones{data ? ` (${data.total.toLocaleString('es-CO')})` : ''}</h2>
    <div className="table-toolbar"><div className="search-field"><Search size={16}/><input aria-label="Buscar conversaciones" placeholder="Número, nombre, producto, ciudad…" maxLength={80} value={search} onChange={(e) => setSearch(e.target.value)}/></div>
      <select className="inline-select" aria-label="Qué conversaciones ver" value={only} onChange={(e) => onOnly(e.target.value as Only)}>{(Object.keys(ONLY) as Only[]).map((k) => <option key={k} value={k}>{ONLY[k]}</option>)}</select>
      <select className="inline-select" aria-label="Etapa" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">Todas las etapas</option>{stages.map((s) => <option key={s}>{s}</option>)}</select></div>
    {error ? <p role="alert">{error.message}</p> : !data ? <p>Cargando…</p> : !data.rows.length ? <p className="settings-message">Ninguna conversación coincide.</p> : <>
      <div className="table-scroll" aria-busy={isFetching}><table className="crm-table"><thead><tr><th>Cliente</th><th>Línea</th><th>Resumen</th><th>Etapa</th><th>Último mensaje</th><th>1.ª respuesta</th><th>Promedio</th><th>Recibidos / enviados</th></tr></thead><tbody>
        {data.rows.map((c) => <tr key={c.id}><td><Link to="/app" search={{ chat: c.id }}><strong>{c.name}</strong></Link><small>{c.phone}</small>
          <div className="tags-row">{c.waiting && <span className="tag-late">Espera {time(c.waitingSec)}</span>}{c.unread > 0 && <span>{c.unread} sin leer</span>}{c.fresh && <span>Nueva</span>}{c.wholesale && <span>Mayorista</span>}{c.missed > 0 ? <span className="tag-late">{c.missed === 1 ? '1 llamada perdida' : `${c.missed} llamadas perdidas`}</span> : c.calls > 0 && <span>{c.calls === 1 ? '1 llamada' : `${c.calls} llamadas`}</span>}{c.ad && <span>Anuncio: {c.ad}</span>}</div></td>
          <td>{lineName(c.lineId)}</td><td className="wide-cell">{c.summary}{c.next && <small>Siguiente paso: {c.next}</small>}</td><td title={c.evidence || undefined}><StageBadge stage={c.stage}/><small>{c.byAi ? 'Leído por la IA' : 'Por reglas'}{c.temperature ? ` · ${c.temperature}` : ''}</small></td>
          <td>{c.lastT ? shortDate(c.lastT) : '—'}<small>{c.lastOut ? 'Del equipo' : 'Del cliente'}</small></td><td>{time(c.firstReply)}</td><td>{time(c.reply)}</td><td>{c.received} / {c.sent}</td></tr>)}
      </tbody></table></div>
      {data.partial && <p className="settings-message">Hay más conversaciones de las que se pueden leer de una vez. Elige un periodo más corto o una línea.</p>}
      {data.rows.length < data.total && limit < 500 && <Button variant="outline" size="sm" className="load-more" onClick={() => setLimit(Math.min(500, limit + 100))}>Ver más</Button>}</>}
  </section>;
}
