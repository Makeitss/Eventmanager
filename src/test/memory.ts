// Base simulada para las pruebas. No es una prueba: la importan las que necesitan leer y escribir filas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
const pathOf = (r: Row, k: string) => k.split('->>').reduce<unknown>((v, x) => (v as Row | null)?.[x] ?? null, r);
/** Una condición de `or`: «hidden_at.lt.9000», «metrics->>rules.is.null». Lo que no conoce no filtra. */
function either(r: Row, c: string): boolean {
  const m = /^(.+?)\.(not\.)?(is|eq|neq|lt|gte|in)\.(.*)$/.exec(c); if (!m) return true;
  const v = pathOf(r, m[1]!), x = m[4]!.replace(/^"|"$/g, '');
  const ok = m[3] === 'is' ? v === null : m[3] === 'eq' ? String(v) === x : m[3] === 'neq' ? v !== null && String(v) !== x : m[3] === 'lt' ? v !== null && String(v) < x : m[3] === 'gte' ? v !== null && String(v) >= x : x.slice(1, -1).split(',').includes(String(v));
  return m[2] ? !ok : ok;
}
/** Base mínima en memoria: filtra, ordena, inserta y actualiza como el cliente real. */
export function memory(tables: Record<string, Row[]>) {
  let n = 0;
  const from = (name: string) => {
    const rows = (tables[name] ??= []); const tests: ((r: Row) => boolean)[] = []; let gone = false, change: Row | null = null, added: Row[] | null = null, sort: [string, boolean] | null = null, top = Infinity;
    const run = () => {
      if (added) { rows.push(...added); return added; }
      let hit = rows.filter((r) => tests.every((t) => t(r)));
      if (gone) for (const r of hit) rows.splice(rows.indexOf(r), 1);
      if (change) for (const r of hit) Object.assign(r, change);
      if (sort) { const [k, up] = sort; hit = [...hit].sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (up ? 1 : -1)); }
      return hit.slice(0, top);
    };
    const q: Row = {
      select: () => q, eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q), neq: (k: string, v: unknown) => (tests.push((r) => r[k] !== v), q), is: (k: string, v: unknown) => (tests.push((r) => (r[k] ?? null) === v), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q), lt: (k: string, v: string) => (tests.push((r) => r[k] < v), q), lte: (k: string, v: string) => (tests.push((r) => r[k] <= v), q), gte: (k: string, v: string) => (tests.push((r) => r[k] >= v), q),
      like: (k: string, v: string) => (tests.push((r) => String(r[k]).startsWith(v.replace('%', ''))), q), contains: (k: string, v: Row) => (tests.push((r) => Object.entries(v).every(([a, b]) => r[k]?.[a] === b)), q), or: (list: string) => (tests.push((r) => list.split(/,(?![^(]*\))/).some((c) => either(r, c))), q), not: (k: string, op: string, v: unknown) => (op === 'is' && tests.push((r) => (r[k] ?? null) !== v), q),
      order: (k: string, o?: { ascending?: boolean }) => (sort ??= [k, o?.ascending !== false], q), limit: (x: number) => (top = x, q), range: () => q,
      update: (v: Row) => (change = v, q), insert: (v: Row | Row[]) => (added = (Array.isArray(v) ? v : [v]).map((x) => ({ id: `${name}-${++n}`, created_at: new Date().toISOString(), ...(name === 'ai_drafts' ? { status: 'pending' } : name === 'tasks' ? { done: false } : {}), ...x })), q), upsert: (v: Row | Row[]) => q['insert'](v), delete: () => (gone = true, q),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }), single: async () => ({ data: run()[0] ?? null, error: null }), then: (ok: (x: object) => void) => ok({ data: run(), error: null }),
    };
    return q;
  };
  return { from } as never;
}
