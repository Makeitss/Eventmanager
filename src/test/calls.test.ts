import { describe, expect, it } from 'vitest';
import { analyze, type Msg } from '@/lib/analysis/rules';
import { callInput, callReport, describeCall, outcomeLabel, type CallRow } from '@/lib/calls';
import { attention, pipelineSummary, type Deal } from '@/lib/pipeline';

const at = Math.floor(Date.parse('2026-12-14T15:00:00Z') / 1000); // Lunes, 10 a. m. en Colombia.
const msg = (n: number, from_me: boolean, body: string): Msg => ({ t: at + n, from_me, type: 'chat', body });
const call = (n: number, from_me: boolean, outcome: string): Msg => ({ t: at + n, from_me, type: 'call_log', body: null, extra: { outcome, duration: outcome === 'answered' ? 60 : 0 } });
const waiting = (...m: Msg[]) => analyze(m, {}, {}, at + 3600).waiting;

describe('llamadas en el análisis del chat', () => {
  const ask = msg(0, false, 'Hola, ¿tienen el iPhone 16?');
  it('llamar sin que contesten no cuenta como respuesta', () => {
    expect(waiting(ask, call(60, true, 'unanswered'))).toBe(true);
    expect(waiting(ask, call(60, true, 'busy'))).toBe(true);
    expect(waiting(ask, call(60, true, 'answered'))).toBe(false);
  });
  it('una llamada del cliente que se contestó lo deja atendido; una perdida no', () => {
    expect(waiting(ask, call(60, false, 'answered'))).toBe(false);
    expect(waiting(ask, call(60, false, 'missed'))).toBe(true);
    expect(waiting(ask, call(60, false, 'ended'))).toBe(true);
    expect(waiting(ask, call(60, false, 'answered'), msg(120, false, '¿Y en negro lo tienen?'))).toBe(true);
  });
});

const row = (p: Partial<CallRow>): CallRow => ({ id: 'a', chatId: 'c', lineId: 'l', t: '2026-12-14T15:00:00Z', out: true, outcome: 'answered', seconds: 60, video: false, notes: '', ...p });
describe('análisis de llamadas', () => {
  it('suma sin contar como no contestada la que no se sabe cómo terminó', () => {
    const r = callReport([row({}), row({ outcome: 'unanswered', seconds: 0 }), row({ outcome: 'ended', seconds: null }), row({ out: false, outcome: 'missed', seconds: null })], ['l', 'otra']);
    expect(r.total).toMatchObject({ total: 4, out: 3, in: 1, answered: 1, missedIn: 1, unansweredOut: 1, seconds: 60, average: 60, rate: 0.5 });
    expect(r.lines['otra']).toMatchObject({ total: 0, rate: null, average: null });
    expect(r.best).toBeNull();
  });
  it('la mejor hora es la de Colombia y pide al menos 5 llamadas', () => {
    expect(callReport(Array.from({ length: 5 }, () => row({})), ['l']).best).toBe(10);
  });
  it('nombra cada resultado', () => {
    expect(outcomeLabel({ outcome: 'missed' }, false)).toBe('Perdida');
    expect(outcomeLabel({ outcome: 'ended' }, false)).toBe('Sin confirmar');
    expect(describeCall(row({ seconds: 90 }), true)).toBe('📞 Llamada al cliente · Contestada · 1 min 30 s');
  });
  it('rechaza duraciones imposibles', () => {
    const id = '00000000-0000-4000-8000-000000000001'; const ok = { id, conversationId: id, messageId: null, direction: 'out', outcome: 'answered', startedAt: '2026-12-14T15:00:00Z', seconds: 60, notes: '' };
    expect(callInput.safeParse(ok).success).toBe(true);
    expect(callInput.safeParse({ ...ok, seconds: -1 }).success).toBe(false);
    expect(callInput.safeParse({ ...ok, seconds: 99_999 }).success).toBe(false);
  });
});

describe('pipeline', () => {
  const now = Date.parse('2026-12-14T15:00:00Z'); const deal = (p: Partial<Deal>): Deal => ({ stage: 'Cotizado', prices: [1_000_000], waiting: false, since: '2026-12-14T10:00:00Z', dueAt: null, ...p });
  it('el pronóstico solo usa ventas abiertas', () => {
    expect(pipelineSummary([deal({}), deal({ stage: 'Venta cerrada' }), deal({ stage: 'Perdido' })])).toMatchObject({ open: 1, openValue: 1_000_000, forecast: 400_000, won: 1, wonValue: 1_000_000, lost: 1, rate: 0.5 });
    expect(pipelineSummary([]).rate).toBeNull();
  });
  it('señala lo que necesita atención', () => {
    expect(attention(deal({}), now)).toBeNull();
    expect(attention(deal({ waiting: true }), now)).toBe('Espera respuesta');
    expect(attention(deal({ dueAt: '2026-12-13T10:00:00Z' }), now)).toBe('Seguimiento vencido');
    expect(attention(deal({ since: '2026-12-01T10:00:00Z' }), now)).toBe('Detenida y sin seguimiento');
    expect(attention(deal({ since: '2026-12-01T10:00:00Z', dueAt: '2026-12-20T10:00:00Z' }), now)).toBeNull();
    expect(attention(deal({ stage: 'Perdido', waiting: true }), now)).toBeNull();
  });
});
