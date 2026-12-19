import { describe, expect, it } from 'vitest';
import { ALONE_DEFAULT, aloneInput } from '@/lib/ai';
import { AFTER_HOURS, CASES, parseSummary, signalOf, summaryText, UNKNOWN, waitMessage } from '@/lib/handoff';
import { objectionGuide, OBJECTIONS } from '@/lib/sales-guide';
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
  it('reconoce las señales de la guía de traspasos', () => {
    const cases: [string, string][] = [
      ['No me respondieron malparidos', 'insultos'], ['esto es una estafa', 'estafa'], ['los voy a denunciar en la SIC', 'denuncia'], ['hablo con mi abogado', 'legal'],
      ['es la tercera vez que pregunto', 'molesto'], ['el celular no prende', 'falla'], ['quiero hacer valer la garantía', 'garantia'], ['quiero la devolución', 'devolucion'],
      ['me llegó otro color', 'equivocado'], ['me cobraron de más', 'cobro'], ['no me ha llegado el pedido', 'pedido'], ['¿eres un bot?', 'bot'], ['¿esto es automático?', 'bot'],
      ['quiero hablar con el gerente', 'gerente'], ['quiero hablar con una persona', 'persona'], ['Gracias quiero comunicarme con un asesor', 'persona'], ['necesito un asesor', 'persona'], ['asesor', 'persona'], ['me puede comunicar con alguien', 'persona'], ['llámame por favor', 'llamada'], ['no puedo escribir', 'no_escribe'],
      ['no me entiendes', 'no_entendido'], ['¿a qué cuenta consigno?', 'pagar'], ['ya te transferí', 'comprobante'],
      ['sepáramelo', 'separar'], ['¿me lo puedes separar?', 'separar'], ['voy hoy a la tienda', 'visita'], ['mañana paso', 'visita'], ['me llevo el de 256 negro', 'elige'],
      ['¿a nombre de quién sale la factura?', 'factura_datos'],
    ];
    for (const [text, key] of cases) expect(signalOf(text), text).toBe(key);
  });
  it('lo que Respi atiende sola no es una señal de traspaso', () => {
    for (const s of ['Hola', 'busco un celular bueno para fotos', 'cuánto vale el iPhone 15', '¿tiene garantía?', '¿qué métodos de pago reciben?', '¿reciben tarjeta de crédito?', 'está muy caro', '¿tienen tienda física?', '¿dónde quedan?', 'cuánto vale el robot aspiradora', 'tienen inteligencia artificial en ese celular?', '¿qué cubre por garantía?', 'yo ya les compré antes, quiero otro'])
      expect(signalOf(s), s).toBe(null);
  });
  it('cada caso tiene su mensaje de espera; si pregunta por un bot, ninguno', () => {
    expect(waitMessage('pagar', 'Dame un momento', true)).toBe('¡Perfecto! Ya reviso la disponibilidad y te confirmo.');
    expect(waitMessage('no_sabe', 'Dame un momento', true)).toBe('Dame un momento');
    expect(waitMessage('bot', 'Dame un momento', true)).toBe(null);
    expect(waitMessage('falla', 'Dame un momento', false)).toBe(AFTER_HOURS);
    // Ningún mensaje de espera anuncia un traspaso.
    for (const k of Object.keys(CASES) as (keyof typeof CASES)[]) expect(waitMessage(k, 'Dame un momento', true) ?? '').not.toMatch(/asesor|traspas|te paso|te comunico/i);
  });
  it('el resumen se guarda como texto y se vuelve a leer igual', () => {
    const s = { kind: 'VENTA' as const, urgent: true, to: 'Daniel (asesor de la línea)', sections: [{ title: 'PERFIL DEL CLIENTE', lines: ['Nombre: Ana', `Ciudad: ${UNKNOWN}`] }] };
    expect(parseSummary(summaryText(s))).toEqual(s);
    expect(parseSummary('Chat asignado a Daniel: algo')).toBe(null);
  });
  it('la guía de objeciones está completa y se elige según lo que escribió el cliente', () => {
    expect(OBJECTIONS).toHaveLength(10);
    expect(OBJECTIONS.reduce((n, o) => n + o.rows.length, 0)).toBe(85);
    expect(objectionGuide('está muy caro, cuánto vale')).toContain('PRECIO Y PRESUPUESTO');
    expect(objectionGuide('esto es estafa? tienen tienda física')).toContain('CONFIANZA Y SEGURIDAD');
    expect(objectionGuide('hola')).not.toContain('GUÍA DE OBJECIONES QUE APLICAN');
  });
});

