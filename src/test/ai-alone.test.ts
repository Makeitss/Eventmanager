import { describe, expect, it } from 'vitest';
import { ALONE_DEFAULT, aloneInput, COMPLAINT, DISCOUNT, HUMAN_ASK, PAY_NOW } from '@/lib/ai';
import { sendTime } from '@/lib/ai-alone.server';

describe('Respi atiende sola', () => {
  it('responde entre la demora mínima y la máxima, contando el pulso de 15 s', () => {
    const at = 1_000_000;
    expect(sendTime(ALONE_DEFAULT, at, at, () => 0)).toBe(at + 30_000);
    expect(sendTime(ALONE_DEFAULT, at, at, () => 0.999999)).toBeLessThanOrEqual(at + 75_000);
    // Si redactar tardó más que la demora, sale enseguida.
    expect(sendTime(ALONE_DEFAULT, at, at + 200_000, () => 0.5)).toBe(at + 200_000);
  });
  it('pide las dos personas para encenderse', () => {
    expect(aloneInput.safeParse({ ...ALONE_DEFAULT, enabled: true }).success).toBe(false);
    const a = '11111111-1111-4111-8111-111111111111'; const b = '22222222-2222-4222-8222-222222222222';
    expect(aloneInput.safeParse({ ...ALONE_DEFAULT, enabled: true, advisorId: a, handoffTo: a }).success).toBe(false);
    expect(aloneInput.safeParse({ ...ALONE_DEFAULT, enabled: true, advisorId: a, handoffTo: b }).success).toBe(true);
    expect(aloneInput.safeParse({ ...ALONE_DEFAULT, minSeconds: 90, maxSeconds: 30 }).success).toBe(false);
  });
  it('reconoce cuando piden una persona o preguntan si es un bot', () => {
    for (const s of ['¿eres un bot?', 'Quiero hablar con una persona', 'esto es una respuesta automática?', 'me atiende alguien?', 'eres real?']) expect(HUMAN_ASK.test(s), s).toBe(true);
    for (const s of ['Tienen el iPhone 15?', 'Busco un celular para fotos', 'cuánto vale el robot aspiradora', 'tienen inteligencia artificial en ese celular?']) expect(HUMAN_ASK.test(s), s).toBe(false);
  });
  it('pasa el chat por pago solo cuando el cliente va a pagar, no cuando pregunta qué medios reciben', () => {
    for (const s of ['¿Cómo te pago?', 'pásame la cuenta', 'ya te transferí', 'te envío el comprobante', 'se puede a cuotas', 'tienen crédito?', 'me lo puedes separar', 'a qué cuenta consigno']) expect(PAY_NOW.test(s), s).toBe(true);
    for (const s of ['Qué métodos de pago reciben?', 'reciben tarjeta de crédito?', 'reciben nequi?', 'Qué colores tiene?', 'cuánto vale', 'tiene garantía?']) expect(PAY_NOW.test(s), s).toBe(false);
  });
  it('reclamos y rebajas sí pasan; preguntar por la garantía o decir que está caro no', () => {
    for (const s of ['el celular no prende', 'quiero la devolución', 'me llegó dañado']) expect(COMPLAINT.test(s), s).toBe(true);
    for (const s of ['tiene garantía?', 'cuánto dura la garantía', 'está muy caro']) expect(COMPLAINT.test(s), s).toBe(false);
    for (const s of ['me haces un descuento?', 'me lo dejas en menos?', 'cuál es el último precio']) expect(DISCOUNT.test(s), s).toBe(true);
    for (const s of ['está muy caro', 'tienen algo más barato?', 'cuánto vale']) expect(DISCOUNT.test(s), s).toBe(false);
  });
});

