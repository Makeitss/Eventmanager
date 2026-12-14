import { describe, expect, it } from 'vitest';
import { RESEARCH } from '@/lib/ai';
import { cited, excerpt, openedPages, readable } from '@/lib/research.server';

const reply = (results: object[]) => ({ choices: [{ message: { content: 'The main camera has 48 MP', executed_tools: [{ search_results: { results } }] } }] });
describe('investigar en internet', () => {
  it('solo cuenta las páginas que se abrieron y con enlace seguro', () => {
    const text = `L0: \nL1: URL: https://a.com/x\nL2: # iPhone 16 Pro - Tech Specs\nL3: 48MP Fusion: 24 mm, ƒ/1.78 aperture\nL4: ${'relleno '.repeat(12)}`;
    const pages = openedPages(reply([{ url: 'https://b.com', title: 'sin abrir', content: '' }, { url: 'javascript:alert(1)', content: text }, { url: 'https://a.com/x', content: text }]), 'rear camera');
    expect(pages.map((p) => [p.url, p.title])).toEqual([['https://a.com/x', 'iPhone 16 Pro - Tech Specs']]);
    expect(pages[0]!.text).not.toContain('L3:');
    expect(openedPages({ error: 'x' }, '')).toEqual([]);
  });
  it('la cita tiene que estar en la página', () => {
    const pages = [{ title: '', url: 'https://a.com', text: '- **48MP Fusion:** 24 mm' }];
    expect(cited('48MP Fusion: 24 mm', pages)).toBeTruthy();
    expect(cited('50MP Fusion: 24 mm', pages)).toBeUndefined();
    expect(cited('8MP Fusion', pages)).toBeUndefined();
    expect(cited('48', pages)).toBeUndefined();
  });
  it('de una ficha larga conserva la parte del dato', () => {
    const out = excerpt(['Ficha', 'Modelo', ...Array.from({ length: 400 }, (_, i) => `otra línea ${i}`), 'Rear camera 48 MP'].join('\n'), 'rear camera megapixels', 500);
    expect(out).toContain('48 MP'); expect(out.length).toBeLessThanOrEqual(500);
  });
  it('limpia el texto de Wikipedia', () => expect(readable('| rear_camera = 48 MP, {{f/}}1.8<ref name="a">x</ref>, [[Wide lens|wide]]')).toBe('| rear_camera = 48 MP, f/1.8, wide'));
  it('reconoce cuándo piden investigar', () => {
    for (const q of ['investiga cuántos megapíxeles tiene', 'Averigua la batería', 'búscalo en google', 'mira en internet si sirve']) expect(RESEARCH.test(q), q).toBe(true);
    for (const q of ['¿Qué busca el cliente?', '¿Qué le respondo?', 'busca algo económico']) expect(RESEARCH.test(q), q).toBe(false);
  });
});
