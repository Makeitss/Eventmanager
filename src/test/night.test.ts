// Modo noche y apagado de Respi, con una base simulada en memoria y una IA simulada. Datos inventados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sends: string[] = [];
vi.mock('@/lib/send.server', () => ({ sendMessage: async (_db: unknown, _r: unknown, _u: unknown, m: { text: string }) => { sends.push(m.text); return { ok: true }; } }));

import { encryptKeys } from '@/lib/ai-writer.server';
import { nightReply, storeNight, storeOff, tryNight } from '@/lib/ai-night.server';
import { tick } from '@/lib/ai-autopilot.server';
import { nightInput, nightKeyInput } from '@/lib/ai';
import type { Product } from '@/lib/inventory';
import { forgetFailures } from '@/lib/ai-providers.server';
import { courtesy, hoursText, lastClose, nextOpen, nightMessage, nightProblem, onlyHello, type Night } from '@/lib/night';

type Row = Record<string, any>;
/** Base mínima: filtra, ordena, inserta y actualiza como el cliente real. */
function memory(tables: Record<string, Row[]>) {
  let n = 0;
  const from = (name: string) => {
    const rows = (tables[name] ??= []); const tests: ((r: Row) => boolean)[] = []; let change: Row | null = null, added: Row[] | null = null, sort: [string, boolean] | null = null, top = Infinity;
    const run = () => {
      if (added) { rows.push(...added); return added; }
      let hit = rows.filter((r) => tests.every((t) => t(r)));
      if (change) for (const r of hit) Object.assign(r, change);
      if (sort) { const [k, up] = sort; hit = [...hit].sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (up ? 1 : -1)); }
      return hit.slice(0, top);
    };
    const q: Row = {
      select: () => q, eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q), neq: (k: string, v: unknown) => (tests.push((r) => r[k] !== v), q), is: (k: string, v: unknown) => (tests.push((r) => (r[k] ?? null) === v), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q), lt: (k: string, v: string) => (tests.push((r) => r[k] < v), q), lte: (k: string, v: string) => (tests.push((r) => r[k] <= v), q), gte: (k: string, v: string) => (tests.push((r) => r[k] >= v), q),
      like: (k: string, v: string) => (tests.push((r) => String(r[k]).startsWith(v.replace('%', ''))), q), contains: (k: string, v: Row) => (tests.push((r) => Object.entries(v).every(([a, b]) => r[k]?.[a] === b)), q), or: () => q, not: () => q,
      order: (k: string, o?: { ascending?: boolean }) => (sort ??= [k, o?.ascending !== false], q), limit: (x: number) => (top = x, q), range: () => q,
      update: (v: Row) => (change = v, q), insert: (v: Row | Row[]) => (added = (Array.isArray(v) ? v : [v]).map((x) => ({ id: `${name}-${++n}`, created_at: new Date().toISOString(), ...(name === 'ai_drafts' ? { status: 'pending' } : name === 'tasks' ? { done: false } : {}), ...x })), q), upsert: (v: Row | Row[]) => q['insert'](v), delete: () => q,
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }), single: async () => ({ data: run()[0] ?? null, error: null }), then: (ok: (x: object) => void) => ok({ data: run(), error: null }),
    };
    return q;
  };
  return { from } as never;
}

const ORG = 'org', LINE = '33333333-3333-4333-8333-333333333333', RESPI = '11111111-1111-4111-8111-111111111111', ANA = '22222222-2222-4222-8222-222222222222';
const hours = { start: '09:00', end: '19:00', days: [0, 1, 2, 3, 4, 5] }; const config = { business_hours: hours } as never;
const at = (s: string) => Date.parse(`${s}-05:00`); const sec = (s: string) => at(s) / 1000;
const NIGHT = at('2026-12-21T22:00:00'); // Lunes, 10 p. m.
const iso = (ms: number) => new Date(ms).toISOString();

