// Respi sola, de punta a punta con una IA simulada: qué sale cuando la IA falla, se equivoca o el cliente insiste. Datos inventados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFailures } from '@/lib/ai-providers.server';
import { write, type Turn } from '@/lib/ai-writer.server';
import { forCustomer, type Product } from '@/lib/inventory';

const stock = forCustomer(([["C'APPLE-IPHONE 17 DE 256GB SIM + ESIM (AZUL)", 3310000], ["C'APPLE-IPHONE 18 PRO MAX DE 1TB ESIM (AZUL)", 7310000], ["C'APPLE-IPHONE 18 PRO MAX DE 1TB ESIM (NEGRO)", 7310000], ["C'Samsung-A57 8/128GB (LILA)", 1210000], ["C'samsung-S25 FE 8/128GB (NEGRO)", 1810000], ["X'Samsung-BUDS 4 (BLANCO)", 550000]] as [string, number][])
  .map(([name, price], i): Product => ({ id: `p${i}`, name, category: '', price, otherPrices: '', available: true, stock: 3, details: '' })));
// Base simulada: sin entrenamiento guardado; solo importa lo que decide el código.
const db = { from: () => { const q: Record<string, unknown> = {}; for (const m of ['select', 'eq', 'in', 'is', 'order', 'limit']) q[m] = () => q; q['then'] = (ok: (x: object) => void) => ok({ data: [], error: null }); return q; } } as never;
const c = (body: string): Turn => ({ out: false, body });
const r = (body: string): Turn => ({ out: true, body });
const run = async (turns: Turn[], name = '') => (await write(db, 'org', null, turns, name ? { name, city: '', stage: 'Nuevo', interest: '' } : null, '', stock, true)).result;

