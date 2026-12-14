import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@/lib/analysis/rules';
import { buildInsights, factsFor, periodIn, spanOf, type Chat, type Input, type Msg } from '@/lib/insights';

const now = Date.parse('2026-12-14T20:00:00Z'); // Lunes, 3 p. m. en Colombia.
const at = (min: number) => now - min * 60_000;
const msg = (chat: string, min: number, out: boolean, extra: Partial<Msg> = {}): Msg => ({ chat, line: 'L1', t: at(min), out, auto: false, source: 'phone', type: 'chat', ack: out ? 2 : null, by: null, answered: false, ...extra });
const chat = (id: string, extra: Partial<Chat> = {}): Chat => ({ id, name: `Cliente ${id}`, line: 'L1', assigned: null, stage: 'En conversación', waiting: false, since: null, lastOut: true, lastT: at(10), firstT: at(300), interest: '', cold: false, ...extra });
const input = (x: Partial<Input>): Input => ({ now, period: 'hoy', config: DEFAULT_CONFIG, messages: [], chats: [], lines: [{ id: 'L1', name: 'Ana', advisor: 'ana', status: 'online', sendEnabled: true }], people: [{ id: 'ana', name: 'Ana' }, { id: 'beto', name: 'Beto' }], tasks: [], drafts: [], stages: [], partial: false, ...x });

describe('análisis del administrador', () => {
  it('separa a quien espera respuesta de quien nos dejó en visto', () => {
    const r = buildInsights(input({
      chats: [chat('a', { waiting: true, since: at(40), lastOut: false }), chat('b'), chat('c'), chat('d', { stage: 'Venta cerrada' })],
      messages: [msg('a', 40, false), msg('b', 30, true, { ack: 3 }), msg('c', 20, true, { ack: 2 }), msg('d', 5, true, { ack: 3 })],
    }));
    expect(r.live).toMatchObject({ waiting: 1, overdue: 1, longest: 40, onRead: 1, unseen: 1 });
    expect(r.waitingList[0]).toMatchObject({ id: 'a', advisor: 'Ana', minutes: 40 }); expect(r.onReadList.map((c) => c.id)).toEqual(['b']);
  });
  it('mide mensajes por minuto, respuesta y a quién pertenece cada mensaje', () => {
    const r = buildInsights(input({
      chats: [chat('a')],
      messages: [msg('a', 60.5, false), msg('a', 50, true), msg('a', 50, true), msg('a', 48, true, { by: 'beto' }), msg('a', 47, true, { source: 'ai_auto_sent' }), msg('a', 46, true, { auto: true }), msg('a', 45, true, { ack: -1 })],
    }));
    const [ana, beto] = r.advisors;
    expect(ana).toMatchObject({ name: 'Ana', sent: 2, lastHour: 2, best: 2, activeMinutes: 1, pace: 2, chats: 1, replies: 1, late: 0, response: 630 });
    expect(beto).toMatchObject({ name: 'Beto', sent: 1 }); expect(r.respi.sent).toBe(1); expect(r.totals).toMatchObject({ received: 1, sent: 3 }); expect(r.live.sentLastHour).toBe(3);
  });
  it('compara hoy con ayer a la misma hora', () => {
    const s = spanOf('hoy', now); expect(new Date(s.start).toISOString()).toBe('2026-12-14T05:00:00.000Z'); expect(s.end - s.before.end).toBe(86_400_000);
    expect(buildInsights(input({ chats: [chat('a')], messages: [msg('a', 1440 + 30, true), msg('a', 1440 - 30, true)] })).previous.sent).toBe(1);
  });
  it('a la IA no le llega el nombre del cliente', () => {
    const r = buildInsights(input({ chats: [chat('a', { name: 'Camilo Pérez', waiting: true, since: at(40) })], messages: [msg('a', 40, false)] }));
    const { facts, clients } = factsFor(r); expect(facts).not.toContain('Camilo'); expect(facts).toContain('[C1] 40 min'); expect(clients[0]!.name).toBe('Camilo Pérez');
  });
  it('entiende el periodo de la pregunta', () => {
    expect(periodIn('¿Cómo fue ayer?', 'mes')).toBe('ayer'); expect(periodIn('informe de la semana', 'hoy')).toBe('semana'); expect(periodIn('¿cuántos en visto en este momento?', 'mes')).toBe('hoy'); expect(periodIn('¿cómo trabajan?', 'mes')).toBe('mes');
  });
});