describe('cuándo Respi sola pasa el chat sin preguntarle a la IA', async () => {
  const { mustHandOff } = await import('@/lib/ai-writer.server');
  const p = (available: boolean | null) => ({ name: 'iPhone', available }) as never;
  it('no pasa el chat por preguntas normales de venta', () => {
    for (const s of ['Hola', 'busco un celular bueno para fotos', 'cuánto vale el iPhone 15', 'tiene garantía?', 'qué métodos de pago reciben', 'está muy caro', 'sí, lo quiero', 'mañana paso a la tienda']) expect(mustHandOff(s, [p(true)]), s).toBe(null);
  });
  it('pasa el chat por pago, persona, reclamo, rebaja o un producto que no hay', () => {
    expect(mustHandOff('cómo te pago', [])).toBe('pago');
    expect(mustHandOff('eres un bot?', [])).toBe('persona');
    expect(mustHandOff('no me prende', [])).toBe('reclamo');
    expect(mustHandOff('me haces descuento', [])).toBe('negociacion');
    expect(mustHandOff('tienen el S24?', [p(false)])).toBe('sin_inventario');
    expect(mustHandOff('tienen el iPhone?', [p(false), p(true)])).toBe(null);
  });
});

describe('qué chats atiende Respi sola', async () => {
  const { isAlone } = await import('@/lib/ai-autopilot.server');
  const { handoffFor } = await import('@/lib/ai-alone.server');
  const respi = 'r', daniel = 'd', owner = 'o';
  const solo = { ...ALONE_DEFAULT, enabled: true, advisorId: respi, handoffTo: daniel };
  const ctx = (handoffTo: string | null, lineAdvisor: string | null = owner) => ({ line: { id: 'l', org_id: 'x' }, lineAdvisor, respiLine: !!handoffTo, handoffTo, auto: false, solo });
  it('en una línea de Respi, los chats a su nombre, sin asignar o que quedaron del dueño son suyos', () => {
    expect(isAlone(ctx(daniel), respi)).toBe(true);
    expect(isAlone(ctx(daniel), null)).toBe(true);
    expect(isAlone(ctx(daniel), owner)).toBe(true);
  });
  it('si se le pasó al asesor de la línea u otra persona lo tomó, vuelve a ser copiloto', () => {
    expect(isAlone(ctx(daniel), daniel)).toBe(false);
    expect(isAlone(ctx(daniel), 'otra')).toBe(false);
    // El dueño de la línea es quien recibe los chats: lo que está a su nombre es suyo, no de Respi.
    expect(isAlone(ctx(daniel, daniel), daniel)).toBe(false);
  });
  it('fuera de sus líneas no atiende nada', () => {
    expect(isAlone(ctx(null), respi)).toBe(false);
    expect(isAlone({ ...ctx(daniel), solo: null }, null)).toBe(false);
  });
  it('cada línea pasa sus chats a su propio asesor', () => {
    const a = { ...solo, handoffTo: null, lines: [{ lineId: 'l1', handoffTo: daniel }, { lineId: 'l2', handoffTo: 'liliana' }] };
    expect(handoffFor(a, { id: 'l1', advisor_id: respi, members: [] })).toBe(daniel);
    expect(handoffFor(a, { id: 'l2', advisor_id: daniel, members: [respi] })).toBe('liliana');
    expect(handoffFor(a, { id: 'l3', advisor_id: respi, members: [] })).toBe(null);
  });
  it('la forma anterior sigue igual: una persona para todas las líneas donde está Respi', () => {
    expect(handoffFor(solo, { id: 'l1', advisor_id: owner, members: [respi] })).toBe(daniel);
    expect(handoffFor(solo, { id: 'l2', advisor_id: owner, members: [] })).toBe(null);
  });
  it('pide al menos una línea con su asesor, distinto de Respi', () => {
    const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222', l = '33333333-3333-4333-8333-333333333333';
    expect(aloneInput.safeParse({ ...ALONE_DEFAULT, enabled: true, advisorId: a, lines: [{ lineId: l, handoffTo: b }] }).success).toBe(true);
    expect(aloneInput.safeParse({ ...ALONE_DEFAULT, enabled: true, advisorId: a, lines: [{ lineId: l, handoffTo: a }] }).success).toBe(false);
    expect(aloneInput.safeParse({ ...ALONE_DEFAULT, enabled: true, advisorId: a, lines: [{ lineId: l, handoffTo: b }, { lineId: l, handoffTo: b }] }).success).toBe(false);
    expect(aloneInput.safeParse({ ...ALONE_DEFAULT, enabled: true, advisorId: a, lines: [] }).success).toBe(false);
  });
});
