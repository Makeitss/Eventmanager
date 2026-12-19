// Qué pide exactamente el cliente y qué hay en el inventario para eso. Lo calcula el código, no la IA:
// así «18 Pro» no se confunde con «18 Pro Max», ni «un celular Samsung» con unos audífonos Samsung.
import { brandOf, brandsAsked, canQuote, cop, isUsed, KINDS, kindOf, kindsAsked, money, tokens, VARIANTS, type Product } from './inventory';

export interface Line { out: boolean; body: string }
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---------- Modelos nombrados en un texto ----------
export interface Model { family: string; num: string; variants: string[]; cap: string; /** Cómo se escribe de vuelta. */ label: string }
const TAIL = '((?:\\s*(?:5g|pro|max|promax|plus|ultra|fe|lite|mini)\\b)*)';
const CAP = '(?:[\\s,(]*(?:de\\s+|con\\s+)?(?:\\d{1,2}\\s*/\\s*)?(\\d{1,4})\\s*(gb|gigas?|tb|teras?)\\b|\\s+(?:de\\s+)?(64|128|256|512)\\b)?';
const MODELS: [string, RegExp][] = [
  ['iphone', new RegExp(`\\biphone\\s*(\\d{1,2}|duo|air|se)\\b${TAIL}${CAP}`, 'g')],
  ['tab', new RegExp(`\\btab\\s+([asmp]\\d{1,3})\\b${TAIL}${CAP}`, 'g')],
  ['samsung', new RegExp(`\\b(?:(?:samsung|galaxy)\\s+)+(z\\s*(?:fold|flip)\\s*\\d*|[asm]\\d{1,3})\\b${TAIL}${CAP}`, 'g')],
  ['', new RegExp(`\\b(?:redmi\\s+|xiaomi\\s+)?(pixel|note|redmi|moto(?:rola)?|poco|honor|buds|airpods|playstation|play station|ps|switch)\\s*([a-z]?\\d{1,3})\\b${TAIL}${CAP}`, 'g')],
];
const variantsIn = (s: string) => [...new Set(tokens(s).filter((t) => VARIANTS.has(t)))].sort();
const capOf = (n?: string, unit?: string, alone?: string) => (n ? (/^t/.test(unit ?? '') ? `${Number(n)}tb` : n) : alone ?? '');
const NICE: Record<string, string> = { iphone: 'iPhone', samsung: 'Samsung', tab: 'Tab', airpods: 'AirPods', playstation: 'PlayStation' };
const up = (w: string) => (w === 'fe' ? 'FE' : w[0]!.toUpperCase() + w.slice(1));
const labelOf = (m: Omit<Model, 'label'>) => `${NICE[m.family] ?? up(m.family)} ${/\d/.test(m.num) ? m.num.toUpperCase() : up(m.num)}${['pro', 'max', 'plus', 'ultra', 'fe', 'lite', 'mini'].filter((v) => m.variants.includes(v)).map((v) => ` ${up(v)}`).join('')}${m.cap ? ` de ${/tb$/.test(m.cap) ? m.cap.replace('tb', ' TB') : `${m.cap} GB`}` : ''}`;
function model(family: string, num: string, tail: string, cap: string): Model {
  const m = { family, num: num.replace(/\s+/g, ' ').trim(), variants: variantsIn(tail), cap };
  return { ...m, label: labelOf(m) };
}
/** Los modelos concretos que nombra un texto, en orden. */
export function modelsIn(text: string): (Model & { at: number })[] {
  const t = plain(text).replace(/\b(ifon|ifone|aifon|iphon|ihpone|iphome|aifone)\b/g, 'iphone');
  const out: (Model & { at: number })[] = [];
  for (const [family, rx] of MODELS) for (const m of t.matchAll(rx)) {
    if (family) out.push({ ...model(family, m[1]!, m[2] ?? '', capOf(m[3], m[4], m[5])), at: m.index });
    else out.push({ ...model(/^play|^ps$/.test(m[1]!) ? 'playstation' : /^moto/.test(m[1]!) ? 'moto' : m[1]!, m[2]!, m[3] ?? '', capOf(m[4], m[5], m[6])), at: m.index });
  }
  return out.sort((a, b) => a.at - b.at);
}
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
/** El producto es de ese modelo (sin mirar la capacidad). */
function isModel(p: Product, m: Pick<Model, 'family' | 'num' | 'variants'>) {
  const name = plain(p.name).replace(/\bpromax\b/g, 'pro max');
  const has = (w: string) => new RegExp(`(?<![a-z0-9])${w.replace(/\s+/g, '\\s*')}(?![a-z0-9])`).test(name);
  if (m.family === 'playstation') return kindOf(p) === 'Consolas' && new RegExp(`\\b(?:playstation|ps)\\s*${m.num}\\b`).test(name);
  const family = m.family === 'moto' ? /\bmoto/.test(name) : m.family === 'samsung' ? /samsung|galaxy/.test(name) && kindOf(p) === 'Celulares' : m.family === 'tab' ? kindOf(p) === 'Tablets' : has(m.family);
  return family && has(m.num) && sameList(variantsIn(name), m.variants);
}
const capacityOf = (p: Product) => tokens(p.name).filter((x) => /^(?:32|64|128|256|512|1024|\d{1,2}tb)$/.test(x)).at(-1) ?? '';
const here = (p: Product) => p.available !== false;