let calls: { system: string; user: string }[] = [];
/** Cada texto es la respuesta de un intento; la segunda lectura siempre aprueba. null: la IA está en su límite. */
function ai(replies: (string | null)[]) {
  let i = 0;
  vi.stubGlobal('fetch', async (_: string, init: { body: string }) => {
    const b = JSON.parse(init.body) as { messages: { content: string }[]; response_format: { json_schema: { schema: { required: string[] } } } };
    const checking = b.response_format.json_schema.schema.required[0] === 'invented';
    if (!checking) calls.push({ system: b.messages[0]!.content, user: b.messages[1]!.content });
    const reply = checking ? 'ok' : replies[Math.min(i++, replies.length - 1)]!;
    if (reply === null) return new Response('', { status: 429 });
    const content = checking ? '{"invented":[]}' : JSON.stringify({ reply, intent: 'interesado', handoff: 'ninguno', reason: '', next_step: 'Cierra la venta.', missing: [] });
    return Response.json({ choices: [{ message: { content } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
  });
}
beforeEach(() => { calls = []; forgetFailures(); process.env['GROQ_API_KEY'] = 'prueba'; });
afterEach(() => { vi.unstubAllGlobals(); delete process.env['GROQ_API_KEY']; });

describe('Respi contesta con las respuestas rápidas del dueño', () => {
  it('sin gastar la IA, al detal y al por mayor', async () => {
    ai(['x']);
    for (const [ask, says] of [['tienen garantia?', /cuentan con garantía/], ['es muy caro', /buscas el mejor precio/], ['cómo sé que no es una estafa?', /Entendemos tu preocupación/], ['manejan contraentrega', /no manejamos pago contraentrega/], ['soy mayorista, desde cuantas unidades?', /aplican desde tres unidades/]] as [string, RegExp][]) {
      const x = await run([c('hola'), r('Hola, ¿qué buscas?'), c(ask)]); expect(x.reply).toMatch(says); expect(x.needsHuman).toBe(false); expect(x.byCode).toMatch(/^respuesta rápida/);
    }
    expect(calls).toHaveLength(0);
  });
  it('si también pide un equipo, contesta las dos cosas', async () => {
    ai([null]); const x = await run([c('hola, cuanto vale el iphone 17 y tienen garantia?')]);
    expect(x.reply).toMatch(/^Hola, buen[oa]s \w+\. .*garantía/); expect(x.reply).toContain('$3.310.000'); expect(x.reply.match(/Hola/g)).toHaveLength(1); expect(calls).toHaveLength(0);
  });
  it('la cotización de mayorista y el descuento que insiste los ve una persona', async () => {
    ai(['x']); expect((await run([c('soy mayorista'), r('Hola'), c('necesito 5 iphone 17')])).caseKey).toBe('mayorista');
    const t = [c('hola'), r('¿Qué buscas?'), c('iphone 17'), r('El iPhone 17 está en $3.310.000.'), c('una rebajita?')]; const first = await run(t); expect(first.reply).toMatch(/mejorar el precio del iPhone 17/);
    expect((await run([...t, r(first.reply), c('si por favor')])).caseKey).toBe('descuento'); expect((await run([...t, r(first.reply), c('te doy 3 millones')])).caseKey).toBe('descuento');
  });
  it('los borradores del equipo también las usan', async () => {
    ai(['x']); const d = (await write(db, 'org', null, [c('hola'), r('Hola'), c('son originales?')], null, '', stock, false)).result;
    expect(d.reply).toMatch(/^¡Claro que sí! Nuestros equipos son 100 % originales/); expect(d.needsHuman).toBe(false); expect(calls).toHaveLength(0);
  });
});
describe('Respi sola contesta lo que le piden', () => {
  it('si la IA está en su límite, contesta con el inventario en vez de hacer esperar', async () => {
    ai([null]);
    const x = await run([c('Hola'), r('Hola, ¿qué buscas?'), c('Un iphone 18 pro max')], 'Ana');
    expect(x.needsHuman).toBe(false); expect(x.reply).toContain('Ana, claro que sí'); expect(x.reply).toContain('iPhone 18 Pro Max de 1TB eSIM en azul y negro por $7.310.000');
  });
  it('si lo que armaría el código ya se envió, lo dice de otra forma y explica por qué', async () => {
    ai([null]);
    const first = await run([c('hola'), r('Hola, ¿qué buscas?'), c('opciones de Samsung celular')]);
    const x = await run([c('hola'), r('Hola, ¿qué buscas?'), c('opciones de Samsung celular'), r(first.reply), c('cuál de esos Samsung')]);
    expect(x.reply).toMatch(/yo te recomiendo el Samsung/); expect(x.byCode).toContain('gpt-oss-120b: ocupado');
  });
  it('si la IA se libera en unos segundos, la espera y contesta ella', async () => {
    let n = 0; const ok = JSON.stringify({ reply: 'Claro, el iPhone 17 de 256 GB está por [P1]. ¿Te gusta?', intent: 'interesado', handoff: 'ninguno', reason: '', next_step: '', missing: [] });
    vi.stubGlobal('fetch', async (_: string, init: { body: string }) => (++n <= 2 ? new Response('', { status: 429, headers: { 'retry-after': '1' } }) : Response.json({ choices: [{ message: { content: init.body.includes('"required":["invented"]') ? '{"invented":[]}' : ok } }] })));
    const x = await run([c('hola'), r('¿Qué buscas?'), c('iphone 17, qué tal la batería?')]);
    expect(x.reply).toContain('$3.310.000'); expect(x.byCode).toBeUndefined();
  });
  it('si la pregunta no es de producto y la IA no responde, no inventa: se reintenta', async () => {
    ai([null]); await expect(run([c('¿hacen facturas para eventos corporativos?')])).rejects.toThrow();
  });
  it('un equipo que no está nunca sale, aunque la IA insista', async () => {
    ai(['Te recomiendo el Samsung Galaxy A55 en azul, es muy fluido. ¿Te gusta?']);
    const x = await run([c('opciones de Samsung celular')]);
    expect(calls).toHaveLength(1); expect(x.byCode).toContain('controles'); expect(x.reply).not.toContain('A55'); expect(x.reply).toMatch(/A57|S25/); expect(x.reply).not.toMatch(/Buds/);
  });
  it('el texto interno no le llega al cliente', async () => {
    ai(['[P1]: el sistema la cambia por el valor exacto. iPhone 18 Pro Max de 1 TB en azul. ¿Te gusta?']);
    const x = await run([c('iphone 18 pro max'), r('Está en azul y negro.'), c('y qué tal es la batería?')]);
    expect(x.reply).not.toMatch(/sistema/);
  });
  it('no vuelve a saludar y saluda bien la primera vez', async () => {
    ai(['Hola Ana, gracias por escribir. El **iPhone 17** de 256 GB está en azul por [P1]. ¿Te gusta?']);
    expect((await run([c('hola'), r('Hola, ¿qué buscas?'), c('iphone 17, qué tal la batería?')], 'Ana')).reply).toBe('El iPhone 17 de 256 GB está en azul por $3.310.000. ¿Te gusta?');
  });
  it('si insiste en algo que no está en la lista, pasa a una persona sin gastar la IA', async () => {
    ai(['x']);
    const x = await run([c('iphone 18 pro lo tienes?'), r('Tenemos el iPhone 18 Pro Max en azul.'), c('Estoy buscando es 18 pro')]);
    expect(x.needsHuman).toBe(true); expect(x.caseKey).toBe('especial'); expect(calls).toHaveLength(0);
  });
  it('lo sencillo sale al instante, sin gastar la IA', async () => {
    ai(['x']);
    expect((await run([c('Hola'), c('Buenas tardes'), c('Cómo estás')])).reply).toMatch(/^¡Hola! Bienvenido a ALVAGARA\. .*¿qué equipo estás buscando\?$/);
    expect((await run([c('hola'), r('¿Qué buscas?'), c('cuánto vale el iphone 17')])).reply).toContain('$3.310.000');
    expect((await run([c('iphone 18 pro max'), r('Te muestro el iPhone 18 Pro Max de 1 TB en azul y negro y el Samsung S25 FE.'), c('Azul, qué precio tiene?')])).reply).toContain('iPhone 18 Pro Max de 1TB eSIM en azul por $7.310.000');
    expect(calls).toHaveLength(0);
  });
  it('pide un asesor: pasa a una persona; y nunca le devuelve sus propias frases', async () => {
    ai(['Te comunicas con ALVAGARA. Gracias quiero saber algo de ustedes hoy [adjunto]. ¿Qué te interesa?']);
    expect((await run([c('hola'), r('Hola, ¿qué buscas?'), c('Gracias quiero comunicarme con un asesor'), c('[adjunto]')])).caseKey).toBe('persona');
    const x = await run([c('hola'), r('Hola, ¿qué buscas?'), c('Gracias quiero saber algo de ustedes hoy'), c('[adjunto]')]);
    expect(x.reply).not.toMatch(/adjunto|quiero saber algo/); expect(x.reply).not.toMatch(/presupuesto/); expect(calls.at(-1)!.user.split('RESPONDE AHORA')[1]).not.toContain('adjunto');
    expect((await run([c('hola'), r('Hola, ¿qué buscas?'), c('No entiendo')])).reply).toMatch(/^Disculpa, no me expliqué bien/);
  });
  it('si NVIDIA rechaza el formato estricto, lo pide en palabras', async () => {
    delete process.env['GROQ_API_KEY']; process.env['NVIDIA_API_KEY'] = 'prueba'; let strict = 0, loose = 0;
    vi.stubGlobal('fetch', async (_: string, init: { body: string }) => { if (init.body.includes('response_format')) { strict++; return new Response('', { status: 400 }); } loose++; return Response.json({ choices: [{ message: { content: init.body.includes('"invented\\"') ? '{"invented":[]}' : `<think>{x}</think>${JSON.stringify({ reply: 'Claro, te cuento. ¿Qué te importa más del equipo?', intent: 'interesado', handoff: 'ninguno', reason: '', next_step: '', missing: [] })}` } }] }); });
    const x = await run([c('hola'), r('¿Qué buscas?'), c('iphone 17, qué tal la batería?')]); delete process.env['NVIDIA_API_KEY'];
    expect(strict).toBeGreaterThan(0); expect(loose).toBeGreaterThan(0); expect(x.reply).toContain('te cuento');
  });
  it('un servidor: una pregunta y después una persona', async () => {
    ai(['x']);
    const s = await run([c('Quisiera cotizar un servidor')]); expect(s.needsHuman).toBe(false); expect(s.reply).toMatch(/Para qué lo van a usar/); expect(calls).toHaveLength(0);
    expect((await run([c('Quisiera cotizar un servidor'), r('¿Para qué lo necesitas?'), c('Para una compañía con 80 usuarios')])).caseKey).toBe('empresa');
  });
  it('asesora sobre un equipo que no está y solo pasa el chat cuando piden su precio', async () => {
    ai([null]);
    const talk = [c('Hola quiero un samsung s26')];
    const one = await run(talk); expect(one.needsHuman).toBe(false); expect(one.reply).toMatch(/S25 FE.*te confirme el precio del Samsung S26, o te asesoro/);
    talk.push(r(one.reply), c('qué tal la cámara?'));
    const two = await run(talk); expect(two.needsHuman).toBe(false); expect(two.reply).toMatch(/sensor.*lo más parecido al Samsung S26/); expect(two.reply).not.toMatch(/no (?:hay|tenemos)/);
    talk.push(r(two.reply), c('y cuánto vale el s26?'));
    const three = await run(talk); expect(three.needsHuman).toBe(true); expect(three.caseKey).toBe('especial'); expect(three.reason).toContain('S26');
    expect((await run([...talk.slice(0, 2), c('sí, por favor')])).caseKey).toBe('especial');
    expect((await run([c('precio del iphone 18 pro')])).caseKey).toBe('especial');
    expect((await run([c('cuánto vale el iphone 17')])).needsHuman).toBe(false);
  });
  it('con la IA caída, pedir un asesor o querer comprar pasa el chat de una vez', async () => {
    ai([null]);
    for (const [q, key] of [['quiero comunicarme con un asesor', 'persona'], ['me gusta, cómo hago para comprarlo?', 'elige']] as const) expect((await run([c('iphone 17'), r('Te puedo ofrecer el iPhone 17.'), c(q)])).caseKey).toBe(key);
  });
  it('algo que no tiene nada que ver con la tienda: lo dice y no pasa el chat', async () => {
    ai(['x']); const talk = [c('hola'), r('Hola, buenas tardes. ¿Qué producto estás buscando y para qué lo necesitas?'), c('quiero una hamburguesa triple carne')];
    const x = await run(talk); expect(x.reply).toMatch(/^Disculpa, creo que hay una confusión\. ALVAGARA es una empresa de tecnología y no nos enfocamos en ese tipo de productos/); expect(x.needsHuman).toBe(false);
    // Si insiste con lo mismo, tampoco gasta a una persona ni repite la frase.
    const y = await run([...talk, r(x.reply), c('quiero una hamburguesa triple carne')]); expect(y.needsHuman).toBe(false); expect(y.reply).not.toBe(x.reply); expect(calls).toHaveLength(0);
    const both = await run([c('hola'), r('¿Qué buscas?'), c('una hamburguesa y cuánto vale el iphone 17')]); expect(both.reply).toContain('$3.310.000'); expect(both.reply).toMatch(/solo vendemos tecnología\.$/);
    expect((await run([c('quiero una hamburguesa, son unos ladrones')])).caseKey).toBe('estafa');
  });
  it('lo ajeno que el código no conoce lo reconoce la IA; un equipo que falta, no', async () => {
    const say = (foreign: string) => vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: JSON.stringify({ foreign, reply: 'Déjame confirmarlo.', intent: 'interesado', handoff: 'especial', reason: '', next_step: '', missing: [] }) } }] }));
    say('tabla de surf'); expect((await run([c('hola'), r('¿Qué buscas?'), c('me interesa una tabla de surf')])).reply).toMatch(/no nos enfocamos en ese tipo/);
    say('insta360'); expect((await run([c('hola'), r('¿Qué buscas?'), c('me interesa una cámara insta360')])).reply).not.toMatch(/no nos enfocamos/);
  });
  it('no pierde el equipo en el que ya quedaron, aunque no sea un celular', async () => {
    ai([null]); const inv: Product[] = ([['MacBook Pro M5 24/1TB 14', 7500000, 'Color: plateado.'], ['MacBook Air 15 pulgadas (M5) 16/512GB', 5300000, 'Colores: plateado, sky blue, starlight.'], ['MacBook Air 13 pulgadas (M5) 16/512GB', 4600000, 'Color: midnight.'], ['MSI Portátil Cyborg 15.6 pulgadas RTX 5050 16/512GB', 4000000, '']] as [string, number, string][]).map(([name, price, details], i) => ({ id: `m${i}`, name, category: '', price, otherPrices: '', available: true, stock: 2, details }));
    const t: Turn[] = [c('autocad y photoshop, ¿qué me recomiendas?'), r('Te recomiendo el MacBook Pro 14 pulgadas M5, porque es potente. ¿Te gusta este o prefieres el MacBook Air de 15 pulgadas?')];
    const say = async (body: string) => { t.push(c(body)); const x = (await write(db, 'org', null, t, null, '', inv, true)).result; t.push(r(x.reply)); return x; };
    expect((await say('si me gusta, que precio tiene?')).reply).toMatch(/MacBook Pro M5.*\$7\.500\.000/);
    expect((await say('pues cuanto vale la mac air de 15 pulgagas?')).reply).toMatch(/MacBook Air 15.*\$5\.300\.000/);
    expect((await say('QUE PRECIO TIENE, DIME EL PRECIO')).reply).toMatch(/MacBook Air 15.*\$5\.300\.000/);
    expect((await say('sky blue, no me puedes hacer una rebaja?')).reply).toMatch(/^Nuestros precios reflejan la calidad.*mejorar el precio del MacBook Air 15/);
    const lost = await say('pero si ya quedamos en que queria la mac air de 15 pulgadas, ya no les voy a comprar nada'); expect(lost.reply).toMatch(/^Tienes toda la razón, discúlpame.*MacBook Air 15.*sky blue/); expect(lost.needsHuman).toBe(false);
    expect((await say('si')).caseKey).toBe('elige'); // Confirmó: ya es de una persona.
    expect((await run([c('quiero un iphone 17'), r('El iPhone 17 está en $3.310.000. ¿Cuánto tenías pensado invertir?'), c('te doy 3 millones')])).caseKey).toBe('descuento');
  });
  it('asesora un dron y pasa el chat cuando quiere el precio', async () => {
    ai([null]);
    const talk = [c('Estoy buscando un dron')]; const one = await run(talk); expect(one.reply).toMatch(/topografía.*\?/);
    talk.push(r(one.reply), c('Para analizar topografia')); const two = await run(talk); expect(two.needsHuman).toBe(false); expect(two.reply).toMatch(/te confirme precio y disponibilidad/);
    talk.push(r(two.reply), c('si')); expect((await run(talk)).caseKey).toBe('especial');
  });
  it('con la IA caída también asesora: dudas técnicas, objeciones y cortesía', async () => {
    ai([null]);
    const say = async (...t: string[]) => (await run([c('hola'), r('Hola, ¿qué buscas?'), ...t.map(c)])).reply;
    expect(await say('cuánta ram necesito?')).toMatch(/4 GB es básico/); expect(await say('quiero un celular para buenas fotos')).toMatch(/sensor.*Una buena opción para ti es el/);
    expect(await say('lo voy a pensar')).toMatch(/^¡Claro que sí! Queremos que tomes la mejor decisión/); expect(await say('muchas gracias')).toMatch(/Con mucho gusto/); expect(await say('iphone o android?')).toMatch(/parejo/);
    expect(await say('me robaron el celular, necesito uno')).toMatch(/lo siento|te recomiendo|te puedo mostrar/);
  });
  it('le pasa a la IA todo lo que escribió, y un texto que cabe en el cupo por minuto', async () => {
    ai(['Claro. ¿Cuál prefieres?']);
    await run([c('hola'), r('Hola, ¿qué buscas?'), c('quiero un samsung'), c('y un iphone 17')]);
    expect(calls[0]!.user).toMatch(/RESPONDE AHORA A ESTO[^]*quiero un samsung\ny un iphone 17/);
    expect(calls[0]!.system.length).toBeLessThan(11_000);
  });
});
