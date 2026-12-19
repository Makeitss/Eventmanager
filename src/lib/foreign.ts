// Lo que no tiene NADA que ver con una tienda de tecnología (comida, ropa, carros, mascotas…). Es distinto de un equipo que solo
// falta en el inventario: ese se asesora y su precio lo confirma una persona (needsPrice en wishes.ts). Solo aquí Respi dice
// «no manejamos eso», y la frase la escribe siempre el código. Ante la duda no es ajeno.
import { kindsAsked } from './inventory';
import { modelsIn } from './wishes';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = (s: string) => s.trim().split(/\s+/).map((w) => w.replace(/_/g, '\\s+')).join('|');
/** Cosas ajenas, en singular; el plural se reconoce solo. «_» es un espacio. Sin palabras que también son de tecnología (manzana, ratón, tinta, escritorio…). */
const THINGS = words(`
  hamburguesa pizza perro_caliente salchipapa papas_fritas empanada arepa pollo carne pescado arroz sopa almuerzo desayuno cena comida domicilio_de_comida sushi taco burrito sandwich ensalada fruta verdura huevo leche queso pan torta pastel postre helado galleta chocolate dulce cafe tinto jugo gaseosa agua cerveza vino aguardiente ron whisky licor cigarrillo mercado
  ropa camisa camiseta pantalon jean falda vestido blusa chaqueta saco buzo sudadera uniforme medias calzones boxers brasier zapato tenis zapatilla sandalia bota tacones gorra sombrero correa bolso cartera maleta joya anillo collar arete pulsera_de_oro cadena_de_oro
  carro automovil camioneta camion motocicleta bicicleta cicla llanta gasolina repuesto_de_carro
  casa apartamento lote finca arriendo habitacion bodega
  perrito perro gato cachorro mascota pajaro caballo vaca concentrado_para_perro comida_para_perro
  medicamento medicina pastilla acetaminofen ibuprofeno jarabe vacuna crema perfume loción locion maquillaje labial shampoo champu jabon desodorante peluca
  mueble sofa colchon cama silla mesa armario closet cortina cobija almohada olla sarten vajilla licuadora_de_mano escoba cemento ladrillo pintura madera martillo taladro
  flor rosas ramo_de_flores peluche muneca juguete balon pelota guitarra piano tambor libro cuaderno lapicero
  tiquete_aereo pasaje vuelo hotel hospedaje boleta taxi prestamo_de_dinero plata_prestada corte_de_pelo masaje manicure
  marihuana droga cocaina arma pistola municion`);
