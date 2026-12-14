// Cálculo del Dashboard. Sin acceso a datos: recibe filas y devuelve totales.
export interface ReportChat {
  lineId: string; stage: string; topic: string | null; firstT: string | null; unread: number; waiting: boolean; cold: boolean; wholesale: boolean;
  metrics: Record<string, number | null>;
}
export interface ReportMessage { chatId: string; lineId: string; t: string; fromMe: boolean; human: boolean }
export interface LineTotals {
  chats: number; fresh: number; waiting: number; unread: number; cold: number; wholesale: number; firstResponse: number | null; response: number | null;
  breaches: number; missedCalls: number; calls: number; received: number; sent: number;
}
export interface Report {
  total: LineTotals; lines: Record<string, LineTotals>;
  freshByHour: number[]; answeredByHour: number[];
  stages: [string, number][]; topics: [string, number][];
}

const hourOf = (iso: string) => new Date(Date.parse(iso) - 5 * 3_600_000).getUTCHours(); // Colombia: siempre UTC-5.
/** Promedio con peso: pares de [valor, peso]. */
const average = (pairs: [number, number][]) => {
  const weight = pairs.reduce((s, [, w]) => s + w, 0);
  return weight ? pairs.reduce((s, [v, w]) => s + v * w, 0) / weight : null;
};
function count(values: (string | null)[]) {
  const found = new Map<string, number>();
  for (const v of values) if (v) found.set(v, (found.get(v) ?? 0) + 1);
  return [...found].sort((a, b) => b[1] - a[1]);
}

function totals(chats: ReportChat[], messages: ReportMessage[], isFresh: (c: ReportChat) => boolean): LineTotals {
  const sum = (key: string) => chats.reduce((s, c) => s + (c.metrics[key] ?? 0), 0);
  const values = (key: string, weight?: string) => chats.flatMap((c): [number, number][] => {
    const value = c.metrics[key];
    return value == null ? [] : [[value, weight ? c.metrics[weight] || 1 : 1]];
  });
  return {
    chats: chats.length, fresh: chats.filter(isFresh).length, waiting: chats.filter((c) => c.waiting).length, unread: chats.filter((c) => c.unread > 0).length,
    cold: chats.filter((c) => c.cold).length, wholesale: chats.filter((c) => c.wholesale).length,
    firstResponse: average(values('first_response_sec')), response: average(values('avg_response_sec', 'n_responses')),
    breaches: sum('sla_breaches'), missedCalls: sum('n_calls_missed_in'), calls: sum('n_calls'),
    received: messages.filter((m) => !m.fromMe).length, sent: messages.filter((m) => m.fromMe).length,
  };
}

/** `chats`: los que tuvieron movimiento en el periodo. `messages`: solo los del periodo. */
export function buildReport(chats: ReportChat[], messages: ReportMessage[], lineIds: string[], start: string, end: string): Report {
  const from = Date.parse(start); const to = Date.parse(end);
  const isFresh = (c: ReportChat) => !!c.firstT && Date.parse(c.firstT) >= from && Date.parse(c.firstT) < to;
  const freshByHour = Array<number>(24).fill(0); const answeredByHour = Array<number>(24).fill(0);
  for (const c of chats) if (isFresh(c)) freshByHour[hourOf(c.firstT!)]!++;
  // Un chat cuenta una vez por hora de cada día, aunque la persona haya escrito varios mensajes.
  const seen = new Set<string>();
  for (const m of messages) {
    const key = `${m.chatId}|${Math.floor(Date.parse(m.t) / 3_600_000)}`;
    if (!m.human || seen.has(key)) continue;
    seen.add(key); answeredByHour[hourOf(m.t)]!++;
  }
  return {
    total: totals(chats, messages, isFresh),
    lines: Object.fromEntries(lineIds.map((id) => [id, totals(chats.filter((c) => c.lineId === id), messages.filter((m) => m.lineId === id), isFresh)])),
    freshByHour, answeredByHour, stages: count(chats.map((c) => c.stage)), topics: count(chats.map((c) => c.topic)).slice(0, 10),
  };
}
