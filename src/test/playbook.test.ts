// La guía interna: bien escrita, sin promesas, y con la situación correcta para cada mensaje.
import { describe, expect, it } from 'vitest';
import { advicePlay, asksInfo, guide, guideText, PARAMETERS, PLAYS, sayOf } from '@/lib/playbook';
import { figures } from '@/lib/ai';
import { DENIES } from '@/lib/inventory';
import { LEAKS } from '@/lib/wishes';

const id = (s: string) => advicePlay(s)?.id ?? '';
describe('Guía interna', () => {
  it('tiene más de mil criterios y ninguna situación repetida', () => {
    expect(PARAMETERS).toBeGreaterThan(1000); expect(new Set(PLAYS.map((p) => p.id)).size).toBe(PLAYS.length);
  });
  it('cada situación reconoce sus propias palabras', () => {
    for (const p of PLAYS) for (const t of p.triggers) expect(guide(t, 200).map((x) => x.id), `${p.id}: ${t}`).toContain(p.id);
  });
  it('ninguna respuesta da precios, niega productos ni copia texto interno', () => {
    for (const p of PLAYS) { const s = `${p.say} ${p.ask}`; expect(s, p.id).not.toMatch(/\$|gratis|garantizad/i); expect([...figures(s)].filter((f) => !f.endsWith('%')), p.id).toEqual([]); expect(DENIES.test(s), p.id).toBe(false); expect(LEAKS.test(s), p.id).toBe(false); expect(p.ask, p.id).toMatch(/\?/); }
  });
  it.each([
    ['quiero un celular que tome buenas fotos', 'fotos'], ['para jugar free fire', 'juegos'], ['es para mi hijo de 8 años', 'ninos'], ['cuánta RAM necesito?', 'ram'],
    ['nuevo o usado qué es mejor', 'nuevo_usado'], ['está muy caro', 'caro'], ['lo voy a pensar, te aviso', 'pensar'], ['en otra tienda está más barato en alkosto', 'barato_otro'],
    ['sirve la eSIM con movistar?', 'esim'], ['una tablet para dibujar', 'diseno'], ['se me perdió el celular', 'daño_actual'], ['muchas gracias', 'gracias'], ['un dron para topografía', 'dron'],
    ['mac o windows?', 'mac_windows'], ['la batería dura todo el día?', 'bateria'], ['son confiables?', 'confianza'],
  ])('%s → %s', (text, want) => expect(id(text)).toBe(want));
  it('no se confunde con palabras parecidas', () => {
    expect(id('claro que sí')).not.toBe('liberado'); expect(id('el Moto G06')).not.toBe('domicilios'); expect(id('tengo 3 millones de pesos')).toBe('presupuesto'); expect(id('mándame fotos del equipo')).toBe('');
  });
  it('sabe cuándo preguntan cómo es y cuándo cuánto cuesta', () => {
    expect(asksInfo('y qué tal la cámara?')).toBe(true); expect(asksInfo('cuánto vale')).toBe(false);
  });
  it('los datos del negocio salen de lo escrito; si no están, esa respuesta no se usa', () => {
    const p = PLAYS.find((x) => x.id === 'envios')!;
    expect(sayOf(p, '')).toBe(''); expect(sayOf(p, 'Entregas: a todo el país con guía')).toBe('Entregas: a todo el país con guía.');
    expect(guideText('buenas fotos y batería', '').split('\n').length).toBeLessThanOrEqual(4);
  });
});