const THING = `(?:${THINGS})(?:e?s)?`;
const LEAD = '(?:y\\s+|o\\s+|tambien\\s+|ademas\\s+)*(?:un|una|unos|unas|el|la|los|las|algun|alguna|dos|tres|cuatro|algo\\s+de|un\\s+par\\s+de|una\\s+docena\\s+de|un\\s+kilo\\s+de|una\\s+libra\\s+de|una\\s+botella\\s+de|un\\s+vaso\\s+de|buen|buena|rica|rico|mas)?\\s*(?:buen|buena|rica|rico|gran|nueva|nuevo)?\\s*';
const VERB = '(?:quiero|quisiera|queria|busco|buscando|necesito|venden|vendes|vende|tienen|tienes|tiene|hay|dame|deme|regalame|me\\s+(?:das|da|dan|vendes|venden|vende|traes|traen|mandas|mandan)|manejan|manejas|comprar|comprarme|pedir|pido|conseguir|cotizar|cuanto\\s+(?:vale|valen|cuesta|cuestan|sale|salen)|precio\\s+de|antojo\\s+de|comer|comerme|tomarme)\\s+';
const WANTED = new RegExp(`\\b${VERB}${LEAD}(${THING})(?![a-z0-9])`);
/** «Una moto» es una motocicleta; «un moto g» es un celular. */
const BIKE = new RegExp(`\\b(?:${VERB}(?:una|la|unas|las)\\s+motos?|motos?\\s+(?:usada|electrica|de\\s+segunda|de\\s+alto\\s+cilindraje)|motocicletas?)\\b(?!\\s*(?:g|e|x|z|edge|razr|one|\\d))`);
/** El mensaje es solo la cosa: «hamburguesa», «y una pizza porfa». */
const BARE = new RegExp(`^\\W*(?:hola\\W+|buenas\\W+)?${LEAD}(${THING})(?:\\s+(?:por\\s*fa(?:vor)?|porfis|ya|grande|pequena|doble|triple|con\\s+\\w+|de\\s+\\w+|triple\\s+carne|doble\\s+carne))*\\W*$`);
/** «Una hamburguesa y cuánto vale el iPhone 17»: empieza por lo ajeno y sigue con un equipo. */
const FIRST = new RegExp(`^\\W*${LEAD}(${THING})\\s*(?:,|\\by\\b)`);
/** Le preguntamos por su negocio o por el uso: «ropa» ahí es una respuesta, no un pedido. */
const ABOUT_HIM = /\b(?:vendes|negocio|dedicas|trabajas|usar|usas|fotos|grabas|regalo|para quien)\b/;
/** Tecnología, aunque no esté en el inventario ni en la lista de tipos de producto. */
const TECH = /\b(?:gamer|gaming|inteligentes?|smart|electric[oa]s?|electronic[oa]s?|digital(?:es)?|bluetooth|inalambric[oa]s?|usb|wifi|led|rgb|control remoto|robot|app|aplicacion|software|programa|licencia|internet|camaras?|televisor(?:es)?|tv|tele|monitor(?:es)?|pantallas?|teclados?|mouse|impresoras?|tinta|toner|dron(?:es)?|drones|servidor(?:es)?|routers?|modem|disco|ssd|memoria|sim|esim|chip|baterias?|power ?bank|proyector(?:es)?|microfonos?|audio|videojuegos?|juegos?|computo|tecnologia|repar\w*|arregl\w*|soporte|gafas|lentes|3d)\b/;

// ---------- Errores de escritura: «coprar una hamburgesa» ----------
const PLAIN_THINGS = THINGS.split('|').filter((w) => /^[a-z]{6,}$/.test(w));
const ACTIONS = ['comprar', 'quiero', 'quisiera', 'necesito', 'buscando', 'venden', 'tienen', 'tienes'];
/** Palabras correctas que se parecen a una de las de arriba: no se tocan. */
const REAL = new Set('compra compras correo correos carrera quieres quiere necesita necesitas vende vendes tiene camaras camara camioneros pantalla pantallas cargar cargas consola manual medida medidas bodegas fiestas maletin mascara postal postales parte partes portatil celular celulares'.split(' '));
/** Cuántas letras hay que cambiar para pasar de una a otra; deja de contar al pasar de `max`. */
function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))); row = next; }
  return row[b.length]!;
}
const spell = (line: string) => line.replace(/\bkiero\b/g, 'quiero').replace(/[a-z]{5,}/g, (w) => {
  if (REAL.has(w) || TECH.test(w) || kindsAsked(w).length) return w;
  const one = w.replace(/s$/, ''), words_ = [...ACTIONS, ...PLAIN_THINGS];
  if (words_.some((x) => x === w || x === one || `${x}es` === w)) return w;
  return words_.find((x) => distance(one, x, x.length >= 9 ? 2 : 1) <= (x.length >= 9 ? 2 : 1)) ?? w;
});
/** Temas que no son de la tienda ni de comprar nada: un chiste, una tarea, el partido de anoche. */
const TOPIC = /\b(?:cuenta(?:me)?|dime|hazme|escribe(?:me)?|inventa(?:te)?)\s+(?:un|una|otro|otra)\s+(?:chiste|poema|cuento|cancion|adivinanza|historia|carta)\b|\breceta\s+(?:de|para)\b|\bhoroscopo\b|\bquien\s+(?:gano|juega|es el presidente)\b|\bcapital\s+de\b|\b(?:haz|hazme|ayudame con|resuelve(?:me)?)\s+(?:la|mi|una|esta)\s+tarea\b|\bque\s+(?:clima|tiempo)\s+hace\b|\bnumeros?\s+de\s+la\s+loteria\b|\b(?:tienes|tienen)\s+novi[oa]\b/;

