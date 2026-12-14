import { describe, expect, it } from 'vitest';
import { availability, guessMapping, matchProducts, money, parseCsv, quote, quoteProblem, spelled, tableToProducts, unconfirmedStock, unpriced, type ProductData } from '@/lib/inventory';

const p = (name: string, details = '', category = ''): ProductData => ({ name, category, price: 1, otherPrices: '', available: true, stock: null, details });

describe('cargar una tabla', () => {
  it('entiende precios y existencias como se escriben aquí', () => {
    for (const s of ['$4.800.000', '4,800,000.00', '4800000', '4,8 millones', '$ 4.800.000 COP']) expect(money(s)).toBe(4_800_000);
    expect(money('620 mil')).toBe(620_000); expect(money('consultar')).toBeNull(); expect(money('128GB')).toBeNull();
    expect(availability('3 und')).toEqual({ stock: 3, available: true }); expect(availability('Agotado')).toEqual({ stock: 0, available: false }); expect(availability('pronto')).toEqual({ stock: null, available: null });
  });
  it('reconoce columnas, secciones y nunca muestra costos', () => {
    const rows = parseCsv('LISTA DE PRECIOS;;;;\nProducto;Costo;Precio venta;Precio mayorista;Cantidad\nSAMSUNG;;;;\n"A16 128GB; negro";500000;$620.000;590.000;4\n;;;;\nAPPLE;;;;\niPhone 16 Pro 256GB;4100000;4.800.000;;agotado');
    const map = guessMapping(rows);
    expect(map.roles).toEqual(['name', 'ignore', 'price', 'other', 'stock']);
    const items = tableToProducts(rows, map);
    expect(items).toEqual([
      { name: 'A16 128GB; negro', category: 'SAMSUNG', price: 620_000, otherPrices: 'Precio mayorista: $590.000', available: true, stock: 4, details: '' },
      { name: 'iPhone 16 Pro 256GB', category: 'APPLE', price: 4_800_000, otherPrices: '', available: false, stock: 0, details: '' },
    ]);
    expect(JSON.stringify(items)).not.toMatch(/500.?000|4.?100.?000/);
  });
});
describe('detectar el producto del que habla el cliente', () => {
  const items = [p('iPhone 16 Pro Max 256GB'), p('iPhone 16 Pro 256GB'), p('iPhone 16 Pro 512GB'), p('iPhone 16 128GB'), p('iPhone 15 128GB'), p('Galaxy S25 Ultra 256GB', '', 'Samsung'), p('Galaxy A16 128GB', 'Negro', 'Samsung'), p('AirPods Pro 2'), p('MacBook Air M4 13')];
  const first = (...m: string[]) => matchProducts(m, items)[0]?.name;
  it('distingue modelos parecidos', () => {
    expect(first('precio del iphone 16 pro de 256?')).toBe('iPhone 16 Pro 256GB');
    expect(first('iPhone16 promax 256 gigas')).toBe('iPhone 16 Pro Max 256GB');
    expect(first('tienen el iphone 16 normal')).toBe('iPhone 16 128GB');
    expect(first('busco un s25ultra')).toBe('Galaxy S25 Ultra 256GB');
    expect(first('el samsung a16')).toBe('Galaxy A16 128GB');
  });
  it('tolera errores y usa lo que se dijo antes', () => {
    expect(first('cuanto vale el ifon 15')).toBe('iPhone 15 128GB');
    expect(first('unos airpod')).toBe('AirPods Pro 2'); expect(first('la macbok')).toBe('MacBook Air M4 13');
    expect(first('¿y en 512?', 'me interesa el iphone 16 pro')).toBe('iPhone 16 Pro 512GB');
  });
  it('no inventa coincidencias', () => { expect(first('Hola, buenas tardes')).toBeUndefined(); expect(first('¿tienen garantía? soy pro')).toBeUndefined(); expect(first('quiero 256')).toBeUndefined(); });
});
it('nota cuando se ofrece algo que no está confirmado', () => {
  const items = [p('iPhone 16 Pro 256GB'), { ...p('iPhone 16 128GB'), available: false }, { ...p('Galaxy S25 Ultra 256GB'), available: null }];
  expect(unconfirmedStock('Tenemos el Galaxy S25 Ultra en gris.', items)).toEqual(['Galaxy S25 Ultra 256GB']);
  expect(unconfirmedStock('El iPhone 16 no está disponible. Tenemos el iPhone 16 Pro.', items)).toEqual([]);
  expect(unconfirmedStock('Sí, tenemos el iPhone 16.', items)).toEqual(['iPhone 16 128GB']);
});

