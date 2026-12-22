// Casos tomados de conversaciones de prueba en las que Respi no contestó lo que pidió el cliente. Precios y nombres inventados.
import { describe, expect, it } from 'vitest';
import { forCustomer, isUsed, kindOf, kindsAsked, quote, quoteProblem, withoutBattery, type Product } from '@/lib/inventory';
import { figures } from '@/lib/ai';
import { compose, faq, ignores, modelsIn, repeats, unknownModels, usedAsNew, wishOf, wishText, type Line } from '@/lib/wishes';

const row = (name: string, price: number, i: number): Product => ({ id: `p${i}`, name, category: '', price, otherPrices: '', available: true, stock: 2, details: '' });
const raw = ([
  ["C'APPLE-IPHONE 13 DE 128GB (AZUL - BAT 92%)", 1100000], ["C'APPLE-IPHONE 13 DE 128GB (NEGRO - BAT 90%)", 1100000],
  ["C'APPLE-IPHONE 14 PRO DE 128GB ESIM (DORADO - BAT 86%)", 1600000],
  ["C'APPLE-IPHONE 14 PRO MAX DE 256 ESIM (NEGRO - BAT 85%)", 2110000], ["C'APPLE-IPHONE 14 PRO MAX DE 256 ESIM (PURPURA - BAT 86%)", 2110000],
  ["C'APPLE-IPHONE 15 PRO DE 128GB ESIM (AZUL - BAT 85%)", 2010000], ["C'APPLE-IPHONE 16 PRO MAX DE 256GB ESIM (DESERT - BAT 88%)", 2910000],
  ["C'APPLE-IPHONE 17 DE 256GB SIM + ESIM (AZUL)", 3310000], ["C'APPLE-IPHONE 17 DE 256GB SIM + ESIM (VERDE)", 3310000],
  ["C'APPLE-IPHONE 18 PRO MAX DE 1TB ESIM (AZUL)", 7310000], ["C'APPLE-IPHONE 18 PRO MAX DE 1TB ESIM (NEGRO)", 7310000],
  ["C'APPLE-IPHONE DUO DE 1TB (NEGRO)", 10910000], ["C'APPLE-IPHONE DUO DE 512GB (BLANCO)", 9210000],
  ["C'MOTOROLA-MOTO G06 4/128GB (AZUL)", 480000], ["C'Samsung-A57 8/128GB (LILA)", 1210000], ["C'Samsung-GALAXY A07 4/128GB (NEGRO)", 520000], ["C'Samsung-GALAXY A07 6/128GB (VERDE)", 580000],
  ["C'samsung-S25 FE 8/128GB (NEGRO)", 1810000], ["C'Samsung-S25 ULTRA 12-512GB (NEGRO - BAT 95%)", 2810000], ["C'xiaomi-NOTE 17 5G 6/128GB (NEGRO)", 830000],
  ["T'Samsung-A11 8-128GB WIFI (GREY)", 550000], ["T'LENOVO-IDEA TAB 8/128GB CON LAPIZ Y TECLADO (GREY)", 950000], ["X'APPLE-IPAD AIR 11\" (M4) 128GB (SPACE GREY)", 2800000],
  ["X'MSI-PORTATIL CYBORG 15.6\"FHD RTX 5050 DDR 7, 16 DE RAM, 512 GB (PLATINIUM GRAY)", 4010000], ["X'DELL-DELL CORE i5 16/256GB WINDOWS 11 (GREY)", 1610000],
  ["X'Samsung-BUDS 4 (BLANCO)", 550000], ["X'Samsung-WATCH 9 40MM (CREMA)", 1100000], ["X'SONY-JUEGO GTA 6 PS5 (AZUL)", 390000], ["X'APPLE-CABLE TIPO C 2M (BLANCO)", 140000],
] as [string, number][]).map(([n, p], i) => row(n, p, i));
const stock = forCustomer(raw);
const c = (body: string): Line => ({ out: false, body });
const r = (body: string): Line => ({ out: true, body });
const names = (xs: Product[]) => xs.map((p) => p.name);
const say = (turns: Line[]) => { const w = wishOf(turns, stock); const last = turns.map((x) => x.out).lastIndexOf(true); return compose(w, { name: '', greet: null, fresh: turns.slice(last + 1).map((x) => x.body).join('\n') }); };

