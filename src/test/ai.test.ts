import { describe, expect, it } from 'vitest';
import { behaviour, figures, inventedFigures, inventedNumbers, redact, scrub, SENSITIVE, starter, unsupported } from '@/lib/ai';

describe('cifras de la IA', () => {
  it('reconoce la misma cifra escrita de varias formas', () => {
    for (const s of ['$4.800.000', '4,8 millones', '4800 mil', '$ 4,800,000', '4800000']) expect([...figures(s)]).toEqual(['4800000']);
    expect([...figures('con 10% o 5,5 por ciento')]).toEqual(['10%', '5.5%']);
  });
  it('no confunde capacidades ni modelos con precios', () => expect(figures('iPhone 16 Pro de 256 GB, Galaxy S25, 5G, 120 Hz').size).toBe(0));
  it('detecta precios y descuentos sin respaldo', () => {
    const source = ['iPhone 16 Pro: $4.800.000'];
    expect(inventedFigures('Está en $4.800.000', source)).toEqual([]);
    expect(inventedFigures('Te lo dejo en $4.500.000 con 5% menos', source)).toEqual(['5%', '4500000']);
  });
});
describe('promesas de la IA', () => {
  it('detecta lo que el negocio no ha escrito', () => {
    expect(unsupported('El equipo tiene garantía estándar de 1 año.', [])).toEqual(['garantía', 'plazos']);
    expect(unsupported('Está disponible por $4.800.000 de contado.', [])).toEqual(['existencias']);
    expect(unsupported('¿Te gustaría reservarlo?', [])).toEqual(['reservas']);
    expect(unsupported('No hacemos recepción de celulares usados.', [])).toEqual(['equipos usados']);
    expect(unsupported('Hacemos envíos a Medellín, pero debo confirmar el costo.', [])).toEqual(['envíos']);
    expect(unsupported('¿Prefieres que lo apartemos para ti?', [])).toEqual(['reservas']);
    expect(unsupported('Garantía de 12 meses', ['Garantía de 6 meses'])).toEqual(['plazos']);
  });
  it('no se deja engañar por «confirmo que» ni por ofertas en forma de pregunta', () => {
    expect(unsupported('Te confirmo que sí hacemos envíos.', [])).toEqual(['envíos']);
    expect(unsupported('¿Te paso el link de pago?', [])).toEqual(['formas de pago']);
    expect(unsupported('Un asesor te confirma si hay envíos.', [])).toEqual([]);
  });
  it('decir que algo no está disponible no es ofrecerlo', () => {
    expect(unsupported('En este momento no tenemos iPhone 14 disponible.', ['iPhone 14. NO HAY en este momento.'])).toEqual([]);
    expect(unsupported('El iPhone 14 no está disponible.', [])).toEqual(['productos agotados']);
    expect(unsupported('No tenemos el 14. El iPhone 15 está disponible.', ['NO HAY'])).toEqual(['existencias']);
  });
  it('permite lo respaldado, las preguntas y lo que se va a confirmar', () => {
    expect(unsupported('Tiene garantía de un año.', ['Garantía: 1 año con el fabricante'])).toEqual([]);
    expect(unsupported('¿Lo buscas nuevo o usado?', [])).toEqual([]);
    expect(unsupported('No tengo la disponibilidad ni la garantía; lo confirmo y te aviso.', [])).toEqual([]);
  });
});
describe('textos del negocio sin precios', () => {
  it('tapa precios y conserva capacidades, modelos y plazos', () => {
    expect(scrub('iPhone 16 Pro de 256 GB en $4.800.000, o 4,8 millones; el A16 a 620 mil con 10% menos. Garantía 12 meses, batería 5000 mAh')).toBe('iPhone 16 Pro de 256 GB en [valor], o [valor]; el A16 a [valor] con [valor] menos. Garantía 12 meses, batería 5000 mAh');
    expect(figures(scrub('4800000 / $ 4,800,000 / 4.800 mil')).size).toBe(0);
  });
  it('detecta números que nadie dio', () => { expect(inventedNumbers('Tiene cámara de 48 MP y 256 GB', ['iPhone 16 Pro 256GB'])).toEqual(['48']); expect(inventedNumbers('¿Prefieres 1 o 2?', [])).toEqual([]); });
  it('reconoce temas delicados', () => { for (const s of ['no prende', 'quiero que me devuelvan la plata', 'te mando el comprobante', 'qué garantía tiene']) expect(SENSITIVE.test(s)).toBe(true); expect(SENSITIVE.test('me interesa el iPhone 16')).toBe(false); });
});
describe('entrenamiento', () => {
  it('oculta datos personales antes de enviarlos', () => {
    const clean = redact('marta@example.com, 300 555 0077, cédula 1020304050, tarjeta 4111 1111 1111 1111. iPhone 16 de 256 en $4.800.000');
    expect(clean).toBe('[correo], [número], cédula [número], tarjeta [número]. iPhone 16 de 256 en $4.800.000');
  });
  it('la plantilla es válida y no trae precios', () => { expect(behaviour.safeParse(starter).success).toBe(true); expect(figures(Object.values(starter).join(' ')).size).toBe(0); });
});
