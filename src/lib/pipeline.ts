// Cuentas del Pipeline. Sin acceso a datos.
/** Qué tan probable es cerrar desde cada etapa. Es un punto de partida: se ajusta cuando haya ventas reales. */
export const CHANCE: Record<string, number> = { 'Solo mensaje automatizado': 0.05, 'En conversación': 0.2, Cotizado: 0.4, 'Pasado a gerente': 0.5, 'En financiación': 0.65, 'Visita agendada': 0.75, 'Sin respuesta': 0.1 };
export const WON = 'Venta cerrada';
export const LOST = 'Perdido';
export const isOpen = (stage: string) => stage !== WON && stage !== LOST;
/** Días sin cambiar de etapa para considerar detenida una venta abierta. */
export const STUCK_DAYS = 3;

export interface Deal { stage: string; prices: number[]; waiting: boolean; since: string | null; dueAt: string | null }
const value = (d: Deal) => d.prices[0] ?? 0;
const sum = (deals: Deal[], of: (d: Deal) => number) => deals.reduce((n, d) => n + of(d), 0);
export function pipelineSummary(deals: Deal[]) {
  const open = deals.filter((d) => isOpen(d.stage)); const won = deals.filter((d) => d.stage === WON); const lost = deals.filter((d) => d.stage === LOST);
  return {
    open: open.length, openValue: sum(open, value), forecast: Math.round(sum(open, (d) => value(d) * (CHANCE[d.stage] ?? 0))),
    won: won.length, wonValue: sum(won, value), lost: lost.length, rate: won.length + lost.length ? won.length / (won.length + lost.length) : null,
  };
}
export const daysIn = (since: string | null, now = Date.now()) => (since ? Math.max(0, Math.floor((now - Date.parse(since)) / 86_400_000)) : null);
/** Por qué una venta abierta necesita que alguien la mire, o null. */
export function attention(d: Deal, now = Date.now()): string | null {
  if (!isOpen(d.stage)) return null;
  if (d.waiting) return 'Espera respuesta';
  if (d.dueAt && Date.parse(d.dueAt) <= now) return 'Seguimiento vencido';
  if (!d.dueAt && (daysIn(d.since, now) ?? 0) >= STUCK_DAYS) return 'Detenida y sin seguimiento';
  return null;
}
