// Lo que no tiene nada que ver con la tienda, frente a un equipo que solo falta en el inventario.
import { describe, expect, it } from 'vitest';
import { acceptForeign, foreignIn, foreignReply } from '@/lib/foreign';

describe('productos que no tienen nada que ver con la tienda', () => {
  it.each(['quiero una hamburguesa triple carne', 'Hamburguesa', 'y una pizza porfa', 'venden ropa?', 'cuánto vale una camisa', 'busco un apartamento', 'quiero comprar una moto', 'tienen comida para perros?', 'necesito unos zapatos', 'hola\nquiero un almuerzo', 'dame dos cervezas', 'me vendes un perro?', 'venden perfumes', 'quiero un carro', 'tienen medicamentos?', 'necesito un sofá'])('«%s» es ajeno', (t) => {
    expect(foreignIn(t, 'Hola, ¿qué producto estás buscando y para qué lo necesitas?')).toMatchObject({ mixed: false });
  });
  it.each([
    // Equipos que pueden no estar en el inventario.
    'quiero un samsung s26', 'iphone 18 pro', 'tienen el play station 6?', 'busco un dron', 'necesito un servidor', 'venden televisores?', 'tienen impresoras', 'quiero un monitor', 'busco una cámara profesional', 'un huawei', 'quiero una nevera',
    // Suenan parecido.
    'quiero una silla gamer', 'un moto g06', 'quiero un moto edge', 'busco un reloj', 'necesito un cargador de carro', 'un celular resistente al agua', 'quiero una casa inteligente', 'quiero un carro a control remoto',
    // Hablan de su vida o de su negocio, no piden eso.
    'es para mi restaurante de hamburguesas', 'necesito un celular para mi negocio de ropa', 'vendo ropa por instagram', 'estoy en el carro, ya te escribo', 'es para tomarle fotos a mi perro', 'hola', 'está muy caro', 'lo quiero rosado', 'sirve para leer libros?', 'a qué casa lo envían', 'llego a la casa y te escribo', 'me da miedo comprar por whatsapp',
  ])('«%s» no es ajeno', (t) => expect(foreignIn(t, '')).toBeNull());
  it('una respuesta sobre su negocio no es un pedido', () => {
    expect(foreignIn('ropa', '¿Qué vendes? Así te digo qué cámara te conviene')).toBeNull(); expect(foreignIn('ropa', '¿Qué estás buscando?')).not.toBeNull();
  });
  it('si también pide un equipo, lo marca', () => expect(foreignIn('quiero una hamburguesa y un iphone 17')).toEqual({ thing: 'hamburguesa', mixed: true }));
  it('lo que dice la IA se comprueba con lo que escribió', () => {
    expect(acceptForeign('una tabla de surf', 'tienen tablas de surf?')).toBe(true); expect(acceptForeign('comida', 'tienen el s26?')).toBe(false); expect(acceptForeign('silla gamer', 'busco una silla gamer')).toBe(false); expect(acceptForeign('', 'hola')).toBe(false);
  });
  it('lo dice con amabilidad, sin repetirse', () => {
    const sent: string[] = []; for (let i = 0; i < 3; i++) sent.push(foreignReply({ name: 'Ana', greet: null, talking: false, sent }));
    expect(sent[0]).toMatch(/^En ALVAGARA no manejamos ese tipo de productos: somos una tienda de tecnología/); expect(new Set(sent).size).toBe(3);
    expect(foreignReply({ name: '', greet: 'buenas tardes', talking: true, sent: [] })).toMatch(/^Hola, buenas tardes\..*¿Seguimos con el equipo/);
  });
});