// ---------- Lo que pide el cliente ----------
const COLORS: [string, RegExp][] = [
  ['rosado', /\b(?:rosad[oa]|rosa|pink)\b/], ['azul', /\bazul(?:es)?\b/], ['negro', /\bnegr[oa]s?\b/], ['blanco', /\bblanc[oa]s?\b/], ['verde', /\bverdes?\b/], ['morado', /\b(?:morad[oa]|purpura|lila|violeta)\b/],
  ['rojo', /\broj[oa]\b/], ['dorado', /\bdorad[oa]\b/], ['gris', /\bgris(?:es)?\b/], ['naranja', /\bnaranja\b/], ['amarillo', /\bamarill[oa]\b/], ['plateado', /\bplatead[oa]\b/],
];
const colorIn = (s: string) => COLORS.find(([, rx]) => rx.test(plain(s)))?.[0] ?? '';
const hasColor = (p: Product, color: string) => COLORS.find(([c]) => c === color)![1].test(plain(`${p.name} ${p.details}`));
/** Lo que no está en una lista de productos como esta: lo cotiza una persona. */
const OUTSIDE = /\b(servidor(?:es)?|impresoras?|televisor(?:es)?|smart ?tv|proyector(?:es)?|routers?|camaras? de seguridad|camaras? (?:profesional|reflex)|drones?|dron|licencias?|neveras?|lavadoras?)\b/;
const COMPANY = /\b(?:empresa|compania|oficina|corporativ\w*|nit|usuarios|empleados|colegio|universidad)\b/;
const CHEAPER = /\bmas (?:barat|economic)|algo (?:barat|economic)|menos costos/;
const BETTER = /\b(?:algo|uno|una) mejor\b|\bgama alta\b|\bmas (?:potente|completo)\b/;
const NEWEST = /\bmas (?:novedos|nuev|reciente)|\bultim[oa] (?:modelo|referencia|generacion|iphone|que (?:haya )?sal)|\blo ultimo\b|recien salid/;
const NOT_NEW = /\b(?:no|ni) (?:tan|muy) nuev/;
const SEALED = /\b(?:nuev[oa]s?|sellad[oa]s?)\b/;
const DISLIKE = /\b(?:no (?:me gustan?|quiero|busco)|nada de|que no sea)\s+(?:la marca\s+|los\s+|las\s+|el\s+|un\s+)?([a-z]+)/g;

