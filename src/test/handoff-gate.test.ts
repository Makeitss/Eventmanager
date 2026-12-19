import { describe, expect, it } from 'vitest';
import { acceptPick, CASE_KEYS, keepGoing, namedAdvisor, signalOf, wasFallback, type Pick } from '@/lib/handoff';

const pick = (fresh: string, more: Partial<Pick> = {}): Pick => ({ fresh, intent: 'interesado', lastOut: '', offered: false, reason: '', missing: [], ...more });

describe('lo que la IA propone pasar solo vale si el cliente lo dijo', () => {
  const selling = [
    'uhum, pues me gustaria un modelo no tan nuevo, pero si algo que me ayude a tomar buenas fotos',
    'tienen algo más económico?', 'y de otra marca?', 'qué me recomiendas', 'está muy caro', '¿qué medios de pago reciben?',
    '¿tiene garantía?', '¿dónde quedan?', 'lo voy a pensar', 'vi uno parecido en otra tienda', 'quiero uno con buena batería',
    'me interesa el iphone 13', 'hola buenas tardes', 'gracias', 'ok', 'uhum',
  ];
  it('ninguna frase de venta normal pasa el chat, elija lo que elija la IA', () => {
    for (const s of selling) {
      expect(signalOf(s), s).toBe(null);
      for (const k of CASE_KEYS) expect(acceptPick(k, pick(s)), `${s} → ${k}`).toBe(null);
    }
  });
  it('los casos de riesgo necesitan sus palabras', () => {
    expect(acceptPick('estafa', pick('ustedes son unos estafadores'))).toBe('estafa');
    expect(acceptPick('por_nombre', pick('quiero que me atienda Daniela'))).toBe('por_nombre');
    expect(acceptPick('insultos', pick('no me gusta ese color'))).toBe(null);
  });
  it('un reclamo de verdad sí pasa', () => {
    expect(acceptPick('falla', pick('el celular que les compré se calienta mucho', { intent: 'posventa' }))).toBe('falla');
    expect(acceptPick('garantia', pick('¿tiene garantía?', { intent: 'interesado' }))).toBe(null);
  });
  it('los casos «al confirmar» pasan solo después de la pregunta de la guía', () => {
    expect(acceptPick('mayorista', pick('manejan precios para revender?'))).toBe(null);
    expect(acceptPick('mayorista', pick('unas 20 al mes, en Cali', { lastOut: '¡Claro! ¿Cuántas unidades compras al mes y en qué ciudad estás?' }))).toBe('mayorista');
    expect(acceptPick('especial', pick('el 12 mini rosado', { lastOut: '¿Qué modelo exacto buscas y para cuándo lo necesitas?' }))).toBe(null);
    expect(acceptPick('especial', pick('el 12 mini rosado', { lastOut: '¿Qué modelo exacto buscas y para cuándo lo necesitas?', offered: true }))).toBe('especial');
  });
  it('«no sé» solo vale para un dato del negocio, no para recomendar', () => {
    expect(acceptPick('no_sabe', pick('cuál toma mejores fotos', { reason: 'no tengo la especificación de la cámara' }))).toBe(null);
    expect(acceptPick('no_sabe', pick('hacen envíos a Leticia?', { missing: ['si hacen envíos a Leticia'] }))).toBe('no_sabe');
  });
  it('la respuesta segura no afirma nada y siempre pregunta; la segunda vez sí hace falta una persona', () => {
    const r = keepGoing(['iPhone 15', 'Galaxy S24'], true);
    expect(r).toMatch(/\?$/); expect(r).not.toMatch(/\$|\d{3,}/);
    expect(keepGoing([], true, 'Samsung')).toContain('tu Samsung');
    expect(keepGoing([], true, 'Samsung')).not.toMatch(/Motorola|Xiaomi|GTA/);
    expect(wasFallback(r)).toBe(true); expect(wasFallback('Hola, ¿qué buscas?')).toBe(false);
  });
});

describe('capas de seguridad en cada respuesta', async () => {
  const { secured } = await import('@/server');
  it('agrega las cabeceras sin quitar las que ya trae', () => {
    const r = secured(new Response('ok', { headers: { 'referrer-policy': 'no-referrer' } }));
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");
    expect(r.headers.get('content-security-policy')).toContain('lovable');
  });
});

describe('el pulso nunca se pasa del tiempo del puente', async () => {
  const { ask, AiError, timeLeft } = await import('@/lib/ai-providers.server');
  const { coolingDown, PULSE_BUDGET } = await import('@/lib/ai-autopilot.server');
  const { z } = await import('zod');
  it('sin tiempo, no empieza otra consulta: se reintenta en el próximo pulso', async () => {
    const started = Date.now();
    await expect(ask({ groq: 'gsk_prueba', deadline: Date.now() + 2_000 }, 'llama-3.3-70b-versatile', { system: '', user: '', schema: {}, shape: z.object({}), maxTokens: 10 })).rejects.toBeInstanceOf(AiError);
    expect(Date.now() - started).toBeLessThan(500);
  });
  it('el pulso termina mucho antes de los 120 s del puente', () => {
    expect(PULSE_BUDGET).toBeLessThanOrEqual(90_000);
    expect(timeLeft({})).toBe(Infinity);
    expect(coolingDown('nadie', Date.now())).toBe(false);
  });
});

describe('asesor que el cliente pide por su nombre', () => {
  const people = [{ id: 'dan', full_name: 'Daniela Ruiz' }, { id: 'lil', full_name: 'Liliana Gómez' }, { id: 'res', full_name: 'Respi' }];
  it('se le pasa a quien ya atiende esa línea', () => {
    expect(namedAdvisor('quiero que me atienda Daniela', people, new Set(['dan']))).toBe('dan');
  });
  it('nombrar a alguien que no atiende la línea no le pasa nada', () => {
    expect(namedAdvisor('quiero que me atienda Liliana', people, new Set(['dan']))).toBeNull();
    expect(namedAdvisor('pásame con Liliana ya', people, new Set())).toBeNull();
  });
  it('no cuenta la propia cuenta de Respi ni un nombre dentro de otra palabra', () => {
    expect(namedAdvisor('hablar con Respi', people, new Set(['res', 'dan']), 'res')).toBeNull();
    expect(namedAdvisor('me gustan las danielas', people, new Set(['dan']))).toBeNull();
  });
});
