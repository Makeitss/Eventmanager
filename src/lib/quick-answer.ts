// Cuándo contesta Respi con una respuesta rápida del dueño (quick-replies.ts), sin gastar la IA.
// Una respuesta solo sale si el mensaje pide justo eso y casi no dice nada más: ante la duda contesta el resto de Respi,
// nunca una respuesta que no viene al caso.
import { distance } from './foreign';
import type { CaseKey } from './handoff';
import { GUARANTEE, quickOf, QUICK_REPLIES, type QuickReply } from './quick-replies';

const by = (shortcut: string) => quickOf(shortcut)!;

// ---------- Leer el mensaje ----------
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Palabras que deciden una respuesta: una letra de más, de menos o cambiada no puede hacer que no se reconozca. */
const VOCAB = 'garantia garantias descuento descuentos rebaja ubicados ubicacion direccion credito creditos original originales contraentrega confiable confiables seguros bateria baterias porcentaje requisitos requisito exhibicion mayorista mayoristas distribuidor distribuidores unidades unidad proveedor catalogo financiacion financian cuotas minimo negocio referencias referencia disponibilidad disponible inventario importadores inmediata tienda usados usadas nuevos nuevas sellados cambiadas cambiados reparados componentes piezas medios efectivo transferencia tarjeta barato costoso pensarlo pensar fisico estafa replica replicas revender combinar documentos presupuesto promocion'.split(' ');
const KNOWN = new Set([...VOCAB, 'garantiza', 'garantizan', 'revendo', 'originalidad']);
const letters = (s: string) => [...s].sort().join('');
export function readable(text: string): string {
  return plain(text).replace(/([a-z])\1{2,}/g, '$1').replace(/\b(?:q|k|qe|ke)\b/g, 'que').replace(/\b(?:xq|pq|porq)\b/g, 'por que').replace(/\bx\b/g, 'por').replace(/\bd\b/g, 'de').replace(/\b(?:tmb|tbn)\b/g, 'tambien').replace(/\b(?:dnd|donden)\b/g, 'donde')
    .replace(/[a-z]{6,}/g, (w) => (KNOWN.has(w) ? w : VOCAB.find((v) => Math.abs(v.length - w.length) <= 1 && v[0] === w[0] && (distance(w, v, 1) <= 1 || (v.length === w.length && letters(v) === letters(w)))) ?? w))
    .replace(/[^a-z0-9%$.:?\n ]+/g, ' ').replace(/[ \n]+/g, ' ').trim();
}

/** Palabras que acompañan cualquier pregunta sin cambiar lo que pide. */
const FILLER = new Set('hola holi buenas buenos buen buena dias dia tardes tarde noches noche como estas esta estan estoy estamos que tal muy saludos y e o u a al de del la el los las lo le les un una unos unas en con por para si no me mi se su sus te tu tus yo ustedes usted ud uds vos es son sea sean ser era seria esos esas ese esa esto estos estas eso alguno alguna algun algo todo todos toda todas ya aun pero porque pues entonces tambien mas menos disculpa disculpe perdon pregunta preguntar duda consulta una quiero quisiera queria necesito saber conocer gustaria puede pueden puedes podria podrian podemos hay tienen tiene tienes tener manejan maneja manejas ofrecen dan da dar hacen hacer reciben aceptan equipo equipos celular celulares telefono telefonos producto productos aparato aparatos marca amigo amiga senor senora senorita gracias ok listo vale dale bueno bien favor porfa porfavor porfis solo aqui alli ahi internet pagina online linea virtual venden vende vender compra comprar compro cual cuales cuando cuanto cuanta donde quien ver verdad cierto real mismo misma tan mucho mucha poco cada uno ustedes informacion info nada mejor antes despues ahora hoy momento'.split(' '));
/** Un saludo o «quiero más información», sin decir qué busca. Incluye el texto de los anuncios. */
const OPENERS = new Set('hola holi buenas buenos buen buena dias dia tardes tarde noches noche como estas esta estan que tal muy saludos un una mas de en el la los las sus con por favor porfa porfavor me mi le les dan das dar puede pueden puedes podrian podria quiero quisiera queria necesito gustaria saber conocer tener estoy estamos interesado interesada interesa precios precio info informacion comprar comprarles equipo equipos algo producto productos ayuda ayudar asesoria asesorar asesoren gracias senor senora amigo amiga hello hi hey can get more on this'.split(' '));
const words = (s: string) => s.match(/[a-z0-9]{2,}/g) ?? [];