function budgetIn(text: string): number | null {
  const t = plain(text);
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:millones|millon|palos?)\b/);
  if (m) return Math.round(parseFloat(m[1]!.replace(',', '.')) * 1_000_000);
  const full = t.match(/\$?\s*(\d{1,3}(?:[.,']\d{3}){1,2})\b/);
  const n = full ? money(full[1]!) : null;
  if (n && n >= 100_000) return n;
  const mil = t.match(/\b(\d{3,4})\s*(?:mil|k)\b/);
  return mil ? Number(mil[1]) * 1000 : null;
}
export interface Wish {
  /** El modelo exacto que pide, si pidió uno. */
  model: Model | null;
  color: string;
  /** Lo del inventario que es justo lo que pidió. */
  exact: Product[];
  /** Lo que pidió y no aparece tal cual en el inventario («iPhone 18 Pro de 256 GB»). Vacío si todo está. */
  missing: string;
  /** Ya se le ofreció otra cosa y vuelve a pedir lo mismo: lo tiene que confirmar una persona. */
  insists: boolean;
  /** No hay lo exacto, pero siguió con lo que se le mostró («azul, ¿qué precio?»). */
  accepted: boolean;
  /** Pide algo que no es de la lista (un servidor, una impresora). */
  outside: string;
  /** Ya se le preguntó por eso: sigue una persona. */
  outsideAsked: boolean;
  company: boolean;
  kinds: string[];
  brands: string[];
  refused: string[];
  budget: number | null;
  newest: boolean;
  /** Los otros modelos que nombró en el mismo mensaje y si están: «PlayStation 6: no aparece». */
  also: string[];
  /** Lo que se le debe mostrar, en orden. */
  picks: Product[];
  /** Lo que busca se pasa de su presupuesto. */
  over: boolean;
  /** Pidió algo más barato y ya vio lo más económico que hay. */
  cheapest: boolean;
}

/** Un modelo dicho a medias: «18 pro», «17 pro de 256», «14 pro 256 nuevo». */
function shortModel(t: string): Model | null {
  const m = t.match(new RegExp(`\\b(1[1-9])\\s*((?:\\s*(?:pro|max|promax|plus|mini)\\b)+)${CAP}`));
  return m ? model('iphone', m[1]!, m[2]!, capOf(m[3], m[4], m[5])) : null;
}
/** «No 15 pro ni 14 pro», «no pro max»: lo que descarta no es lo que pide. */
const withoutRefusals = (t: string) => t
  .replace(/\b(?:no|ni)\s+(?:el\s+|un\s+|es\s+)?(?:iphone\s*)?(?:\d{2}\s*)?(?:pro\s*max|promax|pro|max|plus|mini)\b/g, ' ')
  .replace(/\b(?:no|ni)\s+(?:el\s+|un\s+)?iphone\s*\d{2}\b/g, ' ');
const namedIn = (t: string): Model | null => modelsIn(t)[0] ?? shortModel(t) ?? (/\b(?:el|un)\s+duo\b/.test(t) ? model('iphone', 'duo', '', '') : null);

/** La primera marca que nombra un texto: si se le mostraron dos, «esa marca» es la que iba de primera. */
const firstBrand = (text: string) => { for (const word of plain(text).split(/[^a-z0-9]+/)) { const b = brandsAsked(word); if (b.length) return b.slice(0, 1); } return []; };
function refusedBrands(turns: Line[]) {
  const out = new Set<string>();
  turns.forEach((x, i) => {
    if (x.out) return;
    const t = plain(x.body);
    if (/\b(?:esa|esta) marca no\b|\bno me gusta (?:esa|esta) marca\b|\botra marca\b/.test(t)) for (const b of firstBrand(turns.slice(0, i).reverse().find((y) => y.out)?.body ?? '')) out.add(b);
    for (const m of t.matchAll(DISLIKE)) for (const b of brandsAsked(m[1]!)) out.add(b);
    // Si después la pide, ya no está descartada.
    for (const b of brandsAsked(t.replace(DISLIKE, ' '))) out.delete(b);
  });
  return [...out];
}

interface Asked { model: Model | null; color: string; /** Mensaje en el que terminó de pedirlo así. */ since: number }
/** Sigue la conversación y arma lo último que pidió: «iPhone 18 pro max», después «de 256», después «en azul». */
function asked(turns: Line[]): Asked {
  let current: Model | null = null, color = '', since = -1;
  const same = (a: Model, b: Model) => a.family === b.family && a.num === b.num && sameList(a.variants, b.variants);
  turns.forEach((x, i) => {
    if (x.out) return;
    const t = withoutRefusals(plain(x.body));
    const named = namedIn(t);
    const cap = t.match(/\b(\d{1,4})\s*(gb|gigas?|tb|teras?)\b|\b(64|128|256|512)\b/);
    if (named) {
      if (!current || !same(current, named)) { color = ''; since = i; current = named; } else if (named.cap && named.cap !== current.cap) { current = named; since = i; }
    } else if (current && cap) {
      const next = capOf(cap[1], cap[2], cap[3]);
      if (next !== current.cap) { current = { ...current, cap: next }; current.label = labelOf(current); since = i; }
    } else if (current?.family === 'iphone' && /\bpro\b(?!\s*max)/.test(t) && t.length < 60) {
      // «Le estoy preguntando pro»: corrige la versión del modelo que ya venía.
      if (!sameList(current.variants, ['pro'])) { since = i; current = { ...current, variants: ['pro'] }; current.label = labelOf(current); }
    } else if (current && (OUTSIDE.test(t) || NEWEST.test(t) || (kindsAsked(t).length && !/\biphone\b/.test(t)))) { current = null; color = ''; since = -1; } // Cambió de tema.
    const c = colorIn(x.body);
    if (c && c !== color) { color = c; if (current) since = i; }
  });
  return { model: current, color, since };
}

const unique = (list: Product[]) => [...new Map(list.map((p) => [p.id, p])).values()];
/** Repartidas entre la más económica y la más costosa. */
function spread(list: Product[], limit: number) {
  const sorted = [...list].sort((a, b) => a.price! - b.price!);
  return sorted.length <= limit ? sorted : Array.from({ length: limit }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / (limit - 1))]!);
}
/** Los que más se parecen: misma generación, misma versión, misma capacidad. */
function closest(stock: Product[], m: Model, color: string, sealed: boolean): Product[] {
  const num = Number(m.num);
  const score = (p: Product) => {
    const v = variantsIn(p.name); const n = Number(tokens(p.name).find((x) => /^1\d$/.test(x)) ?? NaN);
    return (isModel(p, { ...m, variants: v }) ? 3 : Number.isFinite(n - num) ? Math.max(0, 1.5 - Math.abs(n - num) * 0.5) : 0)
      + (sameList(v, m.variants) ? 2 : v.some((x) => m.variants.includes(x)) ? 1 : 0) + (m.cap && capacityOf(p) === m.cap ? 2 : 0)
      + (color && hasColor(p, color) ? 0.5 : 0) + (sealed && !isUsed(p) ? 1 : 0);
  };
  const kind = KINDS.find((k) => k.names.includes(m.family))?.label ?? (m.family === 'tab' ? 'Tablets' : 'Celulares');
  const brand = brandsAsked(m.label)[0];
  return stock.filter((p) => canQuote(p) && kindOf(p) === kind && (!brand || brandOf(p) === brand)).map((p) => ({ p, s: score(p) })).sort((x, y) => y.s - x.s || (y.p.price ?? 0) - (x.p.price ?? 0)).map((x) => x.p);
}

export function wishOf(turns: Line[], inventory: Product[]): Wish {
  const last = turns.map((x) => x.out).lastIndexOf(true);
  const fresh = plain(turns.slice(last + 1).map((x) => x.body).join('\n'));
  const theirs = turns.filter((x) => !x.out).map((x) => x.body);
  const ours = turns.filter((x) => x.out).map((x) => x.body).join('\n');
  const a = asked(turns);
  const stock = inventory.filter(here);
  const refused = refusedBrands(turns);
  // El tema es lo último que nombró: «quiero cotizar un servidor» deja atrás el celular de la mañana.
  let kinds: string[] = [], outside = '', topic = 0;
  for (let i = turns.length - 1; i >= 0; i--) {
    if (turns[i]!.out) continue;
    const s = plain(turns[i]!.body); const o = s.match(OUTSIDE);
    if (o) { outside = o[1]!; topic = i; break; }
    const free = withoutRefusals(s).replace(DISLIKE, ' ');
    kinds = kindsAsked(free);
    if (!kinds.length && namedIn(free)) kinds = ['Celulares'];
    // «Planificación de cables de acero» no es pedir un cable: un accesorio cuenta si lo pide o si no hablaba de otra cosa.
    if (kinds.join() === 'Accesorios' && !/\b(?:quiero|busco|tienes?|tienen|necesito|precio|vale|cuesta|venden)\b/.test(s) && turns.slice(0, i).some((x) => !x.out && kindsAsked(x.body).some((k) => k !== 'Accesorios'))) { kinds = []; continue; }
    if (kinds.length) { topic = i; break; }
  }
  if (outside && stock.some((p) => plain(p.name).includes(outside.replace(/(?:es|s)$/, '')))) outside = '';
  const now = plain(turns.slice(topic).filter((x) => !x.out).map((x) => x.body).join('\n'));
  // La última marca que pidió, sin las que descartó. «Samsung» de la mañana no cuenta si ahora busca un PC.
  let brands: string[] = [];
  for (let i = turns.length - 1; i >= 0 && !brands.length && !outside; i--) if (!turns[i]!.out) brands = brandsAsked(turns[i]!.body).filter((b) => !refused.includes(b));
  if (brands.length && kinds.length && !brandsAsked(now).length && !stock.some((p) => kinds.includes(kindOf(p) ?? '') && brands.includes(brandOf(p) ?? ''))) brands = [];
  const budget = [...theirs].reverse().map(budgetIn).find((n) => n !== null) ?? null;
  const w: Wish = { model: outside ? null : a.model, color: a.color, exact: [], missing: '', insists: false, accepted: false, outside, outsideAsked: false, company: COMPANY.test(now), kinds, brands, refused, budget, newest: NEWEST.test(fresh) && !NOT_NEW.test(fresh), picks: [], over: false, cheapest: false, also: [] };
  const several = modelsIn(withoutRefusals(fresh));
  if (several.length > 1) w.also = several.map((m) => `${m.label}: ${stock.some((p) => isModel(p, m) && (!m.cap || capacityOf(p) === m.cap)) ? 'sí está' : 'NO APARECE tal cual'}`);
  if (outside) { const first = turns.findIndex((x) => !x.out && plain(x.body).includes(outside)); w.outsideAsked = turns.slice(first + 1).some((x) => x.out); return w; }

  const offered = (p: Product) => modelsIn(ours).some((m) => isModel(p, m) && (!m.cap || m.cap === capacityOf(p)));
  if (w.model) {
    const m = w.model;
    const sealed = SEALED.test(now.replace(/\b(?:mas|tan|muy) nuev[oa]s?/g, ' '));
    let same = stock.filter((p) => isModel(p, m));
    // «iPhone 18» a secas: cualquiera de esa generación sirve para empezar.
    if (!same.length && !m.variants.length) same = stock.filter((p) => isModel(p, { ...m, variants: variantsIn(p.name) }));
    const fits = same.filter((p) => !m.cap || capacityOf(p) === m.cap);
    const colored = w.color ? fits.filter((p) => hasColor(p, w.color)) : fits;
    w.exact = colored.length ? colored : fits;
    let near: Product[] = [];
    if (!fits.length) {
      w.missing = m.label;
      const ranked = closest(stock, m, w.color, sealed);
      // Pidió otra capacidad de algo que ya vio: primero lo que todavía no se le ha mostrado.
      near = (same.length && ranked.some(offered) ? [...ranked.filter((p) => !offered(p)), ...ranked.filter(offered)] : ranked).slice(0, 3);
    } else if (w.color && !colored.length) w.missing = `${m.label} en ${w.color}`;
    else if (sealed && w.exact.every(isUsed)) w.missing = `${m.label} nuevo y sellado`;
    if (w.missing) {
      const before = asked(turns.slice(0, last + 1));
      const known = !!before.model && labelOf(before.model) === labelOf(m) && (!w.color || !fits.length || before.color === w.color);
      const free = withoutRefusals(fresh); const again = namedIn(free);
      const restated = again ? again.num === m.num : (/\bpro\b(?!\s*max)/.test(free) && free.length < 60) || (!!w.color && w.missing.endsWith(w.color) && colorIn(fresh) === w.color);
      // «Estoy buscando es 18 pro», «le estoy preguntando pro, no pro max»: corrige lo que se le ofreció.
      const corrects = last >= 0 && !!before.model && before.model.num === m.num && /estoy (?:preguntando|buscando es)|\bno\s+(?:el\s+)?(?:pro\s*max|\d{2}\s*pro)/.test(fresh);
      const accepts = !!before.model && /\b(?:si|dale|ok|bueno|porfa|por favor|confirm\w*)\b.{0,25}\bconfirm|^\s*confirm/.test(fresh);
      w.insists = (known && restated) || corrects || (known && accepts);
      // Siguió con lo que se le ofreció («azul, ¿qué precio?»).
      if (!w.insists && !restated && near.some(offered) && last >= 0 && a.since <= last) { near = near.filter(offered); w.accepted = true; }
      else if (!w.insists && !again && known && near.some(offered)) { near = near.filter(offered); w.accepted = true; }
    }
    w.picks = unique(w.exact.length ? w.exact : near).filter(canQuote).slice(0, 4);
    return w;
  }

  if (!kinds.length && !brands.length) return w;
  let pool = stock.filter((p) => canQuote(p) && (kinds.length ? kinds.includes(kindOf(p) ?? '') : kindOf(p) !== 'Accesorios') && (!brands.length || brands.includes(brandOf(p) ?? '')) && !refused.includes(brandOf(p) ?? ''));
  const series = brands.includes('Samsung') ? plain(theirs.join('\n')).match(/\b(?:linea|serie|gama)\s+([asz])\b/)?.[1] : undefined;
  if (series) { const s = pool.filter((p) => new RegExp(`\\b${series}\\d{1,2}\\b`).test(plain(p.name))); if (s.length) pool = s; }
  const gen = (p: Product) => Number(tokens(p.name).find((x) => /^1\d$/.test(x)) ?? 0);
  if (w.newest) {
    const top = Math.max(0, ...pool.map(gen));
    if (top) w.picks = pool.filter((p) => gen(p) === top || /\bduo\b/i.test(p.name)).sort((x, y) => gen(y) - gen(x) || x.price! - y.price!).slice(0, 4);
    if (w.picks.length) return w;
  }
  const prices = [...ours.matchAll(/\$\s?(\d[\d.]*)/g)].map((m) => Number(m[1]!.replace(/\D/g, ''))).filter((n) => n >= 100_000);
  const cheaper = CHEAPER.test(fresh) && prices.length > 0;
  const limit = cheaper ? prices.at(-1)! - 1 : budget ? budget * 1.05 : null;
  const inside = limit ? pool.filter((p) => p.price! <= limit) : pool;
  if (limit && !inside.length) { w.over = pool.length > 0 && !cheaper; w.cheapest = cheaper; w.picks = [...pool].sort((x, y) => x.price! - y.price!).slice(0, 3); return w; }
  // Con presupuesto, o si pidió algo mejor, primero lo mejor que le alcanza.
  if (limit || series || BETTER.test(plain(theirs.slice(-3).join('\n')))) w.picks = [...inside].sort((x, y) => y.price! - x.price!).slice(0, 4);
  else {
    w.picks = spread(inside, 6);
    // Un asesor no empieza por lo más barato de todo: primero el intermedio, y al lado uno mejor si pide calidad o uno más económico si no.
    if (w.picks.length >= 3) {
      const mid = Math.floor((w.picks.length - 1) / 2);
      const side = /\b(?:fotos?|camara|rapido|potente|juegos|rendimiento|almacenamiento|trabajo|buen[oa]?)\b/.test(now) ? mid + 1 : mid - 1;
      w.picks = [w.picks[mid]!, w.picks[side]!, ...w.picks.filter((_, i) => i !== mid && i !== side)];
    }
  }
  if (kinds.includes('Computadores') && /\bgamer|gaming|para (?:jugar|juegos)\b/.test(now)) {
    const g = pool.filter((p) => /rtx|gtx|gamer|gaming|cyborg|rog|legion/i.test(p.name));
    w.over = !!budget && g.length > 0 && !g.some((p) => p.price! <= budget * 1.05);
    w.picks = cheaper ? w.picks : unique([...g, ...w.picks]).slice(0, 4);
  }
  return w;
}

// ---------- Comprobar lo que escribió la IA ----------
const CLAIMS = /\b(?:tenemos|tengo|hay|disponibles?|cuestan?|valen?|precio|recomiendo|manejamos|ofrezco|muestro|opcion|opciones|mira)\b/;
/** Textos internos que nunca deben llegarle al cliente. */
export const LEAKS = /el sistema (?:la|lo|te|calcula|cambia)|etiqueta de precio|\bhandoff\b|needs_human|INSTRUCCIONES DEL NEGOCIO|ESTADO DE LA VENTA|PASO SIGUIENTE|\bINVENTARIO\b|\bCAT[ÁA]LOGO\b/;
const capital = (s: string) => s.replace(/^([¡¿]?\s*)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase());
/** Deja el texto como lo escribiría una persona: sin negritas ni códigos, con un solo saludo en todo el chat y el de la hora correcta. */
export function polish(reply: string, greet: string | null) {
  let s = reply.replace(/\*+/g, '').replace(/\s*:?\s*el sistema la cambia por el valor exacto\.?/gi, '.').replace(/\b[A-Z]{1,2}'(?=[A-Za-z])/g, '').trim();
  if (greet) return s.replace(/\bbuen[oa]s (?:d[ií]as|tardes|noches)\b/i, (m) => (/^B/.test(m) ? capital(greet) : greet));
  const before = s;
  for (let i = 0; i < 3; i++) s = s.replace(/^\s*¡?\s*hola\b[^.!?¡¿,:\n]{0,30}(?:[.!,:]+\s*|\s+(?=[¡¿]))/i, '').replace(/^\s*¡?\s*(?:muy )?buen[oa]s (?:d[ií]as|tardes|noches)\b[^.!?¡¿,\n]{0,25}[.!,]+\s*/i, '').replace(/^\s*¡?\s*gracias por (?:escribir\w*|contactar\w*)[^.!?\n]{0,25}[.!,]+\s*/i, '');
  return s.length >= 10 ? capital(s) : before;
}
const sentencesOf = (s: string) => s.match(/[^.!?\n]+(?:\.(?=\d)[^.!?\n]*)*[.!?]*/g) ?? [];
/** Modelos que la respuesta da por existentes y no están en el inventario: «Samsung Galaxy A55», «iPhone 17 Pro de 256 GB». */
export function unknownModels(reply: string, inventory: Product[], customer: string): string[] {
  if (!inventory.length) return [];
  const stock = inventory.filter(here), theirs = modelsIn(customer), said = plain(customer);
  const out = new Set<string>();
  for (const sentence of sentencesOf(reply)) for (const m of modelsIn(sentence)) {
    const same = stock.filter((p) => isModel(p, m));
    if (same.length && (!m.cap || same.some((p) => capacityOf(p) === m.cap))) continue;
    // Puede nombrar lo que pidió el cliente, si no dice que lo hay.
    const his = theirs.some((x) => x.family === m.family && x.num === m.num) || new RegExp(`\\b${m.num}\\b`).test(said);
    const s = plain(sentence);
    if (!his || (CLAIMS.test(s) && !/\bconfirm|\bverific|\baverigu/.test(s))) out.add(m.label);
  }
  return [...out];
}
/** Dice «nuevo» o «sellado» de un equipo que tiene uso. */
export function usedAsNew(reply: string, w: Wish, inventory: Product[]) {
  const named = modelsIn(reply); const about = inventory.filter((p) => here(p) && named.some((m) => isModel(p, m)));
  const list = about.length ? about : w.picks;
  return list.length > 0 && list.every(isUsed) && sentencesOf(reply).some((x) => { const s = plain(x); return SEALED.test(s) && !s.includes('?') && !/\bno (?:es|son|estan?|se trata)\b|\bcomo nuev|\bconfirm/.test(s); });
}
const GENERIC = /\bque (?:estas|esta) buscando\b|\ben que (?:te|le) (?:puedo|podemos) (?:colaborar|ayudar|servir)|\bque (?:buscas|necesitas)\s*\?/;
/** Le pregunta qué busca a quien ya lo dijo, o le devuelve su propia frase. */
export function ignores(reply: string, w: Wish, fresh: string) {
  if ((w.picks.length || w.missing || w.outside) && GENERIC.test(plain(reply))) return true;
  const bare = (s: string) => plain(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const asked = bare(fresh);
  return asked.length >= 12 && sentencesOf(reply).some((s) => bare(s) === asked);
}
/** Casi el mismo mensaje que ya se le envió. */
export function repeats(reply: string, before: string[]) {
  const set = (s: string) => new Set(plain(s).match(/[a-z0-9]{3,}/g) ?? []);
  const a = set(reply);
  return a.size >= 8 && before.some((b) => { const x = set(b); const both = [...a].filter((v) => x.has(v)).length; return both / (a.size + x.size - both) > 0.72; });
}

// ---------- Respuesta escrita por el código ----------
/** Preguntas que no son de qué producto hay: las responde la IA con la información del negocio. */
const OTHER_TOPIC = /\b(?:donde|direccion|ubicad|horario|abren|cierran|garantia|envi[oa]|domicilio|credito|cuotas|addi|financ|medios de pago|pagar|tarjeta|factura|original|confiable|estafa|descuento|rebaja|parte de pago|recib|bateria|pantalla|procesador|diferencia|compara|gracias|chao)/;
const listing = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
const colorsOf = (p: Product) => (p.details.match(/Color(?:es)?: ([^.]+)\./)?.[1] ?? '').replace(/, ([^,]+)$/, ' y $1');
function offer(p: Product, color = '') {
  const c = color && hasColor(p, color) ? color : colorsOf(p);
  return `${p.name}${c && !plain(p.name).includes(plain(c)) ? ` en ${c}` : ''} por ${cop(p.price!)}${isUsed(p) ? ' (es un equipo usado, no sellado)' : ''}`;
}
/**
 * Responde con lo que hay en el inventario cuando la IA no pudo: siempre habla de lo que pidió el cliente.
 * Vacío si lo que pregunta no es de producto; entonces no se inventa nada.
 */
export function compose(w: Wish, o: { name: string; greet: string | null; fresh: string; /** Otra forma de decirlo, si lo primero ya se le envió. */ other?: boolean; /** Pidió una recomendación: uno solo, no una lista. */ advice?: boolean }): string {
  const t = plain(o.fresh);
  const hello = o.greet ? `Hola${o.name ? `, ${o.name}` : ''}, ${o.greet}. Te comunicas con ALVAGARA. ` : o.name ? `${o.name}, ` : '';
  const say = (s: string) => `${hello}${o.greet || !o.name ? s : s[0]!.toLowerCase() + s.slice(1)}`;
  if (w.outside && !w.outsideAsked) return say(`Claro que sí, con gusto te ayudo con eso. Cuéntame, ¿para qué lo necesitas y para cuándo?`);
  // Dos dudas frecuentes que se pueden atender sin afirmar ningún dato.
  if (/\b(?:muy|tan|esta) car[oa]s?\b|\bcostos[oa]s?\b|no me alcanza/.test(t)) return say('Te entiendo, es una compra importante y quieres que valga la pena. ¿Qué presupuesto tienes en mente? Así te muestro la opción que mejor se ajusta.');
  if (/\bconfiables?\b|me da (?:miedo|desconfianza)|\bdesconfi/.test(t)) return say('Es normal tener esa duda antes de comprar, y me alegra que preguntes. ¿Qué es lo que más te preocupa: el equipo, el pago o la entrega?');
  if (w.insists || w.outside || (OTHER_TOPIC.test(t) && !w.missing)) return '';
  const absent = w.also.filter((x) => /NO APARECE/.test(x)).map((x) => `el ${x.split(':')[0]}`);
  if (!w.picks.length && w.missing) return say(`Sobre ${absent.length > 1 ? `${listing(absent)}, te los` : `el ${w.missing}, te lo`} confirmo aparte. ¿Para cuándo lo necesitas?`);
  if (!w.picks.length) return o.greet && t.length < 40 && !w.kinds.length && !w.model ? `${hello}Cuéntame, ¿qué estás buscando o en qué te puedo colaborar?` : '';
  const [a, b] = w.picks as [Product, Product?];
  if (w.accepted) return say(`El ${offer(a, colorIn(t) || w.color)}. ¿Te gustaría llevar ese o quieres que veamos otra opción?`);
  if (w.cheapest) return say(`La opción más económica que te puedo mostrar es el ${offer(a)}. ¿Te sirve esa o me cuentas qué presupuesto tienes en mente?`);
  if ((o.other || o.advice) && !w.over) return w.missing ? '' : say(`${o.other ? 'De lo que te mostré, yo' : 'Yo'} te recomiendo el ${offer(a, w.color)}. ¿Te gustaría ese o buscamos otra opción?`);
  if (w.missing && absent.length > 1) return say(`Sobre ${listing(absent)}, te los confirmo aparte. Lo más parecido que puedo mostrarte ya es el ${offer(a, w.color)}. ¿Te sirve esa opción mientras tanto?`);
  if (w.missing) return say(`Sobre el ${w.missing}, te lo confirmo aparte. Lo más parecido que puedo mostrarte ya es el ${offer(a, w.color)}. ¿Te sirve esa opción o prefieres que te confirme el ${w.missing}?`);
  if (w.model) return w.picks.length > 1 ? say(`Claro que sí. Te puedo ofrecer ${listing(w.picks.slice(0, 3).map((p) => `el ${offer(p, w.color)}`))}. ¿Cuál te gusta más?`) : say(`Claro que sí, te puedo ofrecer el ${offer(a, w.color)}. ¿Te gusta ese o quieres ver otra opción?`);
  if (w.over) { const fits = w.budget ? w.picks.find((p) => p !== a && p.price! <= w.budget! * 1.05) : undefined; return say(`Lo que más se acerca a lo que buscas es el ${offer(a)}, que se pasa un poco de tu presupuesto.${fits ? ` Dentro de tu presupuesto te puedo mostrar el ${offer(fits)}.` : ''} ¿Cuál te interesa más?`); }
  if (w.budget && !w.over) return say(`Con tu presupuesto te recomiendo el ${offer(a)}.${b ? ` También te alcanza para el ${offer(b)}.` : ''} ¿Cuál te gusta más?`);
  if (b) return say(`Para lo que buscas te puedo mostrar el ${offer(a)} y el ${offer(b)}. ¿Cuál te llama más la atención?`);
  return say(`Para lo que buscas te puedo mostrar el ${offer(a)}. ¿Te gusta esa opción?`);
}

/** Lo que la IA tiene que saber del pedido, en palabras. */
export function wishText(w: Wish): string {
  const out: string[] = []; const names = w.picks.map((p) => p.name).join('; ');
  if (w.model && !w.missing) out.push(`- Pidió: ${w.model.label}${w.color ? ` en ${w.color}` : ''}. SÍ está en INVENTARIO: háblale de ese y dale su precio.`);
  if (w.accepted) out.push(`- Siguió con lo que le mostraste: ${names}. Dale el precio y los detalles de ese; ya no hables del ${w.missing}.`);
  else if (w.missing) out.push(`- Pidió: ${w.missing}. ESO EXACTO NO APARECE en el inventario. No digas que lo tienes, ni que no hay, ni lo cambies por otro sin avisar: dile que el ${w.missing} se lo confirmas aparte, ${names ? `muéstrale lo más parecido (${names}) aclarando en qué se diferencia, y pregúntale si le sirve o prefiere que le confirmes el que pidió` : 'y pregúntale para cuándo lo necesita'}.`);
  if (w.also.length) out.push(`- Nombró varios equipos; respóndele por todos en el mismo mensaje: ${w.also.join('; ')}.`);
  if (w.outside) out.push(`- Pidió: ${w.outside}. No es un producto de la lista: no le pidas especificaciones técnicas ni le ofrezcas otra cosa. Hazle UNA pregunta sencilla: para qué lo necesita y para cuándo.`);
  if (w.newest && names) out.push(`- Quiere lo más nuevo. Lo más nuevo del inventario es: ${names}. No le ofrezcas generaciones anteriores.`);
  if (w.cheapest && names) out.push(`- Quiere algo más económico y ya vio lo más barato: ${w.picks[0]!.name}. Díselo con amabilidad y pregúntale su presupuesto. No digas que se pasa.`);
  if (w.refused.length) out.push(`- NO le gusta: ${w.refused.join(', ')}. No se lo vuelvas a ofrecer.`);
  if (w.budget && names && !w.model) out.push(w.over ? `- Ya dijo su presupuesto: no se lo preguntes. Lo que busca se pasa un poco: díselo con franqueza y ofrécele también lo mejor que sí le alcanza. Opciones: ${names}.` : `- Ya dijo su presupuesto: no se lo preguntes. Le alcanza para: ${names}. Recomiéndale una de esas.`);
  if (w.picks.some(isUsed)) out.push('- Los equipos que dicen «usado» NO son nuevos ni sellados: nunca digas que lo son. Si pregunta, dile que son usados y su salud de batería.');
  return out.join('\n');
}
