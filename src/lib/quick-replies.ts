// Respuestas rápidas de ALVAGARA para venta al por mayor (documento del dueño, dic. 2026), con su atajo.
// El equipo las inserta en la bandeja escribiendo «/» o con el botón; Respi usa las de atención (auto) sin gastar la IA.
// `handoff`: lo decide una persona (descuento, obsequio o mejor precio): Respi pasa el chat en vez de responder.
// Los seguimientos (group 'Recuperación' y 'Fidelización') solo los manda una persona: Respi nunca escribe primero.
export interface QuickReply { shortcut: string; title: string; group: string; body: string; when?: RegExp; handoff?: boolean }

export const QUICK_REPLIES: QuickReply[] = [
  { shortcut: '/saludo', title: 'Saludo general', group: 'General', body: '¡Hola! Gracias por contactar a ALVAGARA. ¿En qué producto estás interesado?' },
  { shortcut: '/saludomayorista', title: 'Saludo inicial', group: 'Atención inicial', body: '¡Hola! Bienvenido a ALVAGARA. Manejamos precios de distribuidor desde tres unidades. Cuéntanos, ¿qué referencias y cantidades estás interesado en cotizar?' },
  { shortcut: '/minimomayorista', title: '¿Desde cuántas unidades es al por mayor?', group: 'Clasificación del pedido', body: 'Nuestros precios de distribuidor aplican desde tres unidades. Cuéntanos qué referencias necesitas y te ayudamos con tu cotización.', when: /\b(?:desde|a partir de) cuant|\bminimo\b|\bcuantas unidades\b|\bcantidad minima\b/ },
  { shortcut: '/unidadmayorista', title: '¿Puedo comprar una sola unidad?', group: 'Clasificación del pedido', body: '¡Claro que sí! También manejamos ventas al detal. Sin embargo, los precios de distribuidor aplican únicamente para compras desde tres unidades.', when: /\b(?:una sola|solo una|solo un|un solo|una unidad|1 unidad|dos unidades|2 unidades|al detal|por unidad)\b/ },
  { shortcut: '/negociomayorista', title: '¿Debo tener un negocio?', group: 'Clasificación del pedido', body: 'No necesitas tener un establecimiento comercial. Puedes acceder a nuestros precios de distribuidor comprando desde tres unidades.', when: /\b(?:tener|tengo que tener|necesito|toca tener|piden)\b.{0,20}\b(?:negocio|tienda|local|empresa|establecimiento|rut|camara de comercio)\b|\bsin (?:negocio|tienda|local|rut)\b|\bpersona natural\b/ },
  { shortcut: '/referenciasmayorista', title: '¿Puedo combinar referencias?', group: 'Producto e inventario', body: 'Cuéntanos qué referencias y cantidades necesitas. Revisaremos si podemos armar tu pedido con diferentes modelos y aplicar el precio de distribuidor.', when: /\b(?:combinar|mezclar|surtid[oa]|surtir)\b|\b(?:diferentes|distintas|varias) referencias\b|\bvarios modelos\b/ },
  { shortcut: '/inventariomayorista', title: '¿Tienen disponibilidad inmediata?', group: 'Producto e inventario', body: 'Indícanos las referencias y cantidades que necesitas para confirmar nuestro inventario y preparar tu cotización.', when: /\bdisponib\w*|\binventario\b|\bstock\b|\bentrega inmediata\b|\bde inmediato\b|\bpara ya\b/ },
  { shortcut: '/listamayorista', title: '¿Me envían una lista de precios?', group: 'Producto e inventario', body: '¡Por supuesto! Cuéntanos qué línea de productos estás interesado en comercializar para compartirte las referencias y precios disponibles.', when: /\blista\b|\bcatalogo\b|\bportafolio\b|\bque (?:manejan|referencias|productos)\b/ },
  { shortcut: '/descuentomayorista', title: '¿Más de cinco unidades tienen descuento?', group: 'Precio y negociación', body: 'Nuestros precios de distribuidor ya son muy competitivos, por lo que no manejamos descuentos adicionales. Sin embargo, podemos consultar la posibilidad de obsequiarte un case y un vidrio para tu celular.', when: /\bdescuent\w*|\brebaj\w*|\bsi llevo (?:mas|varios|varias)\b/, handoff: true },
  { shortcut: '/preciofinalmayorista', title: '¿Estos son los precios finales?', group: 'Precio y negociación', body: 'Sí, estos son nuestros precios de distribuidor. Sin embargo, permítenos revisar las referencias y cantidades para consultar si podemos ofrecerte un mejor precio.', when: /\bprecios? finale?s?\b|\bes (?:el )?ultimo\b|\bmejor(?:ar)? (?:el )?precio\b|\bnegociable\b/, handoff: true },
  { shortcut: '/preciomayorista', title: 'Está muy caro', group: 'Precio y negociación', body: 'Entendemos que buscas una buena rentabilidad. Nuestros equipos cuentan con componentes originales, garantía y excelentes condiciones, lo que te permite ofrecer mayor respaldo a tus clientes.', when: /\b(?:caro|caros|costoso|elevado|muy alto)\b/ },
  { shortcut: '/comparacionmayorista', title: 'Otro proveedor tiene mejores precios', group: 'Precio y negociación', body: 'Entendemos que quieras comparar. Te recomendamos verificar el estado, la originalidad y la garantía de los equipos. Podemos revisar nuestra oferta según las referencias que necesitas.', when: /\botro proveedor\b|\botra tienda\b|\ben otro lado\b|\bcompetencia\b|\bmas barato en\b|\bme lo dejan en\b|\bconsigo mas barato\b/ },
  { shortcut: '/distribuidormayorista', title: '¿Son importadores o distribuidores?', group: 'Confianza y seguridad', body: 'Somos importadores y distribuidores de tecnología. Manejamos precios competitivos para comerciantes y clientes mayoristas.', when: /\bimportador\w*|\bson distribuidor\w*|\bson (?:mayoristas|fabricantes)\b/ },
  { shortcut: '/ubicacionmayorista', title: '¿Tienen punto físico?', group: 'Confianza y seguridad', body: '¡Claro que sí! Estamos ubicados en Bogotá, en el Centro Comercial de Alta Tecnología, carrera 15 #77-05, local 170. Puedes visitarnos y conocer nuestros equipos.' },
  { shortcut: '/contraentregamayorista', title: '¿Manejan pago contraentrega?', group: 'Confianza y seguridad', body: 'No manejamos pago contraentrega, pero contamos con un punto físico donde puedes revisar los equipos y realizar tu compra con tranquilidad.', when: /\bcontra ?entrega\b|\bpag\w* al recibir\b/ },
  { shortcut: '/estadomayorista', title: '¿Son nuevos o de exhibición?', group: 'Producto y garantía', body: 'Manejamos equipos nuevos y de exhibición en muy buen estado. Cuéntanos qué tipo de equipos comercializas y te compartimos las opciones disponibles.', when: /\bnuevos o\b|\bexhibicion\b|\busados\b|\bestado de los\b|\bson nuevos\b/ },
  { shortcut: '/garantiamayorista', title: '¿Los equipos tienen garantía?', group: 'Producto y garantía', body: '¡Claro que sí! Nuestros equipos cuentan con garantía. Te confirmaremos el tiempo y las condiciones correspondientes a cada referencia.', when: /\bgarantia\b/ },
  { shortcut: '/seguimiento1mayorista', title: 'No respondió al saludo inicial', group: 'Recuperación de clientes', body: '¡Hola! Seguimos atentos a tu solicitud. Cuéntanos qué referencias y cantidades necesitas para preparar tu cotización mayorista.' },
  { shortcut: '/seguimientocotizacionmayorista', title: 'Recibió la cotización y no respondió', group: 'Recuperación de clientes', body: '¡Hola! ¿Pudiste revisar nuestra cotización de distribuidor? Estamos atentos para ayudarte con tu próximo pedido.' },
  { shortcut: '/seguimientoproveedormayorista', title: 'Está comparando proveedores', group: 'Recuperación de clientes', body: '¡Hola! Queríamos saber si ya pudiste revisar nuestras opciones. Nos encantaría convertirnos en tu aliado comercial.' },
  { shortcut: '/seguimiento24mayorista', title: 'Seguimiento a las 24 horas', group: 'Recuperación de clientes', body: '¡Hola! ¿Sigues interesado en adquirir tus equipos al por mayor? Estamos disponibles para revisar las referencias que necesitas y ayudarte con tu pedido.' },
  { shortcut: '/recompramayorista', title: 'Recompra de clientes existentes', group: 'Fidelización y cierre', body: '¡Hola! Esperamos que te haya ido muy bien con tu último pedido. ¿Necesitas renovar tu inventario? Estamos atentos para cotizarte.' },
  { shortcut: '/seguimientofinalmayorista', title: 'Último seguimiento comercial', group: 'Fidelización y cierre', body: 'Gracias por considerar a ALVAGARA como tu proveedor de tecnología. Estamos disponibles cuando necesites realizar tu próximo pedido.' },
];