/** Habla de comprar al por mayor. «Un celular para mi negocio» es una sola unidad: no lo es. */
export const WHOLESALE = /\bmayoris\w*|\b(?:al )?por mayor\b|\bdistribuidor\w*|\bdistribuir\b|\brevend\w*|\breventa\b|\bcomercializar\b|\b(?:mi|tengo (?:una )?) ?tienda virtual\b|\b(?:[3-9]|\d{2,}) (?:unidades|equipos|celulares|telefonos)\b|\bvari[oa]s unidades\b|\bpor cantidad\b|\bpara (?:surtir )?(?:mi|la|el) (?:tienda|almacen|local|negocio)\b/;
const ONE_FOR_WORK = /\b(?:un|una|el|la) (?:solo |sola |buen |buena )?[a-z]+(?: [a-z0-9]+){0,3} para (?:mi|la|el) (?:tienda|almacen|local|negocio)\b/;
const NUMBER: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20, treinta: 30, cincuenta: 50 };
const ITEM = '(?:iphones?|samsung|galaxy|xiaomi|redmi|poco|motorola|moto|ipads?|tablets?|airpods|macbooks?|pixel|honor|oppo|vivo|realme|huawei|jbl|portatiles|consolas?|audifonos|relojes|parlantes)';
const COUNTED = new RegExp(`(?<!\\b(?:iphones?|galaxy|redmi|note|poco|moto|ipads?|pixel|pro|max|air) )\\b(\\d{1,3}|${Object.keys(NUMBER).join('|')})\\s+(?:unidades\\s+(?:de|del)\\s+|x\\s*)?${ITEM}\\b`, 'g');
/** Cuántos equipos concretos pide en total: «2 iPhone 17 y 1 Samsung» son 3. */
export const unitsOf = (t: string) => [...t.matchAll(COUNTED)].reduce((n, m) => n + (NUMBER[m[1]!] ?? Number(m[1])), 0) + [...t.matchAll(new RegExp(`\\b${ITEM}\\b[^.\\n]{0,30}\\bx ?(\\d{1,3})\\b`, 'g'))].reduce((n, m) => n + Number(m[1]), 0);

const YES = /^(?:si|claro|dale|listo|ok|bueno|por ?favor|porfa|de una|perfecto|consult\w*|confirm\w*|revis\w*|averigu\w*)\b/;
const ASKS_BACK = /cu[eé]ntanos|ind[ií]canos|¿cu[aá]l de las dos/i;
const sentences = (s: string) => s.match(/[^.!?]+[.!?]+/g)?.map((x) => x.trim()) ?? [s];
/** Sin la parte que vuelve a preguntar qué equipo le interesa a quien ya lo dijo. */
const statement = (s: string) => sentences(s).filter((x) => !ASKS_BACK.test(x)).join(' ');
const withoutCheer = (s: string) => s.replace(/^¡(?:Claro que sí|Por supuesto)! /, '');

const factOf = (business: string, title: RegExp) => { const l = business.split('\n').find((x) => x.includes(':') && title.test(plain(x.split(':')[0]!))); return l ? l.slice(l.indexOf(':') + 1).trim() : ''; };
const LENDERS: [string, RegExp][] = [['Addi', /\baddi\b/i], ['Bancolombia', /bancolombia/i], ['Vanti', /\bvanti\b/i], ['Sistecrédito', /sistecr[eé]dito/i]];
const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0] ?? '');