let t: Record<string, Row[]>; let batch = 0;
function setup(ai: Row, texts: string[] = ['Hola, busco un iPhone 17'], key?: string) {
  batch++;
  t = {
    org_settings: [{ org_id: ORG, ai: { alone, ...ai }, business_hours: hours, sla_minutes: 5, cold_after_hours: 72, no_reply_hours: 3, auto_reply_patterns: [], followup_patterns: [], global_auto_send_enabled: false, global_send_kill_switch: false }],
    ai_training_profiles: [{ id: 'g', org_id: ORG, advisor_id: null, line_id: null, enabled: true, auto_send_enabled: false, api_key_secret_ref: key ?? null, countdown_seconds: 60 }],
    whatsapp_lines: [{ id: LINE, org_id: ORG, advisor_id: ANA, line_members: [], status: 'online', send_enabled: true }], profiles: [{ id: ANA, org_id: ORG, active: true, full_name: 'Ana Ruiz' }],
    conversations: [{ id: 'c', org_id: ORG, line_id: LINE, contact_id: 'k', assigned_to: RESPI, hidden_at: null, waiting: true, last_from_me: false, ai_mode: 'copilot', last_t: iso(NIGHT - 60_000), contacts: { display_name: 'Luis Díaz', do_not_contact: false } }],
    messages: texts.map((body, i) => ({ id: `m${batch}-${i}`, conversation_id: 'c', from_me: false, source: 'phone', type: 'chat', body, ack: 1, is_auto: false, t: iso(NIGHT - 61_000 + i * 1000), created_at: iso(NIGHT) })), ai_drafts: [], tasks: [], notes: [], audit_log: [], line_members: [], outbound_queue: [], ai_feedback: [],
  };
  return memory(t);
}
const line = { id: LINE, org_id: ORG } as never;
const alone = { enabled: false, advisorId: RESPI, handoffTo: null, lines: [], minSeconds: 15, maxSeconds: 30, message: '' };
const night = { enabled: true, lines: [LINE] };
/** Dos pulsos: el primero redacta y, pasada la demora, el segundo envía. */
const pulses = async (db: never, now = NIGHT) => { await tick(db, line, now); await tick(db, line, now + 120_000); };
const reply = (text: string, need = '') => vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: JSON.stringify({ reply: text, need }) } }] }));

let secret: string | undefined;
beforeEach(() => { sends.length = 0; forgetFailures(); secret = process.env['SUPABASE_SERVICE_ROLE_KEY']; process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'prueba'; vi.useFakeTimers({ now: NIGHT, toFake: ['Date'] }); vi.stubGlobal('fetch', async () => { throw new Error('no debería llamar a la IA'); }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); if (secret === undefined) delete process.env['SUPABASE_SERVICE_ROLE_KEY']; else process.env['SUPABASE_SERVICE_ROLE_KEY'] = secret; });

describe('horario', () => {
  it('sabe cuándo abre: hoy, mañana o el lunes', () => {
    expect(nextOpen(sec('2026-12-21T22:00:00'), config)).toEqual({ at: sec('2026-12-22T09:00:00'), when: 'mañana a las 9:00 a. m.' });
    expect(nextOpen(sec('2026-12-22T02:00:00'), config)!.when).toBe('hoy a las 9:00 a. m.');
    expect(nextOpen(sec('2026-12-19T20:00:00'), config)!.when).toBe('el lunes a las 9:00 a. m.');
    expect(nextOpen(sec('2026-12-19T20:00:00'), { business_hours: { ...hours, days: [] } } as never)).toBeNull();
  });
  it('sabe a qué hora cerró', () => {
    expect(lastClose(sec('2026-12-22T02:00:00'), config)).toBe(sec('2026-12-21T19:00:00')); expect(lastClose(sec('2026-12-20T15:00:00'), config)).toBe(sec('2026-12-19T19:00:00'));
    expect(hoursText(config)).toBe('lunes a sábado, de 9:00 a. m. a 7:00 p. m.');
  });
});