describe('el inventario como lo entiende el cliente', () => {
  it('quita códigos, une colores y baterías del mismo precio', () => {
    const pm = stock.find((p) => /14 Pro Max/.test(p.name))!;
    expect(pm.name).toBe('iPhone 14 Pro Max de 256GB eSIM');
    expect(pm.details).toContain('Colores: negro, púrpura.'); expect(pm.details).toContain('Salud de batería: entre 85 y 86.');
    expect(isUsed(pm)).toBe(true); expect(isUsed(stock.find((p) => /iPhone 17/.test(p.name))!)).toBe(false);
    expect(names(stock).join(' ')).not.toMatch(/[A-Z]'|BAT/);
    expect(stock.length).toBeLessThan(raw.length);
  });
  it('un nombre escrito a mano queda igual', () => { const p = row('iPhone 15 Pro 256GB', 1, 99); expect(forCustomer([p])).toEqual([p]); });
  it('no confunde audífonos, relojes, tabletas ni juegos con celulares', () => {
    const kind = (rx: RegExp) => kindOf(stock.find((p) => rx.test(p.name))!);
    expect([kind(/Buds/), kind(/Watch/), kind(/A11/), kind(/Idea Tab/), kind(/GTA/), kind(/Cable/), kind(/A57/), kind(/Cyborg/)]).toEqual(['Audio', 'Relojes', 'Tablets', 'Tablets', 'Accesorios', 'Accesorios', 'Celulares', 'Computadores']);
    expect(kindsAsked('quiero un reloj samsung')).toEqual(['Relojes']); expect(kindsAsked('quiero un samsung')).toEqual(['Celulares']);
  });
  it('el precio se puede dar sin recitar la batería ni la ficha completa', () => {
    const i = stock.findIndex((p) => /14 Pro Max/.test(p.name)), m = stock.findIndex((p) => /Cyborg/.test(p.name)), a = stock.findIndex((p) => /A07 4/.test(p.name));
    const list = [stock[i]!, stock[m]!, stock[a]!];
    expect(quoteProblem('El iPhone 14 Pro Max de 256 GB en negro está en [P1].', list, stock)).toBe(null);
    expect(quoteProblem('El portátil MSI Cyborg de 512 GB cuesta [P2].', list, stock)).toBe(null);
    // Hay dos A07 con distinta RAM y distinto precio: tiene que decir cuál.
    expect(quoteProblem('El Samsung Galaxy A07 de 128 GB cuesta [P3].', list, stock)).not.toBe(null);
    expect(quoteProblem('El Samsung Galaxy A07 4/128GB cuesta [P3].', list, stock)).toBe(null);
    expect(quote('cuesta [P1]', list)).toContain('2.110.000');
    expect(figures(withoutBattery('con batería al 85% y 86%')).size).toBe(0); expect(figures(withoutBattery('un 10% de descuento')).size).toBe(1);
  });
});

describe('entiende qué pidió', () => {
  it('18 Pro no es 18 Pro Max: lo dice con franqueza y la segunda vez pasa a una persona', () => {
    const first = wishOf([c('Estoy interesado en iPhone 18 pro lo tienes ?')], stock);
    expect(first.missing).toBe('iPhone 18 Pro'); expect(first.insists).toBe(false); expect(first.picks[0]!.name).toMatch(/18 Pro Max/);
    expect(wishText(first)).toMatch(/NO APARECE/);
    const t = [c('Estoy interesado en iPhone 18 pro lo tienes ?'), r('Tenemos el iPhone 18 Pro Max de 1 TB en azul por $7.310.000. ¿Cuál color prefieres?'), c('Estoy buscando es 18 pro')];
    expect(wishOf(t, stock).insists).toBe(true);
  });
  it('corrige la versión: «no 15 pro ni 14 pro», «no pro max»', () => {
    const t = [c('Para cotizar un 18 pro'), r('Tenemos iPhone 15 Pro y iPhone 14 Pro, ¿te interesa alguno?'), c('Te estoy preguntando 18 pro ? No 15 pro ni 14 pro')];
    expect(wishOf(t, stock).model!.label).toBe('iPhone 18 Pro'); expect(wishOf(t, stock).insists).toBe(true);
    const y = [c('Estoy en busca de un 14 pro 256 nuevo'), r('El iPhone 14 Pro Max de 256 GB está en negro y púrpura.'), c('Le estoy preguntando pro'), c('No pro Max')];
    expect(wishOf(y, stock).model!.label).toBe('iPhone 14 Pro de 256 GB'); expect(wishOf(y, stock).insists).toBe(true);
  });
  it('si acepta lo que se le ofreció, sigue con eso', () => {
    const t = [c('Para cotizar un 18 pro'), r('El iPhone 18 Pro te lo confirmo aparte; te muestro el iPhone 18 Pro Max de 1 TB en azul o negro.'), c('Azul que precio')];
    const w = wishOf(t, stock); expect(w.insists).toBe(false); expect(names(w.picks)).toEqual(['iPhone 18 Pro Max de 1TB eSIM']);
    expect(w.accepted).toBe(true); expect(say(t)).toContain('en azul por $7.310.000');
  });
  it('17 Pro de 256 no es el 17', () => {
    const w = wishOf([c('un celular 7 pro'), r('¿Para qué lo vas a usar?'), c('es 17 pro de 256')], stock);
    expect(w.missing).toBe('iPhone 17 Pro de 256 GB'); expect(w.insists).toBe(false); expect(w.picks[0]!.name).toBe('iPhone 17 de 256GB Sim + eSIM'.replace('Sim', 'SIM'));
  });
  it('pide otra capacidad: muestra algo que no se le había mostrado', () => {
    const w = wishOf([c('Un Iphone 18 pro max'), r('El iPhone 18 Pro Max de 1 TB en azul por $7.310.000.'), c('Quiero de 256gb')], stock);
    expect(w.missing).toBe('iPhone 18 Pro Max de 256 GB'); expect(w.insists).toBe(false); expect(w.picks[0]!.name).toMatch(/16 Pro Max de 256GB/);
  });
  it('pide rosado y le ofrecen azul: no lo ignora', () => {
    const t = [c('Iphone 18'), r('Tenemos el iPhone 18 Pro Max de 1 TB en azul y negro.'), c('quiero uno rosado')];
    const w = wishOf(t, stock); expect(w.missing).toMatch(/en rosado/); expect(w.insists).toBe(false);
    expect(wishOf([...t, r('Lo tengo en azul y negro, ¿te sirve?'), c('quiero uno ROSADO')], stock).insists).toBe(true);
    expect(wishOf([...t, r('Lo tengo en azul y negro, ¿te sirve?'), c('quiero en azul')], stock).missing).toBe('');
  });
  it('lo más nuevo de Apple, y el Duo', () => {
    const w = wishOf([c('necesito un iPhone el mas novedoso')], stock); expect(w.newest).toBe(true);
    expect(names(w.picks).join()).toMatch(/18 Pro Max/); expect(names(w.picks).join()).not.toMatch(/iPhone 17|iPhone 16/);
    const d = wishOf([c('necesito un iPhone el mas novedoso'), r('El iPhone 18 Pro Max de 1 TB.'), c('Tienes el Duo ?')], stock);
    expect(d.missing).toBe(''); expect(names(d.exact)).toHaveLength(2);
    expect(wishOf([c('quiero un iphone duo de 100 TB')], stock).missing).toBe('iPhone Duo de 100 TB');
  });
  it('respeta las marcas que no le gustan, la línea S y el presupuesto', () => {
    const t = [c('Necesito Un Equipo celular Rápido'), r('Te recomiendo el Xiaomi Note 17 5G.'), c('Quiero ver más opciones esa marca no me gusta ?'), r('¿Te interesan los Apple iPhone 13?'), c('No me gusta Apple'), r('¿Samsung?'), c('Si déjame ver opciones de Samsung'), r('Mira.'), c('Y algo mejor ?'), r('¿Cuál?'), c('En la línea S'), r('¿Presupuesto?'), c('Tengo 4 millones de presupuesto?')];
    const w = wishOf(t, stock);
    expect(w.refused.sort()).toEqual(['Apple', 'Xiaomi']); expect(w.brands).toEqual(['Samsung']); expect(w.budget).toBe(4000000);
    expect(names(w.picks)).toEqual(['Samsung S25 Ultra 12/512GB', 'Samsung S25 FE 8/128GB']); expect(say(t)).toMatch(/^Con tu presupuesto te recomiendo estas opciones:\n\n• Samsung S25 Ultra/);
  });
  it('un celular Samsung nunca es un reloj ni unos audífonos', () => {
    const w = wishOf([c('Estoy buscando un Samsung'), r('¿Qué modelo?'), c('Quiero es un celular'), c('Cuál me recomiendas?')], stock);
    expect(w.picks.length).toBeGreaterThan(1); expect(w.picks.every((p) => kindOf(p) === 'Celulares' && /Samsung/.test(p.name))).toBe(true);
  });
  it('PC gamer más económico con presupuesto: dice que se pasa y da lo que alcanza', () => {
    const t = [c('Necesito un pc gamer'), r('El MSI Cyborg por $4.010.000.'), c('Más económica'), r('¿Cuál es tu presupuesto?'), c('3 millones')];
    const w = wishOf(t, stock); expect(w.over).toBe(true); expect(names(w.picks).join()).toMatch(/Cyborg.*Dell/);
    const cheap = [...t.slice(0, 3)]; expect(say(cheap)).toMatch(/Dell/); expect(say(cheap)).not.toMatch(/presupuesto\./);
    expect(say([c('Necesito un pc gamer'), r('El MSI por $4.010.000 y el Dell por $1.610.000.'), c('Más económica')])).toMatch(/^La opción más económica que te puedo mostrar es el Dell/);
    expect(say(t)).toMatch(/se pasa un poco de tu presupuesto\. Dentro de tu presupuesto te puedo mostrar el Dell/);
  });
  it('un servidor para 80 usuarios no es un celular', () => {
    const w = wishOf([c('Estoy buscando un Samsung'), r('¿Fotos?'), c('Quisiera cotizar un servidor'), r('¿Para qué?'), c('Tengo una compañía donde operamos 80 Usuarios')], stock);
    expect(say([c('Quisiera cotizar un servidor')])).toMatch(/Para qué lo van a usar/); expect(w.outside).toBe('servidor'); expect(w.company).toBe(true); expect(w.picks).toEqual([]);
  });
  it('«cables de acero» no es pedir un accesorio, y responde por todo lo que nombró', () => {
    const w = wishOf([c('estoy buscando una tablet para el trabajo'), r('¿Para qué trabajo?'), c('para la planificación de cables de acero')], stock);
    expect(w.kinds).toEqual(['Tablets']);
    const two = wishOf([c('Hola quiero un iphone duo de 100 TB'), c('Y QUIERO EL PLAY STATION 6')], stock);
    expect(two.also).toEqual(['iPhone Duo de 100 TB: NO APARECE tal cual', 'PlayStation 6: NO APARECE tal cual']); expect(wishText(two)).toContain('respóndele por todos');
    expect(say([c('quiero un iphone duo de 100 TB y el play station 6')])).toMatch(/^Sobre el iPhone Duo de 100 TB y el PlayStation 6, te los confirmo aparte/);
  });
  it('S26 no está: muestra el S25, y si agrega la capacidad lo confirma una persona', () => {
    const first = wishOf([c('Hola quiero un samsung s26')], stock); expect(first.picks[0]!.name).toMatch(/S25/);
    expect(wishOf([c('Hola quiero un samsung s26'), r('Sobre el Samsung S26, te lo confirmo aparte. Te muestro el Samsung S25 FE.'), c('De 256gb')], stock).insists).toBe(true);
  });
  it('reconoce «S25» sin la marca, varios equipos a la vez y el que el cliente ya tiene', () => {
    expect(wishOf([c('buenas, precio del s25 fe')], stock).picks[0]!.name).toMatch(/S25 FE/);
    const two = wishOf([c('tienen el iphone 17 y el 18 pro max?')], stock); expect(two.picks.some((p) => /17/.test(p.name)) && two.picks.some((p) => /18 Pro Max/.test(p.name))).toBe(true);
    expect(wishOf([c('tengo un iphone 11 y quiero cambiarlo por el 17')], stock).model?.num).toBe('17');
    expect(wishOf([c('audífonos para el iphone')], stock).picks.every((p) => !/iPhone/.test(p.name))).toBe(true);
    expect(wishOf([c('Pasto a las 10')], stock).model).toBeNull();
  });
  it('con el equipo claro, responde color, garantía y descuento sin volver a preguntar cuál', () => {
    const ask = (q: string) => say([c('iphone 17'), r('Te puedo ofrecer el iPhone 17 de 256GB.'), c(q)]);
    expect(ask('qué color tiene?')).toMatch(/^El iPhone 17.* está en azul/); expect(ask('me das descuento?')).toMatch(/iPhone 17.*está en .*¿Cuánto tenías pensado invertir\?/);
    expect(wishOf([c('el 18 pro y el iphone 17, precio')], stock).also).toHaveLength(2);
  });
  it('dirección, horario y pagos salen de los datos del negocio', () => {
    const b = 'DATOS DEL NEGOCIO:\nDirección: Calle 1 #2-3, Bogotá.\nHorario de la tienda: lunes a sábado, de 9:00 a. m. a 7:00 p. m. El horario de domingos lo confirma un asesor.\nFormas de pago: Nequi y tarjetas. Efectivo solo en la tienda.';
    expect(faq('¿dónde quedan?', b)).toBe('Estamos en Calle 1 #2-3, Bogotá. Atendemos lunes a sábado, de 9:00 a. m. a 7:00 p. m. ¿Te gustaría venir a ver algún equipo en especial?');
    expect(faq('qué medios de pago reciben', b)).toContain('Recibimos Nequi y tarjetas.'); expect(faq('¿hacen envíos?', b)).toBe(''); expect(faq('dónde quedan', '')).toBe('');
  });
  it('precio y confianza: atiende la duda sin afirmar datos', () => {
    expect(say([c('quiero un samsung'), r('El A57 por $1.210.000.'), c('está muy caro')])).toMatch(/presupuesto tienes en mente/);
    expect(say([c('me da miedo comprar por whatsapp, son confiables?')])).toMatch(/normal tener esa duda/);
    expect(say([c('tienen el play station 6?')])).toMatch(/^Sobre el PlayStation 6, te lo confirmo aparte/);
  });
  it('un pedido sin producto no inventa nada', () => {
    expect(say([c('¿dónde quedan?')])).toBe(''); expect(say([c('quiero un samsung, ¿hacen envíos?')])).toBe('');
  });
});

describe('controles de lo que escribe la IA', () => {
  it('rechaza modelos que no están', () => {
    expect(unknownModels('Mira estos: Samsung Galaxy A55 5G 8/256GB en azul.', stock, 'opciones de Samsung')).toEqual(['Samsung A55 de 256 GB']);
    expect(unknownModels('El iPhone 17 Pro de 256 GB sí lo tenemos disponible.', stock, 'es 17 pro de 256')).toHaveLength(1);
    expect(unknownModels('Claro, el iPhone 14 Pro de 256 GB también está disponible en negro.', stock, 'le pregunto 14 pro de 256')).toHaveLength(1);
    expect(unknownModels('El iPhone 18 Pro te lo confirmo aparte. Te puedo mostrar el iPhone 18 Pro Max de 1 TB.', stock, 'iphone 18 pro')).toEqual([]);
    expect(unknownModels('Te recomiendo el Samsung S25 Ultra de 512 GB o el Moto G06.', stock, '')).toEqual([]);
  });
  it('nunca llama nuevo a un equipo con uso', () => {
    const w = wishOf([c('iphone 14 pro max de 256')], stock);
    expect(usedAsNew('Sí, son equipos nuevos.', w, stock)).toBe(true); expect(usedAsNew('No es nuevo: tiene uso y está verificado.', w, stock)).toBe(false);
  });
  it('detecta cuando no responde: pregunta qué busca o devuelve la frase', () => {
    const w = wishOf([c('necesito un iPhone el mas novedoso')], stock);
    expect(ignores('Hola, buenas tardes. Cuéntame, ¿qué estás buscando o en qué te puedo colaborar?', w, 'necesito un iPhone')).toBe(true);
    expect(ignores('Hola, buenas tardes. Quisiera cotizar un servidor', wishOf([c('Quisiera cotizar un servidor')], stock), 'Quisiera cotizar un servidor')).toBe(true);
    expect(ignores('Cuéntame, ¿qué estás buscando?', wishOf([c('hola')], stock), 'hola')).toBe(false);
  });
  it('detecta el mensaje repetido', () => {
    const b = 'Sí, tenemos el iPhone 18 Pro Max de 1 TB. Están disponibles en azul y en negro por el mismo precio. ¿Cuál color prefieres?';
    expect(repeats(`Hola Ana. ${b}`, [b])).toBe(true); expect(repeats('El iPhone 18 Pro te lo confirmo aparte. ¿Te sirve el Pro Max mientras tanto?', [b])).toBe(false);
  });
  it('lee los modelos con su versión y capacidad', () => {
    expect(modelsIn('iPhone 14 Pro Max de 256 GB, Galaxy S25 Ultra y play station 6').map((m) => m.label)).toEqual(['iPhone 14 Pro Max de 256 GB', 'Samsung S25 Ultra', 'PlayStation 6']);
  });
});
