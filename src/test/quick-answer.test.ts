// Las respuestas rápidas de los documentos del dueño: qué pregunta recibe cuál, y qué mensajes NUNCA deben recibir una.
import { describe, expect, it } from 'vitest';
import { quickReply, readable, unitsOf } from '@/lib/quick-answer';
import { quickBody, quickOf, QUICK_REPLIES } from '@/lib/quick-replies';
import { signalOf } from '@/lib/handoff';

const c = (body: string) => ({ out: false, body }), r = (body: string) => ({ out: true, body });
const BUSINESS = 'Dirección: Ak 15 #77-05, Local 170, Bogotá.\nCrédito: Addi, Bancolombia y Vanti, sujeto a aprobación.\nGarantía: 12 meses en equipos nuevos.';
/** Un chat ya empezado: así el saludo no entra en juego. */
const talk = [c('hola'), r('Hola, ¿qué equipo buscas?')];
const at = (fresh: string, o: { product?: string; before?: { out: boolean; body: string }[]; business?: string; night?: boolean } = {}) =>
  quickReply({ fresh, turns: [...(o.before ?? talk), c(fresh)], business: o.business ?? BUSINESS, ...(o.product ? { product: o.product } : {}), ...(o.night ? { night: true } : {}) });

const DETAL: Record<string, string[]> = {
  '/ubicacion': ['tienen punto fisico?', 'tienen tienda física', 'donde quedan', 'dónde están ubicados?', 'cual es la direccion', 'me regalas la dirección porfa', 'donde los encuentro', 'en que centro comercial estan', 'tienen local en bogota?', 'son solo virtuales?', 'hola buenas tardes, dónde se ubican', 'ubicacion porfavor', 'direcion?', 'donde estan ubicaods', 'como llego a la tienda', 'son tienda virtual o tienen local', 'en qué ciudad están?'],
  '/confianza': ['cómo sé que no es una estafa?', 'como se que no me van a robar', 'son confiables?', 'es seguro comprar con ustedes?', 'me da miedo comprar por internet', 'no será una estafa?', 'cómo sé que son reales', 'esto es seguro?', 'la verdad me da desconfianza comprar asi', 'puedo confiar en ustedes?', 'ya me estafaron una vez, como se que son reales', 'es una pagina confiable?', 'son serios?', 'que me garantiza que no es estafa', 'es estafa?'],
  '/contraentrega': ['tienen pago contraentrega?', 'manejan contra entrega', 'hacen contraentrega', 'puedo pagar al recibir?', 'pago cuando me llegue?', 'se puede pagar cuando lo reciba', 'pago contra-entrega?', 'contraentrga?', 'puedo pagar en casa'],
  '/original': ['son originales?', 'los equipos son originales', 'es original?', 'son 100% originales?', 'son replica?', 'son réplicas o originales', 'no son copia cierto?', 'los celulares son originales o AAA', 'originales?', 'es 1.1?', 'son orijinales?', 'son clones?'],
  '/estado': ['son nuevos o usados?', 'los equipos son nuevos?', 'son usados?', 'son de segunda?', 'están sellados?', 'son nuevos o de exhibición', 'en qué estado están los equipos', 'son reacondicionados?', 'vienen sellados o son de segunda', 'qué estado tienen los celulares'],
  '/componentes': ['tienen piezas cambiadas?', 'tiene partes cambiadas', 'la pantalla es original?', 'han sido reparados?', 'tienen algo cambiado?', 'los equipos han sido destapados?', 'la batería es original o cambiada', 'las piezas son originales?', 'tiene la pantalla cambiada?'],
  '/bateria': ['qué porcentaje de batería tienen?', 'como estan de bateria', 'la batería en cuánto está?', 'qué condición de batería tienen', 'cuánta batería tienen los equipos', 'porcentaje de la bateria?', 'salud de batería?', 'cómo vienen las baterías', 'la bateria al 100?'],
  '/garantia': ['tienen garantía?', 'dan garantia', 'qué garantía tienen', 'garantia?', 'cuánto tiempo de garantía dan', 'los equipos tienen garantía?', 'y la garantia', 'grantia tienen?', 'cuantos meses de garantia'],
  '/precio': ['está muy caro', 'uy carísimo', 'muy costoso', 'está caro', 'no me alcanza', 'se me sale del presupuesto', 'es mucha plata', 'caro', 'eso está muy alto', 'que caros'],
  '/descuento': ['tienen rebaja?', 'me hace un descuento?', 'tienen promociones', 'cuál es el último precio', 'tienen ofertas?', 'me pueden mejorar el precio?', 'hay descuento', 'una rebajita?', 'es negociable?', 'desceunto?', 'algun descuento por pago de contado'],
  '/comparacion': ['en otra tienda está más barato', 'en otro lado me sale más económico', 'lo vi más barato en mercado libre', 'en alkosto está más barato', 'lo consigo más barato en otra parte', 'en otra página está en menos', 'en unilago lo tienen mas barato'],
  '/credito': ['tienen crédito?', 'manejan financiación?', 'venden a cuotas', 'se puede a crédito?', 'puedo pagar en cuotas?', 'financian?', 'opciones de credito', 'lo puedo sacar financiado', 'tienen creditos'],
  '/requisitos': ['qué requisitos necesito para el crédito?', 'requisitos para financiacion', 'que piden para el credito', 'qué documentos necesito para el crédito', 'que papeles piden para financiar'],
  '/pagos': ['qué medios de pago reciben?', 'formas de pago?', 'métodos de pago', 'cómo puedo pagar?', 'que medios de pago manejan', 'cuales son las formas de pago'],
  '/decision': ['lo voy a pensar', 'déjame pensarlo', 'lo pienso y te aviso', 'tengo que consultarlo', 'te aviso', 'voy a pensarlo, gracias', 'despues te escribo', 'dejame lo consulto con mi esposa'],
};
const MAYOR: Record<string, string[]> = {
  '/minimomayorista': ['desde cuántas unidades es al por mayor?', 'cuál es el mínimo?', 'cantidad mínima?', 'a partir de cuantas es precio mayorista', 'cuantos equipos toca llevar'],
  '/unidadmayorista': ['puedo comprar una sola unidad?', 'y si solo llevo 2 unidades', 'venden al detal?', 'solo una'],
  '/negociomayorista': ['tengo que tener un negocio?', 'necesito tener rut?', 'puedo comprar como persona natural', 'no tengo tienda, puedo comprar?', 'piden camara de comercio?'],
  '/referenciasmayorista': ['puedo combinar referencias?', 'pueden ser surtidos?', 'pueden ser diferentes modelos', 'puedo mezclar marcas?'],
  '/inventariomayorista': ['tienen disponibilidad inmediata?', 'tienen stock?', 'manejan entrega inmediata', 'hay disponibles?'],
  '/listamayorista': ['me envían la lista de precios?', 'tienen catálogo', 'me regalas el listado', 'qué referencias manejan', 'precios de distribuidor?'],
  '/preciomayorista': ['está muy caro', 'uy muy costoso'],
  '/comparacionmayorista': ['otro proveedor me da mejor precio', 'mi otro distribuidor lo tiene mas barato', 'la competencia me los deja mas baratos'],
  '/distribuidormayorista': ['son importadores?', 'son distribuidores directos?', 'ustedes importan?'],
  '/ubicacionmayorista': ['tienen punto físico?', 'donde quedan'],
  '/contraentregamayorista': ['manejan contraentrega?'],
  '/estadomayorista': ['son nuevos o de exhibición?', 'son usados?'],
  '/garantiamayorista': ['tienen garantía?', 'que garantia dan'],
};
const wholesale = [c('hola, soy mayorista'), r('Hola, ¿en qué te ayudo?')];

