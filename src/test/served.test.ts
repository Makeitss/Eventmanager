import { describe, expect, it } from 'vitest';
import { attendedBy, readServed, servedBy } from '@/lib/served';

const line = (id: string) => ({ l1: 'Daniel', l2: 'Liliana' })[id] ?? '';
const person = (id: string) => ({ p1: 'Daniel', p2: 'Ana' })[id] ?? 'Otra persona';

describe('quién atendió a un cliente', () => {
  it('cuenta a quien respondió, no los saludos automáticos ni los intentos de llamada', () => {
    const base = { type: 'chat', body: 'Hola' };
    const r = servedBy([
      { ...base, t: 10, from_me: false },
      { ...base, t: 20, from_me: true, auto: true },
      { ...base, t: 30, from_me: true, source: 'crm_manual', sender_user_id: 'p1' },
      { ...base, t: 40, from_me: true, source: 'wa_realtime' },
      { ...base, t: 50, from_me: true, source: 'ai_auto_sent' },
      { t: 60, from_me: true, type: 'call_log', body: null, extra: { outcome: 'unanswered' }, sender_user_id: 'p2' },
      { t: 70, from_me: false, type: 'call_log', body: null, extra: { outcome: 'answered', by: 'p2' } as never },
    ]);
    expect(r.map((s) => [s.by, s.n])).toEqual([['p1', 1], ['linea', 1], ['respi', 1], ['p2', 1]]);
  });
  it('junta a la misma persona y pone primero a la más reciente', () => {
    const served = [{ by: 'p1', n: 2, last: '2026-12-10T00:00:00Z' }, { by: 'linea', n: 3, last: '2026-12-12T00:00:00Z' }, { by: 'respi', n: 1, last: '2026-12-13T00:00:00Z' }];
    expect(attendedBy([{ lineId: 'l1', lastT: null, served }], line, person)).toEqual([{ name: 'Respi', n: 1, last: '2026-12-13T00:00:00Z' }, { name: 'Daniel', n: 5, last: '2026-12-12T00:00:00Z' }]);
  });
  it('un chat antiguo muestra su línea y uno sin respuestas no inventa a nadie', () => {
    expect(readServed({ n_in: 3 })).toBeNull();
    expect(attendedBy([{ lineId: 'l2', lastT: '2026-12-01T00:00:00Z', served: null }], line, person)).toEqual([{ name: 'Liliana', n: null, last: '2026-12-01T00:00:00Z' }]);
    expect(attendedBy([{ lineId: 'l1', lastT: null, served: readServed({ served: [] }) }], line, person)).toEqual([]);
  });
});
