import { describe, expect, it } from 'vitest';
import { pairsOf, usable } from '@/lib/ai-learn.server';
import { saleState } from '@/lib/ai-writer.server';

const msg = (from_me: boolean, body: string, sender_user_id: string | null = null, draft_id: string | null = null, type = 'chat') => ({ from_me, type, body, sender_user_id, draft_id });

describe('Respi aprende solo lo que vale la pena imitar', () => {
  it('toma la respuesta de una persona al mensaje del cliente', () => {
    const rows = [msg(false, 'hola'), msg(false, 'tienen el 15 pro?'), msg(true, 'Hola, claro que sí. ¿Lo buscas en 128 o 256?', 'daniel'), msg(false, 'gracias'), msg(true, 'Con gusto', 'respi')];
    expect(pairsOf(rows, 'respi')).toEqual([{ customer: 'hola\ntienen el 15 pro?', reply: 'Hola, claro que sí. ¿Lo buscas en 128 o 256?' }]);
  });
  it('no aprende de Respi, de borradores sin tocar ni de lo enviado sin saber quién', () => {
    expect(pairsOf([msg(false, 'hola'), msg(true, 'Hola, ¿en qué te ayudo?', 'respi')], 'respi')).toEqual([]);
    expect(pairsOf([msg(false, 'hola'), msg(true, 'Hola, ¿en qué te ayudo?', 'daniel', 'draft-1')], 'respi')).toEqual([]);
    expect(pairsOf([msg(false, 'hola'), msg(true, 'Hola, ¿en qué te ayudo?')], 'respi')).toEqual([]);
  });
  it('quita el nombre del cliente y descarta datos personales, de pago o «no hay»', () => {
    expect(usable('hola, soy Ana', 'Hola Ana, ¡bienvenida! ¿Qué equipo buscas?', 'Ana María')).toEqual({ customer: 'hola, soy', reply: 'Hola, ¡bienvenida! ¿Qué equipo buscas?' });
    expect(usable('me pasas la cuenta', 'Claro, consigna a la cuenta de ahorros Bancolombia')).toBe(null);
    expect(usable('mi número', 'Te llamo al 3001234567 ahora mismo')).toBe(null);
    expect(usable('tienen el 14?', 'Ese modelo está agotado, lo siento')).toBe(null);
    expect(usable('ok', 'ok')).toBe(null);
  });
});

describe('estado de la venta calculado por el código', () => {
  const t = (out: boolean, body: string) => ({ out, body });
  it('sin saber qué busca, el paso es averiguarlo', () => {
    expect(saleState([t(false, 'hola')], null, []).step).toMatch(/Averigua qué busca/);
  });
  it('pide un celular para fotos: recomendar opciones', () => {
    const s = saleState([t(false, 'busco un celular para fotos')], null, []);
    expect(s.kinds).toEqual(['Celulares']); expect(s.need).toBe('buenas fotos'); expect(s.step).toMatch(/Recomiéndale dos o tres/);
  });
  it('dice que está caro: manejar la objeción', () => {
    const s = saleState([t(false, 'cuánto vale el iphone 15'), t(true, 'El iPhone 15 de 128 está en $3.100.000. ¿Te gusta?'), t(false, 'uy está muy caro')], { name: 'Ana', city: '', stage: '', interest: '' }, []);
    expect(s.objections).toEqual(['precio o presupuesto']); expect(s.quoted).toBe(true); expect(s.asked).toEqual(['¿Te gusta?']); expect(s.step).toMatch(/objeción de precio/);
  });
});