describe('escenarios de la guía: a quién pasa, con qué prioridad y qué mensaje recibe el cliente', () => {
  const run = (text: string) => { const k = signalOf(text); return k && { k, to: CASES[k].to, kind: CASES[k].kind, urgent: CASES[k].urgent, wait: waitMessage(k, 'Dame un momento y te confirmo.', true) }; };
  it('compra y listo para pagar: al asesor, urgente, sin anunciar el traspaso', () => {
    expect(run('busco un iPhone para mi hija')).toBe(null);
    expect(run('listo, me llevo el 16 de 128 blanco')).toMatchObject({ k: 'elige', to: 'asesor', kind: 'VENTA', urgent: true, wait: '¡Perfecto! Ya reviso la disponibilidad y te confirmo.' });
    expect(run('pásame el Nequi para consignar')).toMatchObject({ k: 'pagar', to: 'asesor', urgent: true });
  });
  it('comprobante: Respi nunca lo confirma, pasa al asesor', () => {
    expect(run('ya te transferí, te mando el comprobante')).toMatchObject({ k: 'comprobante', to: 'asesor', urgent: true, wait: 'Dame un momento y te confirmo.' });
  });
  it('objeción de precio y de confianza: Respi sigue, con la guía de objeciones', () => {
    expect(run('uy está muy caro')).toBe(null);
    expect(run('¿cómo sé que no es una página falsa?')).toBe(null);
    expect(objectionGuide('¿cómo sé que no es falso? ¿tienen tienda física?')).toContain('CONFIANZA Y SEGURIDAD');
  });
  it('llamadas: pide llamada recibe la pregunta de número y hora', () => {
    expect(run('¿me puedes llamar?')).toMatchObject({ k: 'llamada', wait: 'Claro. ¿A qué número y a qué hora te queda mejor?' });
  });
  it('reclamos, garantías y devoluciones: nunca como venta, al área responsable', () => {
    expect(run('el celular se apaga solo')).toMatchObject({ k: 'falla', to: 'tecnico', kind: 'POSVENTA', urgent: true, wait: 'Lamento lo que pasó. Mándame por favor una foto o video del problema y tu factura.' });
    expect(run('quiero hacer valer la garantía')).toMatchObject({ to: 'tecnico' });
    expect(run('quiero devolverlo y que me den mi plata')).toMatchObject({ k: 'devolucion', to: 'supervisor', kind: 'RECLAMACIÓN' });
  });
  it('amenazas de denuncia: riesgo, al supervisor, urgente', () => {
    expect(run('si no me responden los denuncio en la SIC')).toMatchObject({ k: 'denuncia', to: 'supervisor', kind: 'RIESGO', urgent: true });
  });
  it('mayoristas: primero las preguntas de la guía, luego a la gerente comercial', () => {
    expect(run('manejan precios para revender?')).toBe(null);
    expect(CASES.mayorista).toMatchObject({ to: 'comercial', moment: 'confirmar' });
    expect(waitMessage('mayorista', '', true)).toBe('Perfecto. Déjame revisar los precios por volumen y te confirmo.');
  });
  it('preguntas sin respuesta: al asesor, normal, con el mensaje general', () => {
    expect(CASES.no_sabe).toMatchObject({ to: 'asesor', urgent: false });
    expect(waitMessage('no_sabe', 'Dame un momento y te confirmo.', true)).toBe('Dame un momento y te confirmo.');
  });
  it('pregunta si es un bot: pasa de inmediato y no le escribe nada', () => {
    expect(run('¿eres un robot?')).toMatchObject({ k: 'bot', wait: null });
  });
});

describe('cuándo Respi sola pasa el chat sin preguntarle a la IA', async () => {
  const { mustHandOff, needOf } = await import('@/lib/ai-writer.server');
  it('reconoce para qué quiere el celular, para buscarlo en internet', () => {
    expect(needOf('busco un celular para fotos')).toBe('camera quality and photo performance');
    expect(needOf('que tenga buena batería y sirva para juegos')).toBe('battery life and gaming performance');
    expect(needOf('hola, buenas')).toBe('');
  });
  const t = (out: boolean, body: string) => ({ out, body });
  it('si repite la misma pregunta', () => {
    expect(mustHandOff('¿tienen el iPhone 15 en azul?', [t(false, '¿tienen el iPhone 15 en azul?'), t(true, 'Hola, ¿qué buscas?'), t(false, '¿tienen el iPhone 15 en azul?')])).toBe('repite');
  });
  it('si la conversación no avanza después de 8 mensajes', () => {
    const turns = Array.from({ length: 9 }, (_, i) => [t(false, `mensaje ${i}`), t(true, 'ok')]).flat();
    expect(mustHandOff('mensaje 8', turns)).toBe('sin_avance');
    expect(mustHandOff('mensaje 8', [...turns, t(true, 'Está en $1.000.000')])).toBe(null);
  });
});

describe('qué chats atiende Respi sola', async () => {
  const { isAlone } = await import('@/lib/ai-autopilot.server');
  const { handoffFor } = await import('@/lib/ai-alone.server');
  const respi = 'r', daniel = 'd', owner = 'o';
  const solo = { ...ALONE_DEFAULT, enabled: true, advisorId: respi, handoffTo: daniel };
  const ctx = (handoffTo: string | null, lineAdvisor: string | null = owner) => ({ line: { id: 'l', org_id: 'x' }, lineAdvisor, respiLine: !!handoffTo, handoffTo, auto: false, solo, deadline: 0 });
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