/** El texto de un atajo escrito tal cual («/saludomayorista»), o vacío. */
export const quickBody = (text: string) => QUICK_REPLIES.find((q) => q.shortcut === text.trim().toLowerCase())?.body ?? '';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Habla de comprar al por mayor. */
export const WHOLESALE = /\bmayoris\w*|\bal por mayor\b|\bpor mayor\b|\bdistribuidor\w*|\bdistribuir\b|\brevend\w*|\breventa\b|\bpara (?:mi|el|la) (?:tienda|negocio|local|almacen)\b|\btienda virtual\b|\b(?:[3-9]|\d{2,}) (?:unidades|equipos|celulares)\b|\bvarias unidades\b/;
/** Ya dijo qué y cuántos: el pedido está listo para cotizar. */
const ORDER = /\b(?:[1-9]\d*|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte)\s+(?:unidades\s+(?:de|del)\s+|x\s*)?(?:iphone|samsung|galaxy|xiaomi|redmi|poco|motorola|moto|ipad|tablet|airpods|macbook|pixel|honor|oppo|vivo|realme|huawei|jbl)\b|\b(?:iphone|galaxy|redmi|ipad)\b[^.\n]{0,30}\bx\s*\d+\b/;
const BODIES = new Set(QUICK_REPLIES.map((q) => plain(q.body)));

/**
 * Respuesta de mayorista para lo que el cliente acaba de escribir, si el chat es de venta al por mayor.
 * `handoff`: ya dio referencias y cantidades, o pide descuento o mejor precio: lo atiende una persona.
 */
export function wholesale(fresh: string, before: { out: boolean; body: string }[]): { reply: string; handoff: boolean } | null {
  const t = plain(fresh);
  const ours = before.filter((x) => x.out).map((x) => plain(x.body));
  const context = WHOLESALE.test(t) || before.some((x) => !x.out && WHOLESALE.test(plain(x.body))) || ours.some((x) => BODIES.has(x) || /precios? de distribuidor/.test(x));
  if (!context) return null;
  const pick = QUICK_REPLIES.find((q) => q.when?.test(t));
  // Ya dijo qué y cuántos, o pide algo que autoriza una persona: la cotización la prepara el equipo.
  if (ORDER.test(t) || pick?.handoff) return { reply: '', handoff: true };
  const reply = pick?.body ?? (ours.length ? '' : QUICK_REPLIES[1]!.body);
  return reply && !ours.includes(plain(reply)) ? { reply, handoff: false } : null;
}
