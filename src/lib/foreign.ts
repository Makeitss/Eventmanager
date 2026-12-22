// Lo que no tiene NADA que ver con una tienda de tecnología (comida, ropa, carros, mascotas…). Es distinto de un equipo que solo
// falta en el inventario: ese se asesora y su precio lo confirma una persona (needsPrice en wishes.ts). Solo aquí Respi dice
// «no manejamos eso», y la frase la escribe siempre el código. Ante la duda no es ajeno.
import { brandsAsked, kindsAsked } from './inventory';
import { CATEGORIES, TOPICS } from './foreign-words';
import { modelsIn } from './wishes';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** De la más larga a la más corta: «casa de campo» antes que «casa». */
const LIST = [...new Set(Object.values(CATEGORIES).join(' ').split(/\s+/).map(plain).filter(Boolean))].sort((a, b) => b.length - a.length);
const THINGS = LIST.map((w) => w.replace(/_/g, '\\s+')).join('|');
const THING = `(?:${THINGS})(?:e?s)?`;
const LEAD = '(?:y\\s+|o\\s+|tambien\\s+|ademas\\s+)*(?:un|una|unos|unas|el|la|los|las|algun|alguna|dos|tres|cuatro|algo\\s+de|un\\s+par\\s+de|una\\s+docena\\s+de|un\\s+kilo\\s+de|una\\s+libra\\s+de|una\\s+botella\\s+de|un\\s+vaso\\s+de|buen|buena|rica|rico|mas)?\\s*(?:buen|buena|rica|rico|gran|nueva|nuevo)?\\s*';
// «Estoy buscando adoptar un perro», «me ayudas a conseguir…»: entre lo que quiere y la cosa puede ir otra acción.
// Estudiar medicina, vender ropa o grabar a su perro es para qué lo quiere, no lo que pide.
const DOING = '(?:(?:a\\s+|para\\s+)?(?!(?:estudi|trabaj|grab|jug|ver\\b|us|vend|le|llev|guard|tom|mont|administr|manej|public|promocion|mostr)[a-z]*\\s)[a-z]{2,}(?:ar|er|ir)(?:me|lo|la|te)?\\s+)?(?:a\\s+(?=un|una|mi\\b))?';
const VERB = `(?:quiero|quisiera|queria|querria|busco|buscando|necesito|necesitamos|requiero|deseo|venden|vendes|vende|vendan|tienen|tienes|tiene|tendras|tendran|hay|dame|deme|denme|regalame|me\\s+(?:das|da|dan|vendes|venden|vende|traes|traen|mandas|mandan|regalas|regalan|consigues|consiguen|ayudas?|ayudan|recomiendas?|recomiendan|prestas|prestan)|recomiendame|recomiendenme|manejan|manejas|ofrecen|ofreces|alquilan|alquilas|arriendan|arriendas|compran|compro|comprar|comprarme|adoptar|adopto|alquilar|arrendar|arriendo|contratar|adquirir|encontrar|encuentro|consigo|conseguir|conocer|vendo(?=\\s+(?:un|una)\\b)|pedir|pido|cotizar|cotizame|cuanto\\s+(?:vale|valen|cuesta|cuestan|sale|salen|cobran\\s+por)|precio\\s+(?:de|del)|antojo\\s+de|ganas\\s+de|hambre\\s+de|comer|comerme|tomarme|interesad[oa]\\s+en|me\\s+interesa|sabes?\\s+de|saben\\s+de|conoces?|prestame|prestan|donde\\s+(?:venden|hay|queda\\s+un|consigo|encuentro|compro))\\s+${DOING}`;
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
const TECH = /\b(?:gamer|gaming|inteligentes?|smart|electric[oa]s?|electronic[oa]s?|digital(?:es)?|bluetooth|inalambric[oa]s?|usb|wifi|led|rgb|control remoto|robot|app|aplicacion|software|programa|licencia|internet|camaras?|televisor(?:es)?|tv|tele|monitor(?:es)?|pantallas?|teclados?|mouse|impresoras?|tinta|toner|dron(?:es)?|drones?|servidor(?:es)?|routers?|modem|disco|ssd|memoria|sim|esim|chip|baterias?|power ?bank|proyector(?:es)?|microfonos?|audio|videojuegos?|juegos?|computo|tecnologia|repar\w*|arregl\w*|soporte|gafas|lentes|3d)\b/;

