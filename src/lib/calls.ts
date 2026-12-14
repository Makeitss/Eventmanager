// Llamadas: qué se registra, cómo se nombra y cómo se suma. Sin acceso a datos.
import { z } from 'zod';
import { MISSED_CALL } from './analysis/rules';

export const OUTCOMES = { answered: 'Contestó', unanswered: 'No contestó', busy: 'Ocupado' } as const;
export type Outcome = keyof typeof OUTCOMES;
const id = z.string().uuid();
export const callInput = z.object({
  /** Lo crea el navegador: si se envía dos veces, se guarda una sola llamada. */
  id, conversationId: id,
  /** Completa una llamada que ya llegó por WhatsApp, en vez de crear otra. */
  messageId: id.nullable(),
  direction: z.enum(['out', 'in']),
  outcome: z.enum(Object.keys(OUTCOMES) as [Outcome, ...Outcome[]]),
  startedAt: z.string().datetime({ offset: true }),
  seconds: z.number().int().min(0).max(6 * 3600, 'La duración máxima es de 6 horas'),
  notes: z.string().trim().max(1000),
});
export type CallInput = z.infer<typeof callInput>;

export interface CallInfo { outcome: string; seconds: number | null; video: boolean; notes: string }
export function callInfo(extra: unknown, duration: number | null): CallInfo {
  const e = (extra && typeof extra === 'object' && !Array.isArray(extra) ? extra : {}) as Record<string, unknown>;
  return { outcome: typeof e['outcome'] === 'string' ? e['outcome'] : '', seconds: typeof e['duration'] === 'number' ? e['duration'] : duration, video: e['video'] === true, notes: typeof e['notes'] === 'string' ? e['notes'] : '' };
}
export const isMissed = (c: Pick<CallInfo, 'outcome'>) => MISSED_CALL.some((w) => c.outcome.toLowerCase().includes(w));
const isAnswered = (c: Pick<CallInfo, 'outcome'>) => c.outcome === 'answered' || c.outcome === 'accepted';
/** «ended»: WhatsApp avisó que terminó, pero no dice si alguien contestó en el celular. */
export function outcomeLabel(c: Pick<CallInfo, 'outcome'>, out: boolean) {
  if (isAnswered(c)) return 'Contestada';
  if (c.outcome === 'busy') return 'Ocupado';
  if (c.outcome === 'rejected') return 'Rechazada';
  if (isMissed(c)) return out ? 'No contestó' : 'Perdida';
  return 'Sin confirmar';
}
export const callTime = (seconds: number) => (seconds < 60 ? `${Math.round(seconds)} s` : `${Math.floor(seconds / 60)} min${Math.round(seconds % 60) ? ` ${Math.round(seconds % 60)} s` : ''}`);
export const describeCall = (c: CallInfo, out: boolean) => `${c.video ? '📹 Videollamada' : '📞 Llamada'} ${out ? 'al cliente' : 'del cliente'} · ${outcomeLabel(c, out)}${c.seconds ? ` · ${callTime(c.seconds)}` : ''}${c.notes ? `\n${c.notes}` : ''}`;

export interface CallRow extends CallInfo { id: string; chatId: string; lineId: string; t: string; out: boolean }
export interface CallTotals { total: number; out: number; in: number; answered: number; missedIn: number; unansweredOut: number; seconds: number; average: number | null; rate: number | null }
const totals = (calls: CallRow[]): CallTotals => {
  const out = calls.filter((c) => c.out); const answered = calls.filter(isAnswered); const timed = answered.filter((c) => c.seconds);
  const seconds = timed.reduce((n, c) => n + c.seconds!, 0);
  // El porcentaje solo cuenta las llamadas de las que se sabe el resultado.
  const known = out.filter((c) => isAnswered(c) || isMissed(c));
  return { total: calls.length, out: out.length, in: calls.length - out.length, answered: answered.length, missedIn: calls.filter((c) => !c.out && isMissed(c)).length, unansweredOut: out.filter(isMissed).length, seconds, average: timed.length ? seconds / timed.length : null, rate: known.length ? known.filter(isAnswered).length / known.length : null };
};
export interface CallReport { total: CallTotals; lines: Record<string, CallTotals>; outByHour: number[]; answeredByHour: number[]; best: number | null }
export function callReport(calls: CallRow[], lineIds: string[]): CallReport {
  const outByHour = Array<number>(24).fill(0); const answeredByHour = Array<number>(24).fill(0);
  for (const c of calls) if (c.out) { const h = new Date(Date.parse(c.t) - 5 * 3_600_000).getUTCHours(); outByHour[h]!++; if (isAnswered(c)) answeredByHour[h]!++; }
  // Con menos de 5 llamadas en una hora, el porcentaje no dice nada.
  const best = outByHour.reduce<number | null>((b, n, h) => (n >= 5 && answeredByHour[h]! > 0 && (b === null || answeredByHour[h]! / n > answeredByHour[b]! / outByHour[b]!) ? h : b), null);
  return { total: totals(calls), lines: Object.fromEntries(lineIds.map((l) => [l, totals(calls.filter((c) => c.lineId === l))])), outByHour, answeredByHour, best };
}