describe('qué dice de noche', () => {
  const n = (over: Partial<Night> = {}): Night => ({ when: 'mañana a las 9:00 a. m.', greet: 'buenas noches', name: 'Luis', sent: 0, known: false, fresh: 'hola', ...over });
  it('saluda, avisa que está cerrado y pregunta qué necesita', () => {
    expect(nightMessage(n())).toBe('Hola, Luis, buenas noches. Te comunicas con ALVAGARA. En este momento estamos fuera de horario laboral, pero te puedo ir asesorando y dejar lista tu solicitud para mañana a las 9:00 a. m., cuando abramos. Cuéntame, ¿qué estás buscando?');
    expect(nightMessage(n({ fresh: 'busco un iPhone 17' }))).toMatch(/ya recibimos tu solicitud/); expect(nightMessage(n({ sent: 1, known: true, fresh: 'uno azul' }))).toMatch(/^Listo, tu solicitud queda anotada/);
    expect(nightMessage(n({ fresh: 'quiero una hamburguesa' }))).toMatch(/no nos enfocamos en ese tipo de productos.*abrimos mañana a las 9:00/);
    expect(nightMessage(n({ fresh: 'eres un bot?' }))).toMatch(/respuesta automática/);
  });
  it('sus propios mensajes pasan sus controles', () => {
    for (const x of [n(), n({ fresh: 'busco un iPhone 17' }), n({ sent: 1, known: true, fresh: 'azul' }), n({ sent: 1, known: true, fresh: 'hola' }), n({ sent: 2, known: true, fresh: 'de 256' })]) expect(nightProblem(nightMessage(x), x), nightMessage(x)).toBeNull();
  });
  it('rechaza precios, promesas, existencias y hacerse pasar por persona', () => {
    const ok = 'Hola, Luis, buenas noches. Estamos fuera de horario laboral; te atendemos mañana a las 9:00 a. m. ¿Qué necesitas?';
    expect(nightProblem(ok, n())).toBeNull();
    for (const bad of ['El iPhone está en $3.000.000.', 'Sí tenemos el iPhone 17.', 'No hay iPhone 17.', 'Te lo enviamos gratis.', 'Soy un asesor.', 'Entra a www.tienda.com.']) expect(nightProblem(`${ok} ${bad}`, n()), bad).not.toBeNull();
    expect(nightProblem('Para AutoCAD conviene un portátil con tarjeta de video. ¿Lo quieres liviano o con más pantalla?', n({ fresh: 'algo para AutoCAD' }))).toBeNull(); // Asesorar sí puede.
  });
  it('distingue un saludo, un gracias y una solicitud', () => {
    expect(onlyHello('Hola buenas noches')).toBe(true); expect(onlyHello('busco un portátil')).toBe(false); expect(courtesy('ok muchas gracias 🙏')).toBe(true); expect(courtesy('gracias, y el precio?')).toBe(false);
    expect(courtesy('sí', true)).toBe(false); expect(courtesy('listo gracias', true)).toBe(true); // «Sí» a una pregunta nuestra se contesta.
  });
});