describe('precios en la respuesta de Respi', () => {
  const item = (name: string, price: number | null, details = '', available: boolean | null = true): ProductData => ({ name, category: '', price, otherPrices: 'Mayorista: $1.000.000', available, stock: null, details });
  const list = [item('iPhone 16 Pro 256GB', 4_800_000), item('iPhone 16 Pro 512GB', 5_600_000), item('iPhone 16 Pro Max 256GB', 5_900_000), item('iPhone 15 128GB', 2_900_000, 'Color: Negro · Estado: Nuevo'), item('iPhone 15 128GB', 2_100_000, 'Color: Negro · Estado: Usado'), item('iPhone 14 128GB', 1_900_000, '', false), item('AirPods Pro 2', null)];
  const problem = (s: string) => quoteProblem(s, list, list);
  it('pone el valor exacto del inventario', () => {
    expect(quote('El iPhone 16 Pro de 256GB está en [P1]. ¿Qué color prefieres?', list)).toBe('El iPhone 16 Pro de 256GB está en $4.800.000. ¿Qué color prefieres?');
    expect(quote('Está en $[P1] COP', list)).toBe('Está en $4.800.000');
  });
  it('acepta el precio junto a su producto', () => {
    expect(problem('El iPhone 16 Pro de 256 gigas está en [P1]. ¿Lo quieres en negro?')).toBeNull();
    expect(problem('El iPhone 16 Pro está así: 256GB en [P1] y 512GB en [P2].')).toBeNull();
    expect(problem('El iPhone 15 de 128GB nuevo está en [P4] y el usado en [P5].')).toBeNull();
    expect(problem('Hola, ¿qué buscas?')).toBeNull();
  });
  it('rechaza precios cruzados, incompletos, agotados o inexistentes', () => {
    expect(problem('El iPhone 16 Pro está así: 256GB en [P2] y 512GB en [P1].')).not.toBeNull();
    expect(problem('El iPhone 16 Pro Max de 256GB está en [P1].')).not.toBeNull();
    expect(problem('El iPhone 16 Pro está en [P1].')).not.toBeNull();
    expect(problem('Está en [P1].')).not.toBeNull();
    expect(problem('El iPhone 15 de 128GB está en [P5].')).not.toBeNull();
    expect(problem('El iPhone 14 de 128GB está en [P6].')).not.toBeNull();
    expect(problem('Los AirPods Pro 2 están en [P7].')).not.toBeNull();
    expect(problem('El iPhone 17 está en [P20].')).not.toBeNull();
  });
});

describe('precios en un consejo para el asesor', () => {
  const list = [{ ...p('iPhone 16 Pro 256GB'), price: 4_800_000 }];
  it('escribe el producto completo junto a su precio', () => {
    expect(spelled('¿Vale la pena el 16 Pro [P1] para él?', list)).toBe('¿Vale la pena el 16 Pro (iPhone 16 Pro 256GB: $4.800.000) para él?');
    expect(spelled('El otro [P7] no', list)).toBe('El otro no');
  });
  it('quita la etiqueta solo si la frase se entiende sin ella', () => {
    expect(unpriced('Veo si el 16 Pro [P1] te compensa, o no [P1].')).toBe('Veo si el 16 Pro te compensa, o no.');
    expect(unpriced('El 16 Pro cuesta [P1].')).toBeNull(); expect(unpriced('Te queda en [P1]')).toBeNull();
  });
});
