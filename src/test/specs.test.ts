// Especificaciones: se buscan en internet y no se repite lo que el cliente ya sabe del equipo. Datos inventados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { figures } from '@/lib/ai';
import { forgetFailures } from '@/lib/ai-providers.server';
import { write, type Turn } from '@/lib/ai-writer.server';
import { forCustomer, type Product } from '@/lib/inventory';
import { joined, modelOf, otherModel, retell, specsOf, withoutMeasures } from '@/lib/specs';

const stock = forCustomer(([["C'POCO-M8 PRO 5G 12/512GB (NEGRO)", 1350000], ["C'GOOGLE-PIXEL 10 PRO 16/128GB (AZUL - BAT 100%)", 2300000], ["C'APPLE-IPHONE 15 PRO MAX DE 256GB ESIM (AZUL - BAT 86%)", 2500000]] as [string, number][])
  .map(([name, price], i): Product => ({ id: `p${i}`, name, category: '', price, otherPrices: '', available: true, stock: 3, details: '' })));
const pixel = stock[1]!;
const db = { from: () => { const q: Record<string, unknown> = {}; for (const m of ['select', 'eq', 'in', 'is', 'order', 'limit']) q[m] = () => q; q['then'] = (ok: (x: object) => void) => ok({ data: [], error: null }); return q; } } as never;
const c = (body: string): Turn => ({ out: false, body }), r = (body: string): Turn => ({ out: true, body });
const shown = r('Para fotos y juegos te recomiendo el Poco M8 Pro 5G 12/512GB $1.350.000 o el Google Pixel 10 Pro 16/128GB usado con batería al 100 % $2.300.000. ¿Cuál de los dos te llama más la atención?');
const parrot = 'El Google Pixel 10 Pro 16/128GB es un equipo usado con batería al 100 % y color azul. Su precio es $2.300.000.';
let searches: string[] = [], prompts: string[] = [];
function ai(replies: string[], sheet = 'Pixel 10 Pro specs. Triple camera: 50 MP main, 48 MP ultrawide, 48 MP telephoto with 5x zoom. Battery 4,870 mAh. Display 6.3 inches, 120 Hz.') {
  let i = 0;
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    if (url.includes('wikipedia')) return Response.json({});
    if (init.body.includes('browser_search')) { searches.push(init.body); return Response.json({ choices: [{ message: { content: 'ok', executed_tools: [{ search_results: { results: [{ title: 'x', url: 'https://store.google.com/pixel', content: sheet }] } }] } }] }); }
    const checking = init.body.includes('"required":["invented"]');
    if (!checking) prompts.push(init.body);
    const content = checking ? '{"invented":[]}' : JSON.stringify({ reply: replies[Math.min(i++, replies.length - 1)], knows: true, needs_human: false, intent: 'interesado', handoff: 'ninguno', reason: '', next_step: 'Cierra la venta.', missing: [] });
    return Response.json({ choices: [{ message: { content } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
  });
}
beforeEach(() => { searches = []; prompts = []; forgetFailures(); process.env['GROQ_API_KEY'] = 'prueba'; });
afterEach(() => { vi.unstubAllGlobals(); delete process.env['GROQ_API_KEY']; });

describe('especificaciones', () => {
  it('las busca en internet y contesta con ellas, sola y en los borradores', async () => {
    for (const alone of [true, false]) {
      searches = []; ai(['El Google Pixel 10 Pro 16/128GB tiene muy buena cámara: 50 MP en la principal y dos lentes de 48 MP, ideal para tus fotos. Además trae batería de 4.870 mAh. ¿Quieres saber algo más?']);
      const x = (await write(db, 'org', null, [c('lo uso para fotos y juegos'), shown, c('y que especificaciones tiene el pixel 10?'), r(parrot), c('si, me interesa pero cuantos megapixeles tiene la camara?')], null, '', stock, alone)).result;
      expect(searches).toHaveLength(1); expect(searches[0]).toContain('Google Pixel 10 Pro. Detail: camera megapixels'); expect(searches[0]).not.toMatch(/me interesa|128/);
      expect(x.reply).toMatch(/^Este celular tiene muy buena cámara: 50 MP/); expect(x.reply).toContain('4.870 mAh'); expect(x.reply).not.toMatch(/usado|\$|Pixel/);
      expect(x.sources).toContain('https://store.google.com/pixel'); expect(prompts.at(-1)).toContain('YA SABE de qué equipo hablan');
    }
  });
  it('si solo repite lo que ya dijo, se escribe otra vez', async () => {
    ai([`${parrot} ¿Te interesa?`, 'La principal es de 50 MP. ¿Te gusta?']);
    const x = (await write(db, 'org', null, [c('busco celular'), shown, c('el pixel'), r(parrot), c('cuantos megapixeles tiene la camara?')], null, '', stock, false)).result;
    expect(x.reply).toBe('La principal es de 50 MP. ¿Te gusta?');
  });
  it('una cifra que no está en la ficha no sale', async () => {
    ai(['Tiene una cámara de 200 MP. ¿Te gusta?']);
    expect((await write(db, 'org', null, [c('busco celular'), shown, c('cuantos megapixeles tiene el pixel 10?')], null, '', stock, true)).result.reply).not.toContain('200');
  });
  it('reconoce la pregunta, también mal escrita, y no la confunde con la salud de la batería', () => {
    for (const q of ['me regalas las especficiaciones del iphone 15 pro max', 'que caracteristicas tiene', 'cuántos megapíxeles tiene la cámara', 'que procesador trae', 'cuantos mah tiene']) expect(specsOf(q), q).not.toBe('');
    for (const q of ['cuanto vale', 'como esta la salud de la bateria', 'lo quiero', 'donde quedan', 'tienen garantia']) expect(specsOf(q), q).toBe('');
    expect(modelOf(pixel)).toBe('Google Pixel 10 Pro'); expect(modelOf(stock[2]!)).toBe('iPhone 15 Pro Max');
  });
  it('no mezcla la ficha de otro modelo', () => {
    expect(otherModel('Pixel 10 Pro Fold · Wikipedia', 'Google Pixel 10 Pro')).toBe(true); expect(otherModel('iPhone 16 Pro · Wikipedia', 'iPhone 15 Pro Max')).toBe(true);
    expect(otherModel('iPhone 15 Pro · Wikipedia', 'iPhone 15 Pro Max')).toBe(false); expect(otherModel('Pixel 10 Pro specs', 'Google Pixel 10 Pro')).toBe(false);
  });
  it('una medida no es un precio, y un precio sigue siéndolo', () => {
    expect(joined('5.000 mAh')).toBe('5000 mAh'); expect(figures(withoutMeasures('batería de 5.000 mAh y 3.300 nits')).size).toBe(0); expect(figures(withoutMeasures('vale 2.300.000')).size).toBe(1);
  });
  it('quita lo repetido, pero lo dice si lo vuelven a preguntar', () => {
    const before = [shown.body, parrot];
    expect(retell(`${parrot} La cámara es muy buena para retratos. ¿Te gusta?`, pixel, before, 'y la camara?')).toBe('La cámara es muy buena para retratos. ¿Te gusta?');
    expect(retell('Me gusta la pantalla del Google Pixel 10 Pro para jugar.', pixel, before, 'sirve para jugar?')).toBe('Me gusta la pantalla de este celular para jugar.');
    expect(retell(parrot, pixel, before, 'cuanto vale y es usado?')).toContain('$2.300.000');
    expect(retell('El Google Pixel 10 Pro es muy buen celular.', pixel, ['Hola, ¿qué buscas?'], 'y el pixel?')).toContain('Google Pixel 10 Pro');
  });
});