describe('el pulso de noche', () => {
  it('contesta con la IA de su propia clave y deja la solicitud para cuando abran', async () => {
    let used = ''; const good = 'Qué buena idea. Cuéntame, ¿lo quieres más para fotos o para el trabajo?';
    vi.stubGlobal('fetch', async (_: string, init: { headers: Row; body: string }) => { used = init.headers['authorization']; return Response.json({ choices: [{ message: { content: init.body.includes('"required":["invented"]') ? '{"invented":[]}' : JSON.stringify({ reply: good, need: 'Busca un iPhone 17' }) } }] }); });
    await pulses(setup({ night }, undefined, await encryptKeys({ groq: 'gsk_del_dia', night: { groq: 'gsk_de_noche' } })));
    expect(used).toBe('Bearer gsk_de_noche'); expect(sends).toEqual([`Hola, Luis, buenas noches. Te comunicas con ALVAGARA. Ahora estamos fuera de horario laboral y abrimos mañana a las 9:00 a. m., pero te puedo ir asesorando. ${good}`]);
    expect(t['tasks']).toHaveLength(1); expect(t['tasks']![0]).toMatchObject({ assigned_to: ANA, title: 'Modo noche: Le interesa: iPhone 17', due_at: iso(at('2026-12-22T09:00:00')) });
    expect(t['conversations']![0]!['assigned_to']).toBe(ANA);
    // Si no hay a quién dejársela, el cliente igual recibe respuesta.
    sends.length = 0; const db = setup({ night }); t['profiles'] = []; await pulses(db); expect(sends).toHaveLength(1);
  });
  it('sin clave propia manda el mensaje fijo y nunca gasta la clave del día', async () => {
    await pulses(setup({ night }, undefined, await encryptKeys({ groq: 'gsk_del_dia' })));
    expect(sends).toHaveLength(1); expect(sends[0]).toMatch(/fuera de horario laboral.*mañana a las 9:00 a\. m\./);
  });
  it('si la IA intenta vender, sale el mensaje fijo', async () => {
    const db = setup({ night }, undefined, await encryptKeys({ night: { groq: 'gsk_de_noche' } })); reply('Sí tenemos el iPhone 17 en $3.000.000, te atiendo mañana a las 9:00 a. m.');
    await pulses(db); expect(sends).toHaveLength(1); expect(sends[0]).not.toMatch(/\$|tenemos/);
  });
  it('no contesta dos veces lo mismo, ni de día, ni en otra línea, ni si está apagado', async () => {
    const db = setup({ night }); await pulses(db); await tick(db, line, NIGHT + 240_000); expect(sends).toHaveLength(1);
    for (const [ai, now] of [[{ night }, at('2026-12-21T15:00:00')], [{ night: { enabled: false, lines: [LINE] } }, NIGHT], [{ night: { enabled: true, lines: [ANA] } }, NIGHT], [{ night, off: true }, NIGHT]] as const) {
      sends.length = 0; const x = setup(ai); t['conversations']![0]!['last_t'] = iso(now - 60_000); await pulses(x, now); expect(sends, JSON.stringify(ai)).toEqual([]);
    }
  });
  it('no se mete si una persona escribió hace poco, si el cliente pidió no ser contactado, ni después del máximo de respuestas', async () => {
    const mine = (source: string, ago: number, i: number) => ({ id: `x${i}`, conversation_id: 'c', from_me: true, source, type: 'chat', body: 'ok', ack: 2, is_auto: false, t: iso(NIGHT - ago), created_at: iso(NIGHT - ago) });
    const a = setup({ night }); t['messages']!.push(mine('phone', 600_000, 1)); await pulses(a); expect(sends).toEqual([]);
    const b = setup({ night }); t['conversations']![0]!['contacts'].do_not_contact = true; await pulses(b); expect(sends).toEqual([]);
    const d = setup({ night }, ['y otra cosa']); t['messages']![0]!['id'] = 'otro'; t['messages']!.push(...Array.from({ length: 15 }, (_, i) => mine('ai_auto_sent', 600_000 - i * 10_000, i))); await pulses(d); expect(sends).toEqual([]);
  });
  it('cuando dice qué necesita, completa el mismo seguimiento', async () => {
    const db = setup({ night }, ['hola']); await pulses(db); expect(t['tasks']![0]!['title']).toBe('Modo noche: escribió fuera de horario');
    const ms = NIGHT + 180_000;
    t['messages']!.push({ id: 'r1', conversation_id: 'c', from_me: true, source: 'ai_auto_sent', body: sends[0], ack: 2, is_auto: false, t: iso(NIGHT + 120_000), created_at: iso(ms) }, { id: 'm9', conversation_id: 'c', from_me: false, source: 'phone', body: 'necesito un portátil', ack: 1, is_auto: false, t: iso(ms), created_at: iso(ms) });
    Object.assign(t['conversations']![0]!, { last_t: iso(ms) }); vi.setSystemTime(ms + 20_000); await pulses(db, ms + 20_000);
    expect(sends[1]).toMatch(/^En un portátil lo más importante/); expect(t['tasks']).toHaveLength(1); expect(t['tasks']![0]!['title']).toBe('Modo noche: necesito un portátil');
  });
});