/** El texto que sale: el del documento, sin preguntar lo que ya se sabe ni nombrar lo que no está confirmado. */
function textOf(q: QuickReply, product: string, business: string): string {
  let body = q.body;
  if (q.confirm) {
    // El documento pide confirmar las entidades antes de activarla: solo salen las que el dueño escribió en sus datos.
    const names = LENDERS.filter(([, rx]) => rx.test(business)).map(([n]) => n);
    body = body.replace(/ a través de [^.]+/, names.length ? ` a través de ${listed(names)}` : '');
  }
  if (!product || q.known) return body;
  body = body.replace('del equipo que te interesa', `del ${product}`);
  let end = q.knownEnd ?? '';
  if (end === GUARANTEE) { const fact = factOf(business, /^garantia/); end = fact ? `${fact[0]!.toUpperCase()}${fact.slice(1).replace(/\.$/, '')}.` : 'Te confirmamos el tiempo y las condiciones del {equipo}.'; }
  return [q.knownEnd || ASKS_BACK.test(body) ? statement(body) : body, end.replace('{equipo}', product)].filter(Boolean).join(' ').trim() || body;
}

export interface Quick { reply: string; shortcuts: string[]; /** Sigue una persona. */ person: CaseKey | null; /** Lo que queda del mensaje sin esas preguntas. */ rest?: string }
export interface Asked { fresh: string; turns: { out: boolean; body: string }[]; business?: string; /** El equipo del que ya se habla. */ product?: string; /** Lo que el inventario dice de él, si es uno solo. */ exact?: { used: boolean; battery: string } | null; night?: boolean }
/** Cuántas palabras con sentido puede traer un mensaje además de la pregunta. Con más, está diciendo otra cosa. */
const MAX_EXTRA = 5;
/** Otra pregunta que ninguna de estas respuestas contesta: si el mensaje la trae, no se puede contestar solo la mitad. */
const OTHER = /\b(?:envios?|envian? a|(?:lo|la|los|las) envian?|domicilios?|despach\w*|horarios?|a que hora|hasta que hora|abren|abiert\w*|cierran|atienden|factur\w*|nequi|daviplata|parte de pago|iva|repar\w*|arregl\w*|colores|que color|diferencia|pulgadas|megas?|megapixeles|camaras?|memoria|almacenamiento|recomiend\w*|conviene|es mejor|disponib\w*)\b/;

/** De mayorista: porque lo dijo, porque pidió tres o más, o porque ya se le viene hablando así. */
export function isWholesale(t: string, turns: Asked['turns']): boolean {
  const says = (s: string) => (WHOLESALE.test(s) && !(ONE_FOR_WORK.test(s) && !/\bmayor|\brevend|\bdistribu/.test(s))) || unitsOf(s) >= 3;
  if (says(t)) return true;
  const bodies = new Set(QUICK_REPLIES.filter((q) => q.audience === 'mayor').map((q) => plain(q.body)));
  return turns.some((x) => (x.out ? bodies.has(plain(x.body)) || /precios? de distribuidor/.test(plain(x.body)) : says(readable(x.body))));
}

/**
 * La respuesta del documento para lo que el cliente acaba de escribir. null: no es una de esas preguntas, o dice algo más
 * y tiene que contestar el resto de Respi.
 */
