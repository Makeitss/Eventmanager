import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MAX_DAYS, rangeInput, type RangeInput } from '@/lib/admin';
import { getDashboard } from '@/lib/admin.functions';
import { fmtSecs } from '@/lib/analysis/rules';
import { lineTrouble } from '@/lib/crm/alerts';
import { useAuth } from '@/lib/crm/auth';
import { useLines, useOrgSettings } from '@/lib/crm/data';
import type { Only } from '@/lib/admin';
import { shortDate } from '@/lib/crm/commerce';
import { type AdRow, type LineTotals } from '@/lib/report';
import { MonitorChats } from './monitor-chats';
import { ExportDialog } from './export-dialog';

const day = (daysAgo = 0) => new Date(Date.now() - 5 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);
const time = (seconds: number | null) => (seconds === null ? '—' : fmtSecs(Math.round(seconds)));
const number = (n: number) => n.toLocaleString('es-CO');
const PERIODS = [['Hoy', 0], ['7 días', 6], ['30 días', 29]] as const;

const MEANING = {
  Conversaciones: 'Chats con al menos un mensaje en el periodo.',
  Nuevas: 'Clientes cuyo primer mensaje llegó en el periodo.',
  'Esperando ahora': 'Chats del periodo en los que el cliente escribió de último y nadie ha respondido.',
  'Sin leer ahora': 'Chats del periodo con mensajes del cliente sin respuesta.',
  Frías: 'El cliente dejó de responder por más horas que el límite de Configuración.',
  '1.ª respuesta': 'Promedio de lo que tarda el equipo en dar la primera respuesta, en horario laboral.',
  'Respuesta promedio': 'Promedio de todas las respuestas del equipo, en horario laboral.',
  'Fuera de tiempo': 'Respuestas que superaron el límite de atención (SLA).',
  'Llamadas perdidas': 'Llamadas del cliente que nadie contestó.',
} as const;
/** Más datos de las tablas, solo para el glosario. */
const TERMS = {
  Mayoristas: 'El cliente habló de revender, de comprar por cantidad o de su negocio. El mensaje del anuncio no cuenta.',
  Llamadas: 'Las que hizo el cliente y las que hizo el equipo.',
  'Última señal': 'Cuándo dio señales por última vez la conexión de esa línea con WhatsApp.',
  'Venta cerrada': 'El cliente dijo que pagó o recibió, o el equipo confirmó el pago, la factura o el envío. También se puede poner a mano.',
  'Resultados por anuncio': 'Clientes que empezaron a escribir en el periodo, según el mensaje del anuncio que tocaron. Una venta posterior cuenta para su anuncio.',
} as const;
/** Lo que se puede tocar en los indicadores para ver esos chats abajo. */
const OPENS: Partial<Record<keyof typeof MEANING, Only>> = { Conversaciones: 'all', Nuevas: 'fresh', 'Esperando ahora': 'waiting', 'Sin leer ahora': 'unread', Frías: 'cold', 'Fuera de tiempo': 'late', 'Llamadas perdidas': 'missed' };