// ---------- Errores de escritura: «coprar una hamburgesa» ----------
const KNOWN = new Set([...LIST, ...LIST.flatMap((w) => w.split('_'))]);
const PLAIN_THINGS = LIST.filter((w) => /^[a-z]{6,}$/.test(w));
/** Palabras de la tienda: si lo mal escrito se parece tanto a una de estas, es de la tienda («selular», «parlate»). */
const STORE = 'celular telefono tableta portatil computador computadora audifono audifonos cargador teclado monitor pantalla consola camara televisor impresora parlante bateria memoria estuche protector adaptador microfono control samsung motorola xiaomi huawei iphone macbook lenovo playstation nintendo proyector servidor antena router licencia garantia credito factura descuento precio modelo equipo accesorio repuesto reparacion vidrio holder soporte cables mouse tablet laptop color colores bocina diadema pencil manos libres'.split(' ');
const ACTIONS = ['comprar', 'quiero', 'quisiera', 'necesito', 'buscando', 'venden', 'tienen', 'tienes'];
/** Palabras correctas que se parecen a una de las de arriba: no se tocan. */
const REAL = new Set('compra compras correo correos carrera quieres quiere necesita necesitas vende vendes tiene camaras camara camioneros pantalla pantallas cargar cargas consola manual medida medidas bodegas fiestas maletin mascara postal postales parte partes portatil celular celulares'.split(' '));
/** Cuántas letras hay que cambiar para pasar de una a otra; deja de contar al pasar de `max`. */
export function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))); row = next; }
  return row[b.length]!;
}
const spell = (line: string) => line.replace(/\bkiero\b/g, 'quiero').replace(/[a-z]{5,}/g, (w) => {
  if (REAL.has(w) || TECH.test(w) || kindsAsked(w).length) return w;
  const one = w.replace(/s$/, '');
  if (KNOWN.has(w) || KNOWN.has(one) || KNOWN.has(w.replace(/es$/, '')) || ACTIONS.includes(w)) return w;
  // «Perritos», «gatica», «casita».
  const small = /^([a-z]{3,})(?:it|ic|cit)([oa])$/.exec(one); if (small) for (const end of [small[2]!, '', 'e']) if (KNOWN.has(small[1]! + end)) return small[1]! + end;
  let best = '', near = 3;
  for (const x of [...ACTIONS, ...PLAIN_THINGS]) { const max = x.length >= 9 ? 2 : 1, d = distance(one, x, max); if (d <= max && d < near) { near = d; best = x; } }
  return best && !STORE.some((x) => distance(one, x, near) <= near) ? best : w;
});
/** Temas que no son de la tienda ni de comprar nada: un chiste, una tarea, el partido de anoche. */
const TOPIC = new RegExp(`\\b(?:${TOPICS.join('|')})\\b`);

const isTech = (t: string) => TECH.test(t) || kindsAsked(t).length > 0 || modelsIn(t).length > 0;
interface Found { /** Lo que pidió, en sus palabras. */ thing: string; /** No pide un producto: es un tema ajeno. */ topic?: boolean; /** También pidió algo de tecnología en el mismo mensaje. */ mixed: boolean }
/** Lo que pidió y no tiene nada que ver con la tienda, o null. `ours`: lo último que le escribimos. */
/** Un vehículo («moto g» o «moto edge» son celulares). */
const VEHICLE = /\b(?:carros?|camionetas?|moto(?!\s+(?:g|e|x|edge|razr)\d*\b)s?|motocicletas?|camion(?:es)?|buses|bus|busetas?|vehiculos?|automovil(?:es)?|captiva|duster|logan|sandero|stepway|twingo|kwid|corolla|hilux|fortuner|yaris|vitara|picanto|sportage|tucson|creta|aveo|cherokee|wrangler|nmax|chevrolet|renault|toyota|nissan|hyundai|kia|ford|mazda|suzuki|volkswagen|jeep|yamaha|bajaj|akt)\b/g;
/** Una pieza o un arreglo del vehículo. */
const PART = /\b(?:repuestos?|respuestos?|piezas?|partes?|exh?ostos?|escapes?|mofles?|silenciador|amortiguador(?:es)?|frenos?|radiador|embrague|clutch|caja de cambios|bomper|parachoques|farolas?|stops?|parabrisas|retrovisor(?:es)?|rines?|llantas?|neumaticos?|aceite|filtros?|bujias?|correas?|motor|culata|carburador|alternador|tapiceria|polarizado|latoneria|pintura|kit de arrastre|guardabarros|manubrio|mantenimiento|revision tecnomecanica|tecnomecanica|soat)\b/g;
/** Tecnología para el vehículo: sí es de la tienda. */
const CAR_TECH = /\b(?:cargador(?:es)?|soportes?|holder|gps|camaras?|dashcam|radio|pantallas?|parlantes?|android auto|carplay|bluetooth|adaptador(?:es)?|cables?|celular(?:es)?|tablets?|transmisor|usb|alarma|rastreador|localizador)\b/;

