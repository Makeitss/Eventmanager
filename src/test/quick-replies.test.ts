// Respuestas rápidas de mayorista: salen por código, y lo que autoriza una persona pasa el chat.
import { describe, expect, it } from 'vitest';
import { QUICK_REPLIES, quickBody, wholesale } from '@/lib/quick-replies';

const c = (body: string) => ({ out: false, body }), r = (body: string) => ({ out: true, body });
const ask = (text: string, before = [c('hola, soy mayorista')]) => wholesale(text, [...before, c(text)]);

describe('respuestas rápidas de mayorista', () => {
  it('trae las 22 del documento y el saludo general, con atajos únicos', () => {
    expect(QUICK_REPLIES).toHaveLength(23); expect(new Set(QUICK_REPLIES.map((q) => q.shortcut)).size).toBe(23);
    expect(quickBody('/minimomayorista ')).toMatch(/desde tres unidades/); expect(quickBody('/nada')).toBe('');
  });
  it('responde cada pregunta del documento', () => {
    expect(ask('desde cuantas unidades es al por mayor?')?.reply).toMatch(/^Nuestros precios de distribuidor aplican desde tres/);
    expect(ask('puedo comprar una sola unidad?')?.reply).toMatch(/ventas al detal/);
    expect(ask('tengo que tener un negocio?')?.reply).toMatch(/No necesitas tener un establecimiento/);
    expect(ask('puedo combinar referencias?')?.reply).toMatch(/diferentes modelos/);
    expect(ask('tienen disponibilidad inmediata?')?.reply).toMatch(/confirmar nuestro inventario/);
    expect(ask('me envian la lista de precios?')?.reply).toMatch(/línea de productos/);
    expect(ask('esta muy caro')?.reply).toMatch(/rentabilidad/);
    expect(ask('otro proveedor me lo deja mas barato')?.reply).toMatch(/comparar/);
    expect(ask('son importadores?')?.reply).toMatch(/importadores y distribuidores/);
    expect(ask('manejan contraentrega?')?.reply).toMatch(/No manejamos pago contraentrega/);
    expect(ask('son nuevos o de exhibicion?')?.reply).toMatch(/nuevos y de exhibición/);
    expect(ask('tienen garantia?')?.reply).toMatch(/cuentan con garantía/);
  });
  it('saluda al mayorista que llega sin decir qué quiere', () => expect(wholesale('Mayorista', [c('Mayorista')])?.reply).toMatch(/^¡Hola! Bienvenido a ALVAGARA/));
  it('la cotización, un descuento o un mejor precio los ve una persona', () => {
    for (const t of ['necesito 5 iphone 17 pro', 'si llevo mas de cinco tienen descuento?', 'esos son los precios finales?']) expect(ask(t)?.handoff).toBe(true);
  });
  it('fuera de la venta al por mayor no hace nada, ni repite', () => {
    expect(wholesale('tienen garantia?', [c('hola'), c('tienen garantia?')])).toBeNull();
    const body = QUICK_REPLIES.find((q) => q.shortcut === '/garantiamayorista')!.body;
    expect(ask('y garantia?', [c('soy mayorista'), r(body)])).toBeNull();
  });
});