describe('venta al detal: cada pregunta recibe la respuesta del documento', () => {
  for (const [shortcut, list] of Object.entries(DETAL)) it.each(list)(`${shortcut}: «%s»`, (t) => expect(at(t)).toMatchObject({ shortcuts: [shortcut], person: null }));
  it('el texto sale tal cual', () => {
    for (const [shortcut, list] of Object.entries(DETAL)) expect(at(list[0]!)!.reply).toBe(quickBody(shortcut));
  });
});
describe('venta al por mayor', () => {
  for (const [shortcut, list] of Object.entries(MAYOR)) it.each(list)(`${shortcut}: «%s»`, (t) => expect(at(t, { before: wholesale })).toMatchObject({ shortcuts: [shortcut], reply: quickBody(shortcut), person: null }));
  it.each(['Mayorista', 'Hola, compro tecnología para revender y quiero conocer los precios mayoristas.', 'hola soy distribuidor', 'precios al por mayor'])('«%s» recibe el saludo de mayoristas', (t) => expect(at(t, { before: [] })?.shortcuts).toEqual(['/saludomayorista']));
  it.each(['necesito 5 iphone 17 pro', 'me cotizas 2 iphone 17 y 1 samsung s25', '10 unidades de redmi 14', 'tienen descuento si llevo mas de cinco?', 'esos son los precios finales?', 'cual es el ultimo precio'])('«%s» lo cotiza o autoriza una persona', (t) => expect(at(t, { before: wholesale })?.person).toBe('mayorista'));
  it('lo que el documento de mayoristas no trae lo contesta el de detal', () => expect(at('tienen credito?', { before: wholesale })?.shortcuts).toEqual(['/credito']));
  it('una sola unidad para su negocio no es una compra al por mayor', () => { expect(at('necesito un celular para mi negocio')).toBeNull(); expect(at('quiero un portatil para la tienda')).toBeNull(); });
  it('cuenta los equipos, no el número del modelo', () => { expect(unitsOf(readable('iphone 17 samsung s25'))).toBe(0); expect(unitsOf(readable('2 iphone 17 y 1 samsung'))).toBe(3); expect(unitsOf(readable('tres ipads'))).toBe(3); });
});
describe('saludo', () => {
  it.each(['hola', 'Hola buenas tardes', 'buenos días', '¡Hola! Quiero más información', 'Hello! Can I get more info on this?', '¡Hola! Estoy interesado en comprar un equipo y quiero conocer sus precios.', 'buenas, me interesa'])('«%s» recibe la bienvenida', (t) => expect(at(t, { before: [] })?.reply).toBe(quickBody('/saludo')));
  it.each(['hola, busco un iphone 15', 'buenas tienen xiaomi', 'hola tienen ipad?', 'hola quiero un portatil', 'hola quiero un celular', 'no se nada de celulares'])('«%s» ya dijo qué busca: no se le pregunta otra vez', (t) => expect(at(t, { before: [] })).toBeNull());
  it('no vuelve a saludar en un chat empezado', () => expect(at('hola')).toBeNull());
});
describe('no contesta lo que no le preguntaron', () => {
  it.each([
    // Piden un producto, un precio o un dato concreto.
    'cuanto vale el iphone 15', 'tienen el s25 ultra?', 'quiero un cargador original', 'busco un cable original para iphone', 'cuanto dura la bateria del iphone 15', 'cual tiene mejor bateria', 'quiero uno que no sea tan caro', 'algo mas barato', 'el mas caro que tengas', 'cual es mas caro', 'que diferencia hay entre el 15 y el 16', 'quiero uno nuevo', 'busco un celular usado', 'me recomiendas uno con buena bateria', 'la pantalla es amoled?', 'de cuantas pulgadas es la pantalla',
    // Ya es cliente o reclama.
    'mi celular tiene garantia y se dañó', 'quiero hacer valer la garantia', 'la garantia cubre humedad?', 'cuanto vale cambiar la pantalla', 'arreglan pantallas?', 'me cambiaron la bateria y sigue mal',
    // Horario, envíos y otros.
    'a que hora abren', 'estan abiertos hoy?', 'hacen envios a cali?', 'cual es el horario', 'mi direccion es calle 80', 'reciben mi celular en parte de pago?', 'reciben nequi?', 'reciben tarjeta de credito', 'estoy reportado en datacredito', 'cuanto quedan las cuotas', 'cual es la cuota inicial', 'te doy 3.500.000', 'factura electronica', 'gracias', 'si', 'el azul', 'ese me gusta', 'y en negro?', 'ok perfecto',
    // Pide dos cosas y una no es de estas: no se contesta solo la mitad.
    'tienen garantía y hacen envios a cali?', 'son originales y a que hora abren', 'tienen credito y reciben mi celular en parte de pago', 'dan garantia y factura?', 'nuevo o usado qué es mejor', 'cual me recomiendas, son originales?',
    // Dice algo más: lo contesta el resto de Respi.
    'hola estoy buscando un celular para mi mama que le gusta tomar fotos y ver videos y quisiera saber si tienen garantia y que me recomienda para ella',
  ])('«%s»', (t) => expect(at(t)).toBeNull());
  it('una acusación o un reclamo no es una duda de confianza', () => {
    for (const t of ['esto es una estafa', 'son unos ladrones', 'ustedes me robaron', 'son unos estafadores']) { expect(signalOf(t)).toBe('estafa'); expect(at(t)).toBeNull(); }
    for (const t of DETAL['/confianza']!) expect(signalOf(t)).not.toBe('estafa');
  });
});
describe('con lo que ya se sabe', () => {
  it('no vuelve a preguntar qué equipo le interesa', () => {
    expect(at('tiene garantia?', { product: 'iPhone 17 de 256GB' })!.reply).toBe('¡Por supuesto! Nuestros equipos cuentan con garantía. 12 meses en equipos nuevos.');
    expect(at('tiene garantia?', { product: 'iPhone 17 de 256GB', business: '' })!.reply).toBe('¡Por supuesto! Nuestros equipos cuentan con garantía. Te confirmamos el tiempo y las condiciones del iPhone 17 de 256GB.');
    expect(at('tienen credito?', { product: 'iPhone 17' })!.reply).toMatch(/Addi, Bancolombia y Vanti\. ¿Quieres que revisemos la financiación para el iPhone 17\?$/);
  });
  it('habla del equipo en el que ya quedaron', () => expect(at('una rebajita?', { product: 'MacBook Air 15 pulgadas' })!.reply).toMatch(/mejorar el precio del MacBook Air 15 pulgadas\.$/));
  it('si el dueño cambia la dirección en sus datos, no sale la del documento', () => { for (const t of ['donde quedan?', 'como se que no es una estafa?']) expect(at(t, { business: 'Dirección: Calle 100 #10-20, Bogotá.' })).toBeNull(); });
  it('si es nuevo o cómo está su batería lo contesta el inventario', () => {
    const ask = (fresh: string, exact: { used: boolean; battery: string }) => quickReply({ fresh, turns: [...talk, c(fresh)], product: 'iPhone 15 Pro', exact });
    expect(ask('que porcentaje de bateria tiene', { used: true, battery: '88%' })!.reply).toBe('El iPhone 15 Pro es un equipo usado, no sellado, y su salud de batería está en 88%. Puedes venir a revisarlo antes de comprar.');
    expect(ask('es nuevo?', { used: true, battery: 'entre 85% y 90%' })!.reply).toMatch(/usado, no sellado.*está entre 85% y 90%/); expect(ask('es nuevo?', { used: false, battery: '' })).toBeNull();
  });
  it('si dice en cuánto lo vio en otra tienda, sigue una persona', () => expect(at('en alkosto a 1.700.000', { before: [...talk, c('en otra tienda esta mas barato'), r(quickBody('/comparacion'))] })).toMatchObject({ person: 'competencia' }));
  it('de crédito solo nombra lo que está en los datos del negocio', () => {
    expect(at('tienen credito?', { business: 'Crédito: Vanti Listo.' })!.reply).toBe('¡Claro que sí! Contamos con opciones de financiación a través de Vanti. Cuéntanos qué equipo deseas adquirir y te asesoramos.');
    expect(at('tienen credito?', { business: '' })!.reply).toBe('¡Claro que sí! Contamos con opciones de financiación. Cuéntanos qué equipo deseas adquirir y te asesoramos.');
  });
  it('dos preguntas en un mensaje reciben las dos respuestas', () => {
    const x = at('son originales y tienen garantia?')!; expect(x.shortcuts).toEqual(['/original', '/garantia']); expect(x.reply).toMatch(/100 % originales.*cuentan con garantía/);
    expect(at('es seguro? donde quedan ubicados')!.shortcuts).toEqual(['/confianza']);
  });
  it('no repite: si ofreció consultar y el cliente acepta o insiste, sigue una persona', () => {
    const said = [...talk, c('tienen rebaja?'), r(quickBody('/descuento'))];
    expect(at('si por favor', { before: said })).toMatchObject({ person: 'descuento' }); expect(at('pero hazme un descuento', { before: said })).toMatchObject({ person: 'descuento' });
    expect(at('y garantia?', { before: [...talk, c('garantia?'), r(quickBody('/garantia'))] })).toBeNull();
  });
  it('de noche no habla de precios, descuentos ni crédito', () => { for (const t of ['tienen rebaja?', 'tienen credito?', 'formas de pago?']) expect(at(t, { night: true })).toBeNull(); expect(at('son originales?', { night: true })!.shortcuts).toEqual(['/original']); });
});
describe('el catálogo de respuestas', () => {
  it('trae las 44 de los documentos, con atajos únicos', () => { expect(QUICK_REPLIES).toHaveLength(44); expect(new Set(QUICK_REPLIES.map((q) => q.shortcut)).size).toBe(44); expect(quickBody('/minimomayorista ')).toMatch(/desde tres unidades/); expect(quickBody('/nada')).toBe(''); });
  it('los seguimientos y la recompra nunca salen solos', () => { for (const q of QUICK_REPLIES.filter((x) => /seguimiento|recompra/.test(x.shortcut))) expect(q.when).toBeUndefined(); });
  it('las que consultan algo tienen a quién pasar el chat', () => expect(quickOf('/descuento')!.yes).toBe('descuento'));
});
