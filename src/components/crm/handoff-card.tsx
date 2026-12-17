import { parseSummary, UNKNOWN } from '@/lib/handoff';

/** Una nota del chat. Si es el resumen de un traspaso de Respi, se muestra como tarjeta con su tipo y su prioridad. */
export function NoteBody({ body }: { body: string }) {
  const s = parseSummary(body);
  if (!s) return <p>{body}</p>;
  return <article className={`handoff-card ${s.urgent ? 'is-urgent' : ''}`} aria-label={`Traspaso de Respi: ${s.kind}, ${s.urgent ? 'urgente' : 'normal'}`}>
    <header><strong>Traspaso de Respi</strong><span className="handoff-badge">{s.kind}</span><span className={`handoff-badge ${s.urgent ? 'urgent' : ''}`}>{s.urgent ? 'URGENTE' : 'NORMAL'}</span></header>
    <small>Para: {s.to}</small>
    {s.sections.map((x) => <section key={x.title}><h4>{x.title}</h4><ul>{x.lines.map((l, i) => {
      const at = l.indexOf(': ');
      return at > 0 && at < 50 ? <li key={i}><b>{l.slice(0, at)}:</b> <span className={l.slice(at + 2) === UNKNOWN ? 'unknown' : ''}>{l.slice(at + 2)}</span></li> : <li key={i} className={l === UNKNOWN ? 'unknown' : ''}>{l}</li>;
    })}</ul></section>)}
  </article>;
}