export function foreignIn(fresh: string, ours = ''): Found | null {
  const lines = plain(fresh).split('\n').map(spell);
  for (const line of lines) {
    // «Un repuesto para la camioneta», «pastillas de freno para la moto»: piezas o arreglos de un vehículo no son de la tienda.
    if (line.match(VEHICLE) && line.match(PART) && !CAR_TECH.test(line)) return { thing: 'repuestos de vehículo', mixed: isTech(lines.join('\n').replace(VEHICLE, ' ').replace(PART, ' ')) };
    const topic = TOPIC.exec(line);
    if (topic) return { thing: topic[0], topic: true, mixed: isTech(lines.join('\n').replace(topic[0], ' ')) };
    const m = WANTED.exec(line) ?? ((ABOUT_HIM.test(plain(ours)) || (/\bpara que\b/.test(plain(ours)) && !/\bbusca(?:s|ndo)\b/.test(plain(ours)))) ? null : BARE.exec(line)), bike = m ? null : BIKE.exec(line);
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
/** Palabras de la tienda, de comprar o de conversar con ella: si aparece alguna, el mensaje puede ser de aquí. */
const OURS = /\b(?:gps|rastreador\w*|dashcam|equipos?|productos?|precios?|cotiz\w*|compr[ae]\w*|pedidos?|envi\w*|domicilios?|garantias?|facturas?|tienda|local|sede|direccion|ubica\w*|horarios?|abren|abierto|cierran|atienden|asesor\w*|pag(?:o|ar|ue|os)|transfer\w*|nequi|daviplata|addi|cuotas?|credito|financ\w*|descuentos?|rebaja|promocion\w*|color(?:es)?|modelos?|referencias?|es[eo]s?|esa|esas|est[eao]s?|aquel|primer\w*|segund\w*|pulgadas?|azul|negr[oa]|blanc[oa]|verde|rosad[oa]|gris|dorad[oa]|morad[oa]|roj[oa]|servicio tecnico|tecnic\w*|alexa|drones?|drone|gigas?|gb|capacidad|nuev[oa]s?|usad[oa]s?|segunda|original(?:es)?|sellad[oa]s?|disponib\w*|stock|catalogo|inventario|accesorios?|repuestos?|cambio|parte de pago|vacantes?|trabaj\w*|empleo|hoja de vida|proveedor\w*|mayor(?:ista)?|distribu\w*|alianza|persona|humano|ayuda|informacion|info|gracias|hola|buen[oa]s?|fotos?|videos?|jugar|estudi\w*|universidad|oficina|negocio|empresa|diario|regalo|excel|word|office|redes|netflix|cuanto|cual|opciones?|interesa|economic\w*|barat\w*|car[oa]s?|presupuesto|millon\w*|mil)\b/;
const ASKS = new RegExp(`\\b${VERB}`);
/**
 * No se reconoce como tecnología ni como tema de la tienda, y tampoco está en la lista de lo ajeno. No se niega ni se
 * anota como pedido: se le aclara qué es ALVAGARA y se le pregunta. `before`: lo que escribió antes el cliente.
 */
export function unsure(fresh: string, before: string[] = []): boolean {
  const own = (s: string) => { const t = plain(s).split('\n').map(spell).join('\n'); return isTech(t) || OURS.test(t) || brandsAsked(t).length > 0 || t.split(/[^a-z]+/).some((x) => x.length >= 5 && STORE.some((w) => distance(x, w, 1) <= 1)); };
  if (!/[a-z]{3,}/.test(plain(fresh)) || own(fresh)) return false;
  return ASKS.test(`${plain(fresh)} `) || (plain(fresh).split(/\s+/).length >= 3 && !before.some(own));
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