const isTech = (t: string) => TECH.test(t) || kindsAsked(t).length > 0 || modelsIn(t).length > 0;
interface Found { /** Lo que pidió, en sus palabras. */ thing: string; /** No pide un producto: es un tema ajeno. */ topic?: boolean; /** También pidió algo de tecnología en el mismo mensaje. */ mixed: boolean }
/** Lo que pidió y no tiene nada que ver con la tienda, o null. `ours`: lo último que le escribimos. */
export function foreignIn(fresh: string, ours = ''): Found | null {
  const lines = plain(fresh).split('\n').map(spell);
  for (const line of lines) {
    const topic = TOPIC.exec(line);
    if (topic) return { thing: topic[0], topic: true, mixed: isTech(lines.join('\n').replace(topic[0], ' ')) };
    const m = WANTED.exec(line) ?? (ABOUT_HIM.test(plain(ours)) ? null : BARE.exec(line)), bike = m ? null : BIKE.exec(line);
    const first = m ?? bike ? null : FIRST.exec(line);
    const hit = m ?? bike ?? first; if (!hit) continue;
    const thing = ((m ?? first)?.[1] ?? 'moto').trim();
    // «Silla gamer», «reloj de mesa»: lo que sigue o acompaña a la palabra lo vuelve de tecnología.
    const after = line.slice(hit.index + hit[0].length).split(/[,.;]|\by\b/)[0]!.trim().split(/\s+/).slice(0, 3).join(' ');
    if (TECH.test(after)) continue;
    const rest = lines.map((l) => (l === line ? l.replace(hit[0], ' ') : l)).join('\n');
    const mixed = isTech(rest); if (first && !mixed) continue;
    return { thing, mixed };
  }
  return null;
}
/** Lo que la IA dice que es ajeno solo vale si el cliente lo escribió y no suena a tecnología. */
export function acceptForeign(thing: string, fresh: string): boolean {
  const t = plain(fresh), key = (plain(thing).match(/[a-z]{4,}/g) ?? []).sort((a, b) => b.length - a.length)[0];
  return !!key && t.includes(key.slice(0, Math.max(4, key.length - 2))) && !isTech(t) && !isTech(plain(thing));
}

/** Lo dice con amabilidad y vuelve a la tienda. `talking`: ya hablaban de un equipo. `sent`: lo que ya se le envió, para no repetirse. `topic`: no pidió un producto. */
export function foreignReply(o: { name: string; greet: string | null; talking: boolean; sent: string[]; topic?: boolean }): string {
  const hello = o.greet ? `Hola${o.name ? `, ${o.name}` : ''}, ${o.greet}. Te comunicas con ALVAGARA. ` : '', what = o.topic ? 'ese tipo de temas' : 'ese tipo de productos';
  const options = [
    `${hello}Disculpa, creo que hay una confusión. ALVAGARA es una empresa de tecnología y no nos enfocamos en ${what}: lo nuestro son los celulares, tablets, computadores, consolas y accesorios. ${o.talking ? '¿Seguimos con el equipo que estabas mirando?' : '¿Te puedo ayudar con alguno de esos?'}`,
    `Te entiendo, pero eso no tiene que ver con lo que hacemos en ALVAGARA: somos una tienda de tecnología. Si necesitas un celular, un computador o un accesorio, con gusto te asesoro. ¿Buscas alguno?`,
    `Por aquí solo te puedo ayudar con tecnología; no nos enfocamos en ${what}. Cuando necesites un equipo, me escribes y lo miramos. ¿Te ayudo con algo de eso?`,
  ];
  return options.find((x) => !o.sent.some((s) => s.includes(x))) ?? options[2]!;
}
/** Pidió las dos cosas: se le contesta por el equipo y se aclara lo otro. */
export const MIXED = 'Lo otro que mencionas no lo manejamos: en ALVAGARA solo vendemos tecnología.';
