// El primer mensaje saluda siempre y las opciones van en una lista corta. Datos inventados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFailures } from '@/lib/ai-providers.server';
import { write, type Turn } from '@/lib/ai-writer.server';
import { forCustomer, type Product } from '@/lib/inventory';
import { nightCompose, type Night } from '@/lib/night';
import { crowded, greeted, wishOf } from '@/lib/wishes';

const stock = forCustomer(([["C'POCO-M8 PRO 5G 12/512GB (NEGRO)", 1350000], ["C'xiaomi-REDMI 17 6/256GB (AZUL)", 750000], ["C'MOTOROLA-MOTO G06 4/128GB (AZUL)", 480000], ["C'GOOGLE-PIXEL 10 PRO 16/128GB (AZUL - BAT 100%)", 2300000], ["C'APPLE-IPHONE 17 DE 256GB SIM + ESIM (AZUL)", 3310000], ["C'APPLE-IPHONE 14 DE 128GB ESIM (NEGRO - BAT 90%)", 1300000], ["C'APPLE-IPHONE 18 PRO MAX DE 1TB ESIM (AZUL)", 7310000]] as [string, number][])
  .map(([name, price], i): Product => ({ id: `p${i}`, name, category: '', price, otherPrices: '', available: true, stock: 3, details: '' })));
const db = { from: () => { const q: Record<string, unknown> = {}; for (const m of ['select', 'eq', 'in', 'is', 'order', 'limit']) q[m] = () => q; q['then'] = (ok: (x: object) => void) => ok({ data: [], error: null }); return q; } } as never;
const c = (body: string): Turn => ({ out: false, body });
const ask = 'hola buenas noches, estoy buscando un celular nuevo';
const HELLO = /^Hola, buen[oa]s (?:días|tardes|noches)/;
let calls = 0;
function ai(reply: string) {
  vi.stubGlobal('fetch', async (_: string, init: { body: string }) => {
    calls++;
    const checking = init.body.includes('"required":["invented"]');
    const content = checking ? '{"invented":[]}' : JSON.stringify({ reply, knows: true, needs_human: false, intent: 'interesado', handoff: 'ninguno', reason: '', next_step: 'Cierra la venta.', missing: [] });
    return Response.json({ choices: [{ message: { content } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
  });
}
beforeEach(() => { calls = 0; forgetFailures(); process.env['GROQ_API_KEY'] = 'prueba'; });
afterEach(() => { vi.unstubAllGlobals(); delete process.env['GROQ_API_KEY']; });

describe('primera respuesta', () => {
  it('«busco un celular nuevo»: saluda, pregunta y enumera pocos, sin usados', async () => {
    ai('x'); const { reply } = (await write(db, 'org', null, [c(ask)], null, '', stock, true)).result;
    expect(calls).toBe(0); expect(reply).toMatch(HELLO); expect(reply).toMatch(/qué tipo de celular te interesa y para qué lo quieres usar/); expect(reply).toMatch(/si prefieres iPhone/);
    const lines = reply.split('\n').filter((l) => l.startsWith('• '));
    expect(lines.length).toBeGreaterThan(2); expect(lines.length).toBeLessThan(5);
    for (const l of lines) expect(l).toMatch(/^• .+ - \$[\d.]+$/);
    expect(reply).not.toMatch(/Bat|usado|Pixel|iPhone 14/);
  });
  it('lo que escribe la IA también saluda, sola y en los borradores del equipo', async () => {
    for (const alone of [true, false]) { ai('Para fotos te conviene uno con buena cámara. ¿Qué presupuesto tienes?'); expect((await write(db, 'org', null, [c('necesito un celular para tomar fotos')], null, '', stock, alone)).result.reply).toMatch(HELLO); }
  });
  it('las respuestas rápidas también saludan, una sola vez', async () => {
    ai('x'); const { reply } = (await write(db, 'org', null, [c('son originales?')], null, '', stock, true)).result;
    expect(reply).toMatch(HELLO); expect(reply.match(/hola/gi)).toHaveLength(1);
  });
  it('no saluda dos veces ni cuando ya se habló', () => {
    expect(greeted('¡Hola! ¿Qué buscas?', 'buenas noches')).toBe('¡Hola! ¿Qué buscas?'); expect(greeted('Buenas noches, claro.', 'buenas noches')).toBe('Buenas noches, claro.');
    expect(greeted('Claro que sí.', 'buenas noches')).toBe('Hola, buenas noches. Claro que sí.'); expect(greeted('Claro que sí.', null)).toBe('Claro que sí.');
  });
  it('un párrafo lleno de precios no pasa; una lista sí', () => {
    expect(crowded('El A por [P1], el B por [P2] y el C por [P3].')).toBe(true); expect(crowded('• A - [P1]\n• B - [P2]\n• C - [P3]')).toBe(false);
  });
  it('«más barato» después de una lista: menos que lo más económico que vio', () => {
    const w = wishOf([c('un celular'), { out: true, body: '• Poco M8 - $1.350.000\n• Redmi 17 - $750.000\n• iPhone 17 - $3.310.000' }, c('algo más barato')], stock);
    expect(w.picks.map((p) => p.price)).toEqual([480000]);
  });
  it('de noche la lista va sin precios', () => {
    const n: Night = { when: 'mañana a las 9:00 a. m.', greet: 'buenas noches', name: '', sent: 0, known: false, fresh: ask };
    const s = nightCompose(wishOf([c(ask)], stock), n, '', [], ''); expect(s).toMatch(HELLO); expect(s).toMatch(/\n• /); expect(s).not.toMatch(/\$| -\s*(?:\n|$)/);
  });
});