describe('conversa de noche', () => {
  const p = (name: string, price: number, details = ''): Product => ({ id: name, name, category: '', price, otherPrices: '', available: true, stock: 2, details });
  const store = { inventory: [p('MacBook Air 15 pulgadas (M5) 16/512GB', 5300000, 'Colores: plateado, sky blue.'), p('MacBook Air 13 pulgadas (M5) 16/512GB', 4600000), p('MSI Portátil Cyborg 15.6 pulgadas RTX 5050 16/512GB', 4000000), p('iPhone 17 de 256GB', 3310000)], business: 'Dirección: Calle 1 #2-3, Bogotá.' };
  const talk = async (msgs: string[], keys = {}) => { const turns: { out: boolean; body: string }[] = [], out: Awaited<ReturnType<typeof nightReply>>[] = []; for (const body of msgs) { turns.push({ out: false, body }); const sent = out.length; const r = await nightReply(keys, { when: 'mañana a las 9:00 a. m.', hours: 'lunes a sábado, de 9:00 a. m. a 7:00 p. m.', greet: 'buenas noches', name: '', sent, known: sent > 0, fresh: body }, turns, store); out.push(r); turns.push({ out: true, body: r.reply }); } return out; };
  it('asesora, pero precio, descuento y compra esperan a que abran, con el horario', async () => {
    const r = await talk(['hola', 'necesito un portátil para autocad', 'cuánto vale la mac air de 15 pulgadas?', 'sky blue, me haces una rebaja?', 'la quiero comprar ya', 'pero si ya quedamos en la mac air de 15']);
    expect(r[1]!.reply).toContain('MSI Portátil Cyborg'); expect(r[2]!.reply).toMatch(/MacBook Air 15 pulgadas.*hay que esperar a que ALVAGARA abra y te atendemos mañana a las 9:00 a\. m\. Nuestro horario es lunes a sábado/);
    expect(r[5]!.reply).toMatch(/^Tienes toda la razón, discúlpame\. Ya tengo claro que quieres el MacBook Air 15/); expect(r[5]!.need).toBe('Le interesa: MacBook Air 15 pulgadas (M5) 16/512GB en sky blue');
    for (const x of r) { expect(x.reply).not.toMatch(/\$|\d\.\d{3}/); expect(x.reply).not.toMatch(/m\.\./); } expect(new Set(r.map((x) => x.reply)).size).toBe(r.length);
  });
  it('algo ajeno a la tienda, aunque venga mal escrito, se dice y no se anota', async () => {
    const r = await talk(['hola, buenas noches, me gustaria coprar una hamburgesa triple carne', 'si tienes hamburgesas?']);
    expect(r[0]!.reply).toMatch(/^Hola, buenas noches\. Te comunicas con ALVAGARA\. Disculpa, creo que hay una confusión\. ALVAGARA es una empresa de tecnología/); expect(r[1]!.reply).not.toBe(r[0]!.reply); for (const x of r) { expect(x.reply).not.toMatch(/anotad|recibimos tu solicitud/); expect(x.need).toBe(''); expect(x.alien).toBe(true); }
  });
  it('adoptar un perro no se anota, y lo que no se entiende se aclara', async () => {
    const r = await talk(['eestoy buscando adoptar un perro', 'busco un zafrel']);
    expect(r[0]!.reply).toMatch(/no nos enfocamos en ese tipo de productos/); expect(r[1]!.reply).toMatch(/ALVAGARA es una empresa de tecnología: aquí te puedo ayudar/); for (const x of r) expect(x.reply).not.toMatch(/queda anotad/);
  });
  it('un reclamo o pedir un asesor queda anotado para una persona', async () => { const [r] = await talk(['no me prende el celular que compré']); expect(r!.reply).toMatch(/una persona del equipo te atienda mañana/); expect(r!.need).toMatch(/^Falla del equipo/); });
  it('si la IA da un precio, sale lo que arma el código', async () => { reply('El MSI Portátil Cyborg está en $4.000.000, ¿lo quieres?'); const r = await talk(['hola', 'un portátil para autocad'], { groq: 'gsk_x' }); expect(r[1]!.byAi).toBe(false); expect(r[1]!.reply).not.toContain('$'); });
});

describe('apagar a Respi', () => {
  it('detiene lo que iba a salir, conserva los ajustes y al encender vuelve a contestar', async () => {
    const db = setup({ night, paused_lines: ['otra'] }); t['conversations']![0]!['last_t'] = iso(NIGHT - 8_000); await tick(db, line, NIGHT); expect(t['ai_drafts']).toHaveLength(1);
    await storeOff(db, ORG, true); await tick(db, line, NIGHT + 120_000);
    expect(sends).toEqual([]); expect(t['ai_drafts']![0]!['status']).toBe('stale'); expect(t['org_settings']![0]!['ai']).toEqual({ alone, night, paused_lines: ['otra'], off: true });
    await storeOff(db, ORG, false); await tick(db, line, NIGHT + 130_000); await tick(db, line, NIGHT + 260_000); expect(sends).toHaveLength(1);
  });
  it('apagar el modo noche detiene solo sus respuestas', async () => {
    const db = setup({ night }); t['conversations']![0]!['last_t'] = iso(NIGHT - 8_000); await tick(db, line, NIGHT); t['ai_drafts']!.push({ id: 'dia', org_id: ORG, conversation_id: 'z', line_id: LINE, status: 'pending', guidance: {}, scheduled_send_at: iso(NIGHT + 999_000) });
    await storeNight(db, ORG, { enabled: false, lines: [LINE] }); expect(t['ai_drafts']!.map((d) => d['status'])).toEqual(['stale', 'pending']);
  });
});

it('la clave es de Groq o NVIDIA, y encendido pide una línea', async () => {
  expect(nightKeyInput.safeParse({ key: 'gsk_12345678901234567890' }).success).toBe(true); expect(nightKeyInput.safeParse({ key: 'sk-12345678901234567890' }).success).toBe(false); expect(nightKeyInput.safeParse({ key: null }).success).toBe(true);
  expect(nightInput.safeParse({ enabled: true, lines: [] }).success).toBe(false);
  expect((await tryNight(setup({}), ORG, [{ out: false, body: 'hola, soy Marta' }])).reply).toMatch(/^Hola, Marta, buenas noches/);
});
