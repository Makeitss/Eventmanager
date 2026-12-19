import { describe, expect, it } from 'vitest';
import { brandOf, brandsAsked, catalog, DENIES, displayName, kindOf, kindsAsked, matchProducts, ofKind, type Product } from '@/lib/inventory';

const item = (name: string, price: number | null, available: boolean | null = true, category = ''): Product =>
  ({ id: name, name, price, available, category, details: '', stock: null, otherPrices: [] } as unknown as Product);
const shop = [
  item('iPhone 16 Pro 256GB', 5_200_000), item('iPhone 16 Pro 128GB', 4_800_000), item('iPhone 15 128GB', 3_100_000),
  item('Samsung Galaxy S24 Ultra 512GB', 4_500_000), item('Redmi Note 13 256GB', 900_000), item('iPhone 14 128GB', 2_400_000, false),
  item('Nintendo Switch 2 Mario', 2_300_000),
];

describe('Respi ve lo que hay aunque el cliente no diga el nombre', () => {
  it('«un celular para fotos» no coincide con ningún nombre, pero sí con el tipo', () => {
    expect(matchProducts(['busco un celular para fotos'], shop)).toEqual([]);
    expect(kindsAsked('busco un celular para fotos')).toEqual(['Celulares']);
    const picks = ofKind(shop, 'busco un celular para fotos').map((p) => p.name);
    expect(picks).toContain('Redmi Note 13 256GB');
    expect(picks.some((n) => n.startsWith('iPhone 16 Pro'))).toBe(true);
    expect(picks).not.toContain('Nintendo Switch 2 Mario');
    expect(picks).not.toContain('iPhone 14 128GB'); // agotado
  });
  it('el catálogo agrupa por tipo, sin repetir capacidades, con lo que pide primero', () => {
    const c = catalog(shop, 'tienen celulares?');
    expect(c[0]).toMatch(/^- Celulares: /);
    expect(c[0]).toContain('iPhone 16 Pro');
    expect(c[0]!.match(/iPhone 16 Pro/g)).toHaveLength(1);
    expect(c.join('\n')).not.toContain('iPhone 14');
    expect(c.join('\n')).toContain('Consolas: Nintendo Switch 2 Mario');
  });
  it('reconoce el tipo de cada producto', () => {
    expect(kindOf(item('Galaxy A55', 1))).toBe('Celulares');
    expect(kindOf(item('PS5 Slim', 1))).toBe('Consolas');
    expect(kindOf(item('Cargador 20W', 1, true, 'Accesorios'))).toBe('Accesorios');
  });
});

describe('Respi nunca dice que no hay un producto', () => {
  it('detecta las formas de decirlo', () => {
    for (const s of ['En nuestro inventario no tenemos iPhone', 'Ese modelo está agotado', 'No hay ese color', 'Lo siento, no lo manejamos', 'Ya no quedan', 'No está disponible por ahora', 'no contamos con ese equipo'])
      expect(DENIES.test(s), s).toBe(true);
  });
  it('no confunde frases normales', () => {
    for (const s of ['No hay problema, te ayudo', '¿No hay afán? Cuéntame para cuándo lo necesitas', 'Tenemos el iPhone 16 Pro disponible', 'No te preocupes'])
      expect(DENIES.test(s), s).toBe(false);
  });
});

describe('respeta la marca y muestra nombres limpios', () => {
  const real = [
    item("X'SONY-JUEGO GTA 6 PS5 (AZUL)", 350_000), item("C'MOTOROLA-MOTO G06 4/ (AZUL)", 600_000), item("C'xiaomi-REDMI 17 4/ (AZUL)", 700_000),
    item("C'SAMSUNG-GALAXY A16 4/128 (NEGRO)", 800_000), item("C'SAMSUNG-GALAXY S24 8/256 (GRIS)", 3_000_000),
  ];
  it('limpia los códigos del inventario', () => {
    expect(displayName("C'MOTOROLA-MOTO G06 4/ (AZUL)")).toBe('Motorola Moto G06 azul');
    expect(displayName("C'SAMSUNG-GALAXY S24 8/256 (GRIS)")).toBe('Samsung Galaxy S24 gris');
    expect(displayName('iPhone 16 Pro 256GB')).toBe('iPhone 16 Pro 256GB');
  });
  it('si pidió Samsung, solo ofrece Samsung, y nunca un juego para un celular', () => {
    const text = 'quiero un samsung\nFotos';
    expect(brandsAsked(text)).toEqual(['Samsung']);
    expect(kindsAsked('quiero un samsung')).toEqual(['Celulares']);
    expect(ofKind(real, text).map((p) => brandOf(p))).toEqual(['Samsung', 'Samsung']);
    expect(kindOf(real[0]!)).not.toBe('Celulares');
  });
  it('«vivo en Bogotá» no es la marca Vivo', () => {
    expect(brandsAsked('vivo en Bogotá y quiero un celular')).toEqual([]);
  });
});
