import { describe, expect, it } from 'vitest';
import { ALONE_DEFAULT, aloneInput, HUMAN_ASK, PAYMENT } from '@/lib/ai';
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
  it('reconoce preguntas de pago', () => {
    for (const s of ['¿Cómo te pago?', 'reciben nequi?', 'se puede a cuotas', 'tienen crédito?', 'me lo puedes separar', 'pago contra entrega?']) expect(PAYMENT.test(s), s).toBe(true);
    for (const s of ['Qué colores tiene?', 'Tienen el Samsung A55?', 'cuánto vale']) expect(PAYMENT.test(s), s).toBe(false);
  });
});

describe('qué chats atiende Respi sola', async () => {
  const { isAlone } = await import('@/lib/ai-autopilot.server');
  const respi = 'r', daniel = 'd', owner = 'o';
  const solo = { ...ALONE_DEFAULT, enabled: true, advisorId: respi, handoffTo: daniel };
  const ctx = (respiLine: boolean, lineAdvisor: string | null = owner) => ({ line: { id: 'l', org_id: 'x' }, lineAdvisor, respiLine, auto: false, solo });
  it('en una línea donde Respi es miembro, los chats que quedaron del dueño son de Respi', () => {
    expect(isAlone(ctx(true), owner)).toBe(true);
    expect(isAlone(ctx(true), null)).toBe(true);
    expect(isAlone(ctx(true), respi)).toBe(true);
  });
  it('si se le pasó a Daniel u otra persona, vuelve a ser copiloto', () => {
    expect(isAlone(ctx(true), daniel)).toBe(false);
    expect(isAlone(ctx(true), 'otra')).toBe(false);
  });
  it('en otras líneas solo atiende lo asignado a Respi', () => {
    expect(isAlone(ctx(false), owner)).toBe(false);
    expect(isAlone(ctx(false), respi)).toBe(true);
    expect(isAlone({ ...ctx(true), solo: null }, owner)).toBe(false);
  });
});
