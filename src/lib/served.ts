// Quién atendió a cada cliente: sale de quién respondió de verdad, no de a quién se asignó. Sin acceso a datos.
import { attends, type Msg } from './analysis/rules';

/** `by`: id de la persona, «linea» (respondió desde el celular de la línea) o «respi» (lo envió la IA sola). */
export interface Served { by: string; n: number; last: string }
type Row = Msg & { source?: string | null; sender_user_id?: string | null };
const author = (m: Row) => {
  if (m.source === 'ai_auto_sent') return 'respi';
  const by = m.extra && typeof m.extra === 'object' ? (m.extra as Record<string, unknown>)['by'] : null;
  return m.sender_user_id ?? (typeof by === 'string' ? by : 'linea');
};
/** Llamar después de analyze(), que marca los mensajes automáticos. */
export function servedBy(rows: Row[]): Served[] {
  const found = new Map<string, { n: number; t: number }>();
  for (const m of rows) {
    if (m.auto || !attends(m) || m.type === 'revoked' || m.type === 'ciphertext') continue;
    const by = author(m); const old = found.get(by);
    found.set(by, { n: (old?.n ?? 0) + 1, t: Math.max(old?.t ?? 0, m.t) });
  }
  return [...found].map(([by, x]) => ({ by, n: x.n, last: new Date(x.t * 1000).toISOString() }));
}
/** null: el chat se analizó antes de que existiera este dato. */
export function readServed(metrics: unknown): Served[] | null {
  const list = metrics && typeof metrics === 'object' ? (metrics as Record<string, unknown>)['served'] : null;
  if (!Array.isArray(list)) return null;
  return list.filter((s): s is Served => !!s && typeof s === 'object' && typeof s.by === 'string' && typeof s.n === 'number' && typeof s.last === 'string');
}

export interface Attended { name: string; n: number | null; last: string | null }
/** Junta los chats de un cliente. Si una persona respondió desde el CRM y desde el celular de su línea, cuenta una vez. */
export function attendedBy(chats: { lineId: string; lastT: string | null; served: Served[] | null }[], lineName: (id: string) => string, personName: (id: string) => string): Attended[] {
  const found = new Map<string, Attended>();
  const add = (name: string, n: number | null, last: string | null) => {
    const old = found.get(name);
    found.set(name, old ? { name, n: old.n === null && n === null ? null : (old.n ?? 0) + (n ?? 0), last: [old.last, last].filter(Boolean).sort().at(-1) ?? null } : { name, n, last });
  };
  for (const c of chats) {
    if (!c.served) { const name = lineName(c.lineId); if (name) add(name, null, c.lastT); continue; }
    for (const s of c.served) add(s.by === 'respi' ? 'Respi' : s.by === 'linea' ? lineName(c.lineId) || 'Línea' : personName(s.by), s.n, s.last);
  }
  return [...found.values()].sort((a, b) => (b.last ?? '').localeCompare(a.last ?? ''));
}