export function Dashboard() {
  const { user, profileReady, role } = useAuth(); const lines = useLines(); const org = useOrgSettings(); const load = useServerFn(getDashboard);
  const [range, setRange] = useState<RangeInput>(() => ({ from: day(6), to: day(), lineId: null })); const [exporting, setExporting] = useState(false); const [only, setOnly] = useState<Only>('all');
  const show = (o: Only) => { setOnly(o); document.getElementById('conversaciones')?.scrollIntoView({ block: 'start' }); };
  const parsed = rangeInput.safeParse(range);
  const query = useQuery({
    queryKey: ['crm-dashboard', user?.id, range], enabled: !!user && profileReady && parsed.success, refetchInterval: 120_000, placeholderData: keepPreviousData,
    queryFn: async () => { const r = await load({ data: range }); if (!r.ok) throw new Error(r.error); return r.data; },
  });
  const report = query.data?.report; const t = report?.total;
  const kpis: [keyof typeof MEANING, string][] = t ? [
    ['Conversaciones', number(t.chats)], ['Nuevas', number(t.fresh)], ['Esperando ahora', number(t.waiting)], ['Sin leer ahora', number(t.unread)], ['Frías', number(t.cold)],
    ['1.ª respuesta', time(t.firstResponse)], ['Respuesta promedio', time(t.response)], ['Fuera de tiempo', number(t.breaches)], ['Llamadas perdidas', number(t.missedCalls)],
  ] : [];
  return <main className="standard-page dashboard-page">
    <div className="page-heading"><div><h1>Dashboard</h1><p>El pulso de tus conversaciones y tu equipo.</p></div>{role === 'admin' && <Button variant="outline" onClick={() => setExporting(true)}><Download size={16}/>Exportar</Button>}</div>
    <div className="dashboard-filters">
      <div className="task-filters">{PERIODS.map(([label, back]) => <Button key={label} size="sm" variant={range.from === day(back) && range.to === day() ? 'secondary' : 'ghost'} onClick={() => setRange({ ...range, from: day(back), to: day() })}>{label}</Button>)}</div>
      <label>Desde<input type="date" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })}/></label>
      <label>Hasta<input type="date" value={range.to} min={range.from} max={day()} onChange={(e) => setRange({ ...range, to: e.target.value })}/></label>
      <select className="inline-select" aria-label="Línea" value={range.lineId ?? ''} onChange={(e) => setRange({ ...range, lineId: e.target.value || null })}><option value="">Todas las líneas</option>{lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      <Button size="icon" variant="ghost" title="Actualizar" aria-label="Actualizar" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={15}/></Button>
    </div>
    {!parsed.success && <p role="alert" className="form-error">{parsed.error.issues[0]?.message}</p>}
    {query.error ? <p role="alert">{query.error.message}</p> : !report || !t ? <p>Cargando…</p> : <>
      {query.data?.partial && <p className="settings-message">Hay más datos de los que se pueden sumar de una vez. Elige un periodo más corto o una línea para ver cifras completas.</p>}
      <dl className="kpi-grid">{kpis.map(([label, value]) => <div key={label} title={MEANING[label]}><dt>{label}</dt><dd>{OPENS[label] ? <button type="button" aria-label={`${label}: ${value}. Ver estos chats`} onClick={() => show(OPENS[label]!)}>{value}</button> : value}</dd></div>)}</dl>
      <div className="chart-pair"><HourChart title="Clientes nuevos por hora" values={report.freshByHour} unit="clientes nuevos"/><HourChart title="Chats respondidos por hora" values={report.answeredByHour} unit="chats respondidos"/></div>
      <div className="chart-pair"><BarList title="Etapas" rows={report.stages}/><BarList title="Temas" rows={report.topics}/></div>
      <div className="chart-pair"><BarList title="Modelos más pedidos" rows={report.models}/><div className="chart-stack"><BarList title="Formas de pago" rows={report.payments}/><BarList title="Ciudades" rows={report.cities}/></div></div>
      <h2 className="section-title">Por línea</h2>
      <LineTable rows={lines.filter((l) => report.lines[l.id]).map((l) => ({ id: l.id, name: l.name, totals: report.lines[l.id]!, beat: l.lastBeat, trouble: lineTrouble(l, org?.alerts.staleLineMinutes ?? 30, Date.now()) ?? (l.lastBeat ? null : 'Sin vincular') }))}/>
      {query.data && query.data.ads.length > 0 && <><h2 className="section-title">Resultados por anuncio</h2><AdTable rows={query.data.ads}/></>}
      {parsed.success && <MonitorChats key={JSON.stringify(range)} range={range} only={only} onOnly={setOnly}/>}
      {query.data && <p className="respi-summary"><strong>Respi en este periodo:</strong> {number(query.data.drafts.approved)} borradores enviados sin cambios, {number(query.data.drafts.edited)} editados, {number(query.data.drafts.auto)} enviados por el contador, {number(query.data.drafts.discarded)} descartados y {number(query.data.drafts.silent)} veces prefirió no contestar.</p>}
      <details className="glossary"><summary>¿Qué significa cada dato?</summary><dl>{Object.entries({ ...MEANING, ...TERMS }).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><p>Los tiempos de respuesta, las respuestas fuera de tiempo y las llamadas se cuentan sobre toda la conversación, no solo sobre el periodo.</p></details>
    </>}
    {exporting && <ExportDialog range={range} onClose={() => setExporting(false)}/>}
  </main>;
}

function LineTable({ rows }: { rows: { id: string; name: string; totals: LineTotals; beat: string | null; trouble: string | null }[] }) {
  return <div className="table-scroll"><table className="crm-table"><thead><tr><th>Línea</th><th>Conversaciones</th><th>Nuevas</th><th>Sin leer</th><th>Esperando</th><th>Frías</th><th>Mayoristas</th><th>1.ª respuesta</th><th>Promedio</th><th>Fuera de tiempo</th><th>Llamadas del cliente / equipo</th><th>Mensajes recibidos / enviados</th><th>Estado</th></tr></thead><tbody>
    {rows.map(({ id, name, totals: t, beat, trouble }) => <tr key={id}><td><strong>{name}</strong></td><td>{t.chats}</td><td>{t.fresh}</td><td>{t.unread}</td><td>{t.waiting}</td><td>{t.cold}</td><td>{t.wholesale}</td><td>{time(t.firstResponse)}</td><td>{time(t.response)}</td><td>{t.breaches}</td><td>{t.callsIn} / {t.callsOut}{t.missedCalls > 0 && <small>{t.missedCalls} sin contestar</small>}</td><td>{t.received} / {t.sent}</td><td>{trouble ? <span className="line-trouble">{trouble}</span> : <span className="online-label">Al día</span>}{beat && <small>Última señal: {shortDate(beat)}</small>}</td></tr>)}
    {!rows.length && <tr><td colSpan={13}>No hay líneas.</td></tr>}
  </tbody></table></div>;
}

/** Qué anuncio trae compradores de verdad: solo cifras, por semana. */
function AdTable({ rows }: { rows: AdRow[] }) {
  const week = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return <div className="table-scroll"><table className="crm-table"><thead><tr><th>Anuncio</th><th>Semana del</th><th>Clientes nuevos</th><th>Siguieron escribiendo</th><th>Mayoristas</th><th>Cotizados o más</th><th>En financiación</th><th>Visitas</th><th>Ventas</th><th>Sin respuesta</th><th>1.ª respuesta (mediana)</th></tr></thead><tbody>
    {rows.map((r) => <tr key={`${r.week}${r.ad}`}><td><strong>{r.ad}</strong></td><td>{week(r.week)}</td><td>{r.chats}</td><td>{r.kept}</td><td>{r.wholesale}</td><td>{r.quoted}</td><td>{r.credit}</td><td>{r.visits}</td><td>{r.sales}</td><td>{r.silent}</td><td>{r.firstReply === null ? '—' : time(r.firstReply * 60)}</td></tr>)}
  </tbody></table></div>;
}

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'a. m.' : 'p. m.'}`;
/** Una sola serie: un solo color y sin leyenda; el valor exacto sale al pasar el mouse o con el teclado, y en la tabla. */
function HourChart({ title, values, unit }: { title: string; values: number[]; unit: string }) {
  const [at, setAt] = useState<number | null>(null); const max = Math.max(...values); const total = values.reduce((a, b) => a + b, 0);
  return <section className="chart-card" aria-label={title}><h2>{title}</h2>
    {!total ? <p className="text-muted-foreground">Sin datos en este periodo.</p> : <>
      <p className="chart-reading" aria-live="polite">{at === null ? `Mayor movimiento: ${hourLabel(values.indexOf(max))} (${max})` : `${hourLabel(at)}: ${values[at]} ${unit}`}</p>
      <div className="hour-bars" onMouseLeave={() => setAt(null)}>{values.map((v, h) => <button type="button" key={h} aria-label={`${hourLabel(h)}: ${v} ${unit}`} onMouseEnter={() => setAt(h)} onFocus={() => setAt(h)} onBlur={() => setAt(null)} onClick={() => setAt(h)}><span style={{ height: `${(v / max) * 100}%` }}/></button>)}</div>
      <div className="hour-axis" aria-hidden="true">{[0, 6, 12, 18].map((h) => <span key={h}>{hourLabel(h)}</span>)}</div>
      <details><summary>Ver como tabla</summary><table className="crm-table"><tbody>{values.map((v, h) => v > 0 && <tr key={h}><td>{hourLabel(h)}</td><td>{v}</td></tr>)}</tbody></table></details></>}
  </section>;
}
function BarList({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return <section className="chart-card" aria-label={title}><h2>{title}</h2>{!rows.length ? <p className="text-muted-foreground">Sin datos en este periodo.</p> : <ul className="bar-list">{rows.map(([label, n]) => <li key={label}><span title={label}>{label}</span><i><b style={{ width: `${(n / max) * 100}%` }}/></i><strong>{number(n)}</strong></li>)}</ul>}</section>;
}