export function quickReply(a: Asked): Quick | null {
  const t = readable(a.fresh); if (!t || t.length > 220) return null;
  const ours = a.turns.filter((x) => x.out).map((x) => plain(x.body)), last = ours.at(-1) ?? '';
  const mayor = isWholesale(t, a.turns), product = a.product ?? '';
  const start = (q: QuickReply) => plain(statement(q.body) || q.body).slice(0, 60); // Con el equipo elegido cambia el final.
  const said = (q: QuickReply) => ours.some((x) => x.includes(start(q)));

  // Aceptó que se lo consultáramos («sí, por favor»): eso ya lo hace una persona.
  const offered = QUICK_REPLIES.find((q) => q.yes && last.includes(start(q)));
  const quotes = offered?.shortcut === '/comparacion' && /\d{3}/.test(t); // Dijo en cuánto lo vio.
  if (offered && t.length < 60 && (YES.test(t) || quotes)) return { reply: '', shortcuts: [offered.shortcut], person: offered.yes! };

  const before = `${a.turns.filter((x) => !x.out).slice(-3).map((x) => readable(x.body)).join(' ')} ${last}`;
  const fits = (q: QuickReply) => !!q.when?.test(t) && !q.unless?.test(t) && (!q.about || q.about.test(`${t} ${before}`)) && !(q.known && a.exact) && !(a.night && q.deal);
  const units = unitsOf(t);
  // El documento trae la dirección de hoy: si el dueño la cambia en sus datos, manda la de sus datos (faq).
  const address = factOf(a.business ?? '', /^direccion/), moved = !!address && !/\b170\b/.test(address);
  if (mayor && !a.night && units >= 3) return { reply: '', shortcuts: [], person: 'mayorista' }; // Ya dio referencias y cantidades: la cotización la prepara una persona.
  // De un equipo concreto, su batería y si es usado están en el inventario.
  const about = a.exact && (['/bateria', '/estado'] as const).find((s) => by(s).when!.test(t) && !by(s).unless?.test(t));
  if (about && a.exact!.used && t.length < 80 && !OTHER.test(t)) return { reply: `El ${product} es un equipo usado, no sellado${a.exact!.battery ? `, y su salud de batería está ${/entre/.test(a.exact!.battery) ? '' : 'en '}${a.exact!.battery}` : ''}. Puedes venir a revisarlo antes de comprar.`, shortcuts: [about], person: null };
  let hits = QUICK_REPLIES.filter((q) => q.audience === (mayor ? 'mayor' : 'detal') && fits(q));
  if (mayor && units > 0 && !hits.length) hits = [by('/unidadmayorista')];
  if (mayor && !hits.length) hits = QUICK_REPLIES.filter((q) => q.audience === 'detal' && fits(q)); // Lo que el documento de mayoristas no trae (crédito, originalidad…).
  const covered = new Set(hits.flatMap((q) => q.over ?? []));
  hits = hits.filter((q) => !covered.has(q.shortcut));

  if (!hits.length) {
    if (mayor && !a.night && ours.length && /\bprecios?\b/.test(t) && WHOLESALE.test(t) && !said(by('/listamayorista'))) return { reply: by('/listamayorista').body, shortcuts: ['/listamayorista'], person: null };
    if (ours.length || (a.night && !mayor) || OTHER.test(t)) return null;
    const rest = words(t);
    if (mayor) return { reply: by('/saludomayorista').body, shortcuts: ['/saludomayorista'], person: null };
    return rest.length && rest.every((w) => OPENERS.has(w)) ? { reply: by('/saludo').body, shortcuts: ['/saludo'], person: null } : null;
  }
  if (hits.length > 2 || (moved && hits.some((q) => q.body.includes('local 170')))) return null;
  let rest = t; for (const q of hits) rest = rest.replace(new RegExp(q.when!.source, 'g'), ' ');
  const named = new Set(words(readable(product)));
  if (OTHER.test(rest)) return null;
  if (words(rest).filter((w) => !FILLER.has(w) && !named.has(w) && !WHOLESALE.test(w)).length > MAX_EXTRA) return null;

  if (hits.some((q) => q.person)) return { reply: '', shortcuts: hits.map((q) => q.shortcut), person: 'mayorista' };
  // Vuelve a pedir lo que ya se le contestó: si había que consultarlo, sigue una persona; si no, responde el resto de Respi.
  if (hits.some(said)) { const again = hits.find((q) => q.yes && said(q)); return again ? { reply: '', shortcuts: [again.shortcut], person: again.yes! } : null; }
  const texts = hits.map((q) => textOf(q, product, a.business ?? ''));
  const reply = texts.length === 1 ? texts[0]! : `${statement(texts[0]!) || texts[0]!} ${withoutCheer(texts[1]!)}`;
  return { reply, shortcuts: hits.map((q) => q.shortcut), person: null, rest: rest.replace(/\b(?:y|tienen|dan|hay|son|es)\s*[?.]*\s*$/, '').trim() };
}
