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
    const x = await run([c('hola'), r('¿Qué buscas?'), c('iphone 17')]);
    expect(x.reply).toContain('$3.310.000'); expect(x.byCode).toBeUndefined();
  });
  it('si la pregunta no es de producto y la IA no responde, no inventa: se reintenta', async () => {
    ai([null]); await expect(run([c('¿dónde quedan?')])).rejects.toThrow();
  });
  it('un equipo que no está nunca sale, aunque la IA insista', async () => {
    ai(['Te recomiendo el Samsung Galaxy A55 en azul, es muy fluido. ¿Te gusta?']);
    const x = await run([c('opciones de Samsung celular')]);
    expect(calls).toHaveLength(1); expect(x.byCode).toContain('controles'); expect(x.reply).not.toContain('A55'); expect(x.reply).toMatch(/A57|S25/); expect(x.reply).not.toMatch(/Buds/);
  });
  it('el texto interno no le llega al cliente', async () => {
    ai(['[P1]: el sistema la cambia por el valor exacto. iPhone 18 Pro Max de 1 TB en azul. ¿Te gusta?']);
    const x = await run([c('iphone 18 pro max'), r('Está en azul y negro.'), c('Azul que precio')]);
    expect(x.reply).not.toMatch(/sistema/); expect(x.reply).toContain('$7.310.000');
  });
  it('no vuelve a saludar y saluda bien la primera vez', async () => {
    ai(['Hola Ana, gracias por escribir. El **iPhone 17** de 256 GB está en azul por [P1]. ¿Te gusta?']);
    expect((await run([c('hola'), r('Hola, ¿qué buscas?'), c('iphone 17')], 'Ana')).reply).toBe('El iPhone 17 de 256 GB está en azul por $3.310.000. ¿Te gusta?');
  });
  it('si insiste en algo que no está en la lista, pasa a una persona sin gastar la IA', async () => {
    ai(['x']);
    const x = await run([c('iphone 18 pro lo tienes?'), r('Tenemos el iPhone 18 Pro Max en azul.'), c('Estoy buscando es 18 pro')]);
    expect(x.needsHuman).toBe(true); expect(x.caseKey).toBe('especial'); expect(calls).toHaveLength(0);
  });
  it('un servidor: una pregunta y después una persona', async () => {
    ai(['Claro, con gusto. ¿Para qué lo necesitas y para cuándo?']);
    expect((await run([c('Quisiera cotizar un servidor')])).needsHuman).toBe(false); expect(calls[0]!.system).toContain('No es un producto de la lista');
    expect((await run([c('Quisiera cotizar un servidor'), r('¿Para qué lo necesitas?'), c('Para una compañía con 80 usuarios')])).caseKey).toBe('empresa');
  });
  it('le pasa a la IA todo lo que escribió, y un texto que cabe en el cupo por minuto', async () => {
    ai(['Claro. ¿Cuál prefieres?']);
    await run([c('hola'), r('Hola, ¿qué buscas?'), c('quiero un samsung'), c('y un iphone 17')]);
    expect(calls[0]!.user).toMatch(/RESPONDE AHORA A ESTO[^]*quiero un samsung\ny un iphone 17/);
    expect(calls[0]!.system.length).toBeLessThan(11_000);
  });
});
