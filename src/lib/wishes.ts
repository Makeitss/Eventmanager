// Qué pide exactamente el cliente y qué hay en el inventario para eso. Lo calcula el código, no la IA:
// así «18 Pro» no se confunde con «18 Pro Max», ni «un celular Samsung» con unos audífonos Samsung.
import { advicePlay, asksInfo, sayOf } from './playbook';
import { cheaperThan, focusOf, missingVersion, spellMac } from './focus';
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

const FOLLOWS = /\b(?:precio|cuanto|vale|cuesta|ese|esa|este|esta|el primero|el segundo|que color(?:es)?|de cuanto)\b/;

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
  /** El equipo en el que ya quedaron, por lo que el cliente nombró o aceptó antes. */
  focus: Product | null;
  /** Uno parecido que cuesta menos que el elegido. */
  alternative: Product | null;
  /** Lo quiere nuevo: no se le ofrecen usados. */
  sealed: boolean;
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
/** El producto más cercano en la misma familia: S26 → S25. */
const series = (p: Product, m: Model) => { const x = /^([a-z])(\d{1,2})$/.exec(m.num); if (!x) return 0; const y = new RegExp(`(?<![a-z0-9])${x[1]}(\\d{1,2})(?![0-9])`).exec(plain(p.name)); return y ? Math.max(1, 3 - Math.abs(Number(y[1]) - Number(x[2])) * 0.5) : 0; };
/** Los que más se parecen: misma generación, misma versión, misma capacidad. */
function closest(stock: Product[], m: Model, color: string, sealed: boolean): Product[] {
  const num = Number(m.num);
  const score = (p: Product) => {
    const v = variantsIn(p.name); const n = Number(tokens(p.name).find((x) => /^1\d$/.test(x)) ?? NaN);
    return (isModel(p, { ...m, variants: v }) ? 3 : Number.isFinite(n - num) ? Math.max(0, 1.5 - Math.abs(n - num) * 0.5) : series(p, m))
      + (sameList(v, m.variants) ? 2 : v.some((x) => m.variants.includes(x)) ? 1 : 0) + (m.cap && capacityOf(p) === m.cap ? 2 : 0)
      + (color && hasColor(p, color) ? 0.5 : 0) + (sealed && !isUsed(p) ? 1 : 0);
  };
  const kind = KINDS.find((k) => k.names.includes(m.family))?.label ?? (m.family === 'tab' ? 'Tablets' : 'Celulares');
  const brand = brandsAsked(m.label)[0];
  return stock.filter((p) => canQuote(p) && kindOf(p) === kind && (!brand || brandOf(p) === brand)).map((p) => ({ p, s: score(p) })).sort((x, y) => y.s - x.s || (y.p.price ?? 0) - (x.p.price ?? 0)).map((x) => x.p);
}

const PHONE = '(?:iphone|samsung|galaxy|xiaomi|redmi|motorola|android|celular)(?:\\s+\\d{1,2}(?:\\s+(?:pro|max|plus|ultra))*)?';
/** El equipo que el cliente ya tiene: «tengo iPhone», «audífonos para el iPhone». No es lo que busca. */
const OWNED = new RegExp(`\\b(?:ya tengo|tengo|uso|es para mi|con mi)\\s+(?:un\\s+|una\\s+|el\\s+|mi\\s+)?${PHONE}(?![a-z0-9])`, 'gi');
const FOR_PHONE = new RegExp(`\\b(?:para|con)\\s+(?:el\\s+|mi\\s+|un\\s+)?${PHONE}(?![a-z0-9])`, 'gi');
const ACCESSORY = /\b(?:audifonos|auriculares|cargador|cable|forro|funda|vidrio|protector|reloj|smartwatch|estuche)\b/;
const asWanted = (x: Line): Line => {
  if (x.out) return x;
  const had = /\biphone\b/i.test((x.body.match(OWNED) ?? []).join(' '));
  // «Control de PS5» es el accesorio, no la consola.
  let body = spellMac(x.body).replace(/\b(control|mando|juego)(e?s)?\s+(?:(?:de|del|para|la|el)\s+)*(?:ps\s*5|play\s?station\s*5|play\s*5)\b/gi, (_, a: string) => `${/juego/i.test(a) ? 'juego' : 'control'} Sony`).replace(OWNED, ' ');
  if (had && !/\biphone\b/i.test(body)) body = body.replace(/\b(el|un|al) (1\d)\b(?!\s*(?:gb|gigas|mill|cuotas|de ))/i, '$1 iPhone $2'); // «Tengo un iPhone 11 y quiero el 17».
  body = body.replace(/\b(el|del|un)\s+(1\d(?:\s+pro(?:\s+max)?)?)\s+(y|o)\s+(?=(?:(?:el|del|un)\s+)?iphone\b)/gi, '$1 iPhone $2 $3 ');
  // «Precio del S25 Ultra»: casi nadie escribe «Samsung».
  body = body.replace(/(?<!(?:samsung|galaxy|tab)\s)(?<![\p{L}\d])([sa]\d{2})(?![\p{L}\d])/giu, 'Samsung $1'); if (ACCESSORY.test(plain(body))) body = body.replace(FOR_PHONE, ' ');
  // «Precio del iPhone 17 y del 18 Pro»: el segundo también es un iPhone.
  body = body.replace(/(\biphone\s+\d{1,2}\b[^.?!\n]{0,40}?\b(?:y|o)\s+(?:el\s+|del\s+|un\s+)?)(1\d)\b(?!\s*(?:gb|gigas|mill|cuotas))/gi, '$1iPhone $2');
  return { ...x, body };
};
export function wishOf(lines: Line[], inventory: Product[]): Wish {
  const turns = lines.map(asWanted);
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
    // «¿Y la Samsung cuánto vale?» hablando de tablets: sigue siendo una tablet.
    if (kinds.join() === 'Celulares' && !namedIn(free) && !/\b(?:cel\w*|tel\w*|smartphones?|movil\w*|iphone|android)\b/.test(free)) {
      const before = turns.slice(0, i).reverse().filter((x) => !x.out).map((x) => kindsAsked(x.body)).find((k) => k.length);
      const brand = brandsAsked(free);
      if (before && !before.includes('Celulares') && stock.some((p) => before.includes(kindOf(p) ?? '') && brand.includes(brandOf(p) ?? ''))) kinds = before;
    }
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
  const w: Wish = { model: outside ? null : a.model, color: a.color, exact: [], missing: '', insists: false, accepted: false, outside, outsideAsked: false, company: COMPANY.test(now), kinds, brands, refused, budget, newest: NEWEST.test(fresh) && !NOT_NEW.test(fresh), picks: [], over: false, sealed: false, cheapest: false, also: [], focus: null, alternative: null };
  const several = modelsIn(withoutRefusals(fresh));
  if (several.length > 1) w.also = several.map((m) => `${m.label}: ${stock.some((p) => isModel(p, m) && (!m.cap || capacityOf(p) === m.cap)) ? 'sí está' : 'NO APARECE tal cual'}`);
  if (outside) { const first = turns.findIndex((x) => !x.out && plain(x.body).includes(outside)); w.outsideAsked = turns.slice(first + 1).some((x) => x.out); return w; }

  const offered = (p: Product) => modelsIn(ours).some((m) => isModel(p, m) && (!m.cap || m.cap === capacityOf(p)));
  const settle = () => { if (w.picks.length === 1) { w.focus = w.picks[0]!; w.alternative = cheaperThan(w.focus, stock.filter((p) => !refused.includes(brandOf(p) ?? ''))); } return w; };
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
      // El modelo no está y ya se le dijo que se lo confirmábamos: si agrega «de 256», lo que sigue es confirmárselo.
      const pinned = last >= 0 && !same.length && !!before.model && before.model.family === m.family && before.model.num === m.num && sameList(before.model.variants, m.variants) && before.model.cap !== m.cap && /te lo confirm|te los confirm/.test(plain(ours));
      w.insists = pinned || (known && restated) || corrects || (known && accepts);
      // Siguió con lo que se le ofreció («azul, ¿qué precio?»).
      const info = asksInfo(fresh); // «¿Qué tal la cámara?» no es aceptar el parecido: sigue hablando del que pidió.
      if (!w.insists && !info && !restated && near.some(offered) && last >= 0 && a.since <= last) { near = near.filter(offered); w.accepted = true; }
      else if (!w.insists && !info && !again && known && near.some(offered)) { near = near.filter(offered); w.accepted = true; }
    }
    // Nombró varios: van los que sí están de cada uno, no solo del último.
    const each = several.length > 1 ? several.flatMap((x) => stock.filter((p) => isModel(p, x) && (!x.cap || capacityOf(p) === x.cap)).slice(0, 2)) : [];
    w.picks = unique([...each, ...(w.exact.length ? w.exact : each.length ? [] : near)]).filter(canQuote).slice(0, 4);
    return w.missing && !w.accepted ? w : settle();
  }

  // «Azul, ¿qué precio tiene?»: habla de lo que se le acaba de mostrar, no de cualquier celular.
  const lastOut = last >= 0 ? turns[last]!.body : '';
  if (last >= 0 && !namedIn(fresh) && !kindsAsked(fresh).length && !NEWEST.test(fresh) && !CHEAPER.test(fresh) && !BETTER.test(fresh) && fresh.length < 90 && !/\bno me gusta|\botra\b|\botro\b/.test(fresh) && (FOLLOWS.test(fresh) || colorIn(fresh))) {
    const shown = modelsIn(lastOut); let list = stock.filter((p) => canQuote(p) && shown.some((m) => isModel(p, m) && (!m.cap || m.cap === capacityOf(p))));
    const c = colorIn(fresh); if (c && list.some((p) => hasColor(p, c))) list = list.filter((p) => hasColor(p, c));
    if (list.length && list.length <= 4) { w.color = c; w.accepted = true; w.picks = list; return settle(); }
  }
  // Ya hay un equipo del que se viene hablando: se sigue con ese, aunque este mensaje no lo nombre.
  const f = focusOf(turns, stock.filter(canQuote), (text) => modelsIn(text).flatMap((m) => stock.filter((p) => canQuote(p) && isModel(p, m) && (!m.cap || capacityOf(p) === m.cap))));
  if (f && !w.newest && !CHEAPER.test(fresh) && !BETTER.test(fresh)) { w.accepted = true; w.picks = f.picks.slice(0, 4); w.kinds = [...new Set(f.picks.map((p) => kindOf(p) ?? '').filter(Boolean))]; return settle(); }
  const absent = missingVersion(turns.slice(last + 1).map((x) => x.body).join('\n'), stock.filter(canQuote));
  if (absent) { w.missing = absent.label; w.picks = absent.near.slice(0, 3); return w; }
  if (!kinds.length && !brands.length) return w;
  let pool = stock.filter((p) => canQuote(p) && (kinds.length ? kinds.includes(kindOf(p) ?? '') : kindOf(p) !== 'Accesorios') && (!brands.length || brands.includes(brandOf(p) ?? '')) && !refused.includes(brandOf(p) ?? ''));
  // «Un celular nuevo»: los usados no son lo que pidió, si hay nuevos.
  w.sealed = SEALED.test(now.replace(/\b(?:mas|tan|muy) nuev[oa]s?/g, ' ')) && !/\b(?:usad[oa]s?|segunda|exhibicion)\b/.test(now);
  if (w.sealed && pool.some((p) => !isUsed(p))) pool = pool.filter((p) => !isUsed(p));
  const series = brands.includes('Samsung') ? plain(theirs.join('\n')).match(/\b(?:linea|serie|gama)\s+([asz])\b/)?.[1] : undefined;
  if (series) { const s = pool.filter((p) => new RegExp(`\\b${series}\\d{1,2}\\b`).test(plain(p.name))); if (s.length) pool = s; }
  const gen = (p: Product) => Number(tokens(p.name).find((x) => /^1\d$/.test(x)) ?? 0);
  if (w.newest) {
    const top = Math.max(0, ...pool.map(gen));
    if (top) w.picks = pool.filter((p) => gen(p) === top || /\bduo\b/i.test(p.name)).sort((x, y) => gen(y) - gen(x) || x.price! - y.price!).slice(0, 4);
    if (w.picks.length) return w;
  }
  // Más barato que lo más económico del último mensaje con precios.
  const pricesIn = (s: string) => [...s.matchAll(/\$\s?(\d[\d.]*)/g)].map((m) => Number(m[1]!.replace(/\D/g, ''))).filter((n) => n >= 100_000);
  const prices = [...turns].reverse().filter((x) => x.out).map((x) => pricesIn(x.body)).find((x) => x.length) ?? [];
  const cheaper = CHEAPER.test(fresh) && prices.length > 0;
  const limit = cheaper ? Math.min(...prices) - 1 : budget ? budget * 1.05 : null;
  const inside = limit ? pool.filter((p) => p.price! <= limit) : pool;
  if (limit && !inside.length) { w.over = pool.length > 0 && !cheaper; w.cheapest = cheaper; w.picks = [...pool].sort((x, y) => x.price! - y.price!).slice(0, 3); return w; }
  // Con presupuesto, o si pidió algo mejor, primero lo mejor que le alcanza.
  if (limit || series || BETTER.test(plain(theirs.slice(-3).join('\n')))) w.picks = [...inside].sort((x, y) => y.price! - x.price!).slice(0, 4);
  else {
    // Un asesor no empieza por lo más barato de todo: primero el intermedio, y al lado uno mejor si pide calidad o uno más económico si no.
    const ordered = (list: Product[]) => {
      const s = spread(list, 6); if (s.length < 3) return s;
      const mid = Math.floor((s.length - 1) / 2);
      const side = /\b(?:fotos?|camara|rapido|potente|juegos|rendimiento|almacenamiento|trabajo|buen[oa]?)\b/.test(now) ? mid + 1 : mid - 1;
      return [s[mid]!, s[side]!, ...s.filter((_, i) => i !== mid && i !== side)];
    };
    w.picks = ordered(inside);
    // «Un celular», sin marca: que haya de donde escoger, Android y iPhone.
    if (kinds.length === 1 && kinds[0] === 'Celulares' && !brands.length) w.picks = unique([...w.picks.slice(0, 2), ...ordered(inside.filter((p) => !isApple(p))).slice(0, 2), ...ordered(inside.filter(isApple)).slice(0, 2), ...w.picks]).slice(0, 6);
  }
  if (kinds.includes('Computadores') && /\bgamer|gaming|para (?:jugar|juegos)\b/.test(now)) {
    const g = pool.filter((p) => /rtx|gtx|gamer|gaming|cyborg|rog|legion/i.test(p.name));
    w.over = !!budget && g.length > 0 && !g.some((p) => p.price! <= budget * 1.05);
    w.picks = cheaper ? w.picks : unique([...g, ...w.picks]).slice(0, 4);
  }
  // AutoCAD o Revit piden tarjeta de video dedicada: primero el que la tiene.
  if (kinds.includes('Computadores') && /\b(?:autocad|revit|solidworks|sketchup|3d|render)/.test(now)) w.picks = unique([...pool.filter((p) => /rtx|gtx|quadro/i.test(p.name) && (!limit || p.price! <= limit)), ...w.picks]).slice(0, 4);
  return w;
}

// ---------- Comprobar lo que escribió la IA ----------
/** El primer mensaje siempre saluda, lo escriba quien lo escriba. */
export const greeted = (reply: string, greet: string | null) => (!greet || !reply || /^[^\p{L}]*(?:hola|buen[oa]s? (?:d[ií]as?|tardes?|noches?))\b/iu.test(reply) ? reply : `Hola, ${greet}. ${reply}`);
/** Demasiados precios seguidos en un mismo párrafo, o demasiados equipos en un mensaje. */
export const crowded = (reply: string) => { const tags = (s: string) => (s.match(/\[\s*P\s*\d+\s*\]/gi) ?? []).length; return tags(reply) > 5 || reply.split('\n').some((l) => tags(l) > 2); };
const CLAIMS = /\b(?:tenemos|tengo|hay|disponibles?|cuestan?|valen?|precio|recomiendo|manejamos|ofrezco|muestro|opcion|opciones|mira)\b/;
/** Textos internos que nunca deben llegarle al cliente. */
export const LEAKS = /\[[^\]\d]{3,}\]|el sistema (?:la|lo|te|calcula|cambia)|etiqueta de precio|\bhandoff\b|needs_human|INSTRUCCIONES DEL NEGOCIO|ESTADO DE LA VENTA|PASO SIGUIENTE|\bINVENTARIO\b|\bCAT[ÁA]LOGO\b/;
const capital = (s: string) => s.replace(/^([¡¿]?\s*)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase());
/** Deja el texto como lo escribiría una persona: sin negritas ni códigos, con un solo saludo en todo el chat y el de la hora correcta. */
export function polish(reply: string, greet: string | null) {
  let s = reply.replace(/\*+/g, '').replace(/\s*:?\s*el sistema la cambia por el valor exacto\.?/gi, '.').replace(/\b[A-Z]{1,2}'(?=[A-Za-z])/g, '').trim();
  if (greet) return greeted(s, greet).replace(/\bbuen[oa]s (?:d[ií]as|tardes|noches)\b/i, (m) => (/^B/.test(m) ? capital(greet) : greet));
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
  // Las frases del cliente pegadas en la respuesta: «Gracias quiero comunicarme con un asesor».
  const text = ` ${bare(reply)} `;
  return fresh.split('\n').map(bare).some((line) => line.length >= 12 && line.split(' ').length >= 3 && text.includes(` ${line} `));
}
/** Casi el mismo mensaje que ya se le envió. */
export function repeats(reply: string, before: string[]) {
  const set = (s: string) => new Set(plain(s).match(/[a-z0-9]{3,}/g) ?? []);
  if (before.some((b) => plain(b).trim() === plain(reply).trim())) return true;
  const a = set(reply);
  return a.size >= 8 && before.some((b) => { const x = set(b); const both = [...a].filter((v) => x.has(v)).length; return both / (a.size + x.size - both) > 0.72; });
}

/** Pide que le recomienden: el asesor recomienda uno concreto, no vuelve a preguntar. */
export const ASKS_ADVICE = /recomiend|recomendar|cu[aá]l (?:es )?(?:me sirve|es (?:bueno|buena|mejor)|me conviene|me aconsejas|me sugieres|vale la pena)|qu[eé] me (?:aconsejas|sugieres|recomiendas)|cu[aá]l (?:me )?(?:llevo|compro|escojo|elijo)|el mejor|la mejor|cu[aá]l es bueno|qu[eé] opinas/i;

// ---------- Respuesta escrita por el código ----------
/** Preguntas que no son de qué producto hay: las responde la IA con la información del negocio. */
const OTHER_TOPIC = /\b(?:donde|direccion|ubicad|horario|abren|cierran|garantia|envi[oa]|domicilio|credito|cuotas|addi|financ|medios de pago|pagar|tarjeta|factura|original|confiable|estafa|descuento|rebaja|parte de pago|recib|bateria|pantalla|procesador|diferencia|compara|gracias|chao)/;
/** Solo saluda: no hay nada que consultar. */
export const ONLY_HELLO = /^(?:\s|[,.;:!?¡¿)(]|\p{Extended_Pictographic}|\b(?:hola+|holi|hey|buen|buena|buenas|buenos|dia|dias|tarde|tardes|noche|noches|como|estas?|estan|que|tal|muy|saludos|feliz)\b)+$/u;
const ASKS_COLOR = /\bque colou?r(?:es)?\b|\bcolores\b|\ben que color/;
const CONFUSED = /\bno (?:te |le |les )?(?:entiendo|entendi|comprendo)\b|\bcomo asi\b|\bque dices?\b/;
const PRICE = /\b(?:precio|cuanto|vale|cuesta|valor|cotiz|tienen?|tienes|hay|disponib|busco|buscando|quiero|necesito|interesad)/;
const listing = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
const colorsOf = (p: Product) => (p.details.match(/Color(?:es)?: ([^.]+)\./)?.[1] ?? '').replace(/, ([^,]+)$/, ' y $1');
function offer(p: Product, color = '') {
  const c = color && hasColor(p, color) ? color : colorsOf(p);
  return `${p.name}${c && !plain(p.name).includes(plain(c)) ? ` en ${c}` : ''} por ${cop(p.price!)}${isUsed(p) ? ' (es un equipo usado, no sellado)' : ''}`;
}
const isApple = (p: Product) => brandOf(p) === 'Apple';
/** Varios equipos: uno por línea, solo nombre y precio. El color, si lo pidió o si es lo que los distingue. */
function menu(list: Product[], color = '') {
  return list.map((p) => {
    const c = color && hasColor(p, color) ? color : list.some((q) => q !== p && q.name === p.name) ? colorsOf(p) : '';
    return `• ${p.name}${c && !plain(p.name).includes(plain(c)) ? ` en ${c}` : ''}${isUsed(p) && !/\busado\b/i.test(p.name) ? ' (usado)' : ''} - ${cop(p.price!)}`;
  }).join('\n');
}
/** «te puedo ofrecer…»: uno en la frase, varios en lista. */
const offers = (list: Product[], color = '') => (list.length < 2 ? `Claro que sí, te puedo ofrecer el ${offer(list[0]!, color)}. ` : `Claro que sí, te puedo ofrecer:\n\n${menu(list, color)}\n\n`);
const NOUN: Record<string, [string, string]> = { Celulares: ['el mejor celular', 'celular'], Computadores: ['el mejor computador', 'computador'], Tablets: ['la mejor tablet', 'tablet'] };
/** «Busco un celular»: pocas opciones, y se le pregunta qué quiere. Con celulares de varias marcas, los iPhone van aparte. */
function firstOptions(w: Wish, fresh: string, shown = '') {
  const noun = w.kinds.length === 1 ? NOUN[w.kinds[0]!] : undefined;
  const apple = noun?.[1] === 'celular' && !w.brands.length ? w.picks.filter(isApple) : [], rest = w.picks.filter((p) => !apple.includes(p));
  const split = apple.length > 0 && rest.length > 0;
  const told = asksInfo(fresh) || /\bpara (?!mi\b|el\b|la\b)/.test(plain(fresh));
  const intro = /\$\s?\d|qué l[oa] quieres usar/.test(shown) ? 'Claro que sí, con gusto.' : noun ? `Claro que sí, te ayudo a encontrar ${noun[0]} para ti.${told ? '' : ` Me gustaría saber qué tipo de ${noun[1]} te interesa y para qué ${noun[1] === 'tablet' ? 'la' : 'lo'} quieres usar.`}` : 'Claro que sí, con gusto te ayudo.';
  return `${intro}\n\nEstas son muy buenas opciones:\n\n${menu((split ? rest : w.picks).slice(0, split ? 2 : 3))}${split ? `\n\nY si prefieres iPhone, te ofrezco:\n\n${menu(apple.slice(0, 2))}` : ''}\n\n¿Cuál te llama más la atención?`;
}
/** Lo que dice la guía interna para esta situación, unido a un equipo que sí está en el inventario. Vacío si no aplica. */
function fromGuide(w: Wish, o: { fresh: string; business?: string; other?: boolean; shown?: string }): string {
  const p = o.other ? null : advicePlay(o.fresh); const text = p ? sayOf(p, o.business ?? '') : '';
  // Pregunta algo del equipo en el que ya quedaron: se le contesta eso, sin cambiarle de equipo.
  if (p && text && w.focus && w.accepted && o.shown && asksInfo(o.fresh) && !PRICE_ASK.test(plain(o.fresh))) return `${text} ¿Seguimos con el ${w.focus.name}?`;
  if (p?.area === 'compra' && text && w.focus && w.accepted && OTHER_TOPIC.test(plain(o.fresh))) return `${text} ¿Seguimos con el ${w.focus.name}?`;
  if (!p || !text || w.over || w.cheapest || (w.accepted && (o.shown || !asksInfo(o.fresh))) || w.budget) return '';
  // Si el consejo habla de 8 GB de RAM, el equipo que acompaña tiene que cumplirlo.
  const ram = (x: Product) => Number(/\b(\d{1,2})\s*\/\s*\d{2,4}\s*(?:gb|tb)/i.exec(x.name)?.[1] ?? 99);
  const fits = !w.model && /\b8 GB de RAM/.test(text) ? w.picks.filter((x) => ram(x) >= 8) : w.picks;
  const a = w.missing || w.model ? w.picks[0] : fits[0];
  if (!a && w.picks.length) return `${text} ${p.ask}`;
  const technical = ['uso', 'datos técnicos', 'comparar', 'otros equipos'].includes(p.area);
  // Cosas que el inventario no dice de cada equipo (resistencia, lápiz, tamaño…): se explica, sin dar a entender que ese equipo lo cumple.
  const unknown = p.area === 'datos técnicos' || ['resistente', 'agua', 'pequeno', 'grande', 'seguridad_uso', 'salud', 'musica', 'viajes', 'negocio_pos', 'lapiz', 'tablet_sim', 'reloj', 'cargador', 'cable', 'protector', 'cancelacion', 'juego_ps', 'control'].includes(p.id);
  if (!a && w.missing) return asksInfo(o.fresh) ? `${text} ${p.ask}` : '';
  if (a && w.missing) return technical && asksInfo(o.fresh) ? `${text} De lo que puedo mostrarte ya, lo más parecido al ${w.missing} es el ${offer(a, w.color)}. ${p.ask}` : '';
  if (a && w.model) {
    if (asksInfo(o.fresh)) return `${text} ${p.ask}`;
    if (p.area === 'conversación' && !['recomienda', 'no_sabe'].includes(p.id)) return `${text} ${p.ask}`;
    // Ya se sabe qué equipo le interesa: no se le vuelve a preguntar.
    return p.id === 'descuento' ? `${text} ¿Cuánto tenías pensado invertir en el ${a.name}?` : p.area === 'compra' && OTHER_TOPIC.test(plain(o.fresh)) ? `${text} ¿Seguimos con el ${a.name}?` : '';
  }
  if (a && technical && unknown) return `${text} ${p.ask}`;
  if (a && ['recomienda', 'no_sabe'].includes(p.id)) return '';
  if (a) return technical ? `${text} Una buena opción para ti es el ${offer(a)}. ¿Te gusta esa opción o quieres ver otra?` : OTHER_TOPIC.test(plain(o.fresh)) || p.area === 'conversación' ? `${text} ${p.ask}` : '';
  return `${text} ${p.ask}`;
}
/** «Ya habíamos quedado en…», «ya no les compro nada»: se perdió el hilo. Se pide disculpas y se retoma el equipo. */
export const LOST = /\bya (?:habiamos quedado|quedamos|te (?:lo |la )?(?:habia )?dije|les dije|lo dije)|\bquedamos en que\b|\bte acabo de decir|\bya no (?:les |te |le |lo |la |voy|quiero|compro|me interesa)/;
const DISCOUNT = /\b(?:rebaj\w*|descuent\w*|ultimo precio|mejor precio|me l[oa] dej\w*|menos precio|promocion)\b/;
/** El color que escogió, de los que tiene ese equipo («sky blue», «starlight»). */
export function toneOf(p: Product, text: string) {
  const list = (p.details.match(/Color(?:es)?: ([^.]+)\./)?.[1] ?? '').split(/,\s*/).filter(Boolean), t = plain(text);
  return list.find((c) => t.includes(plain(c))) ?? list.find((c) => !!colorIn(text) && colorIn(c) === colorIn(text)) ?? '';
}
/** Ya hay un equipo elegido: se responde sobre ese y nunca se vuelve a preguntar qué busca. Vacío si este mensaje es de otra cosa. */
function agreed(w: Wish, t: string, o: { other?: boolean; again?: boolean; tone?: string }): string {
  const p = w.focus; if (!p || w.missing && !w.accepted) return '';
  const now = toneOf(p, t), tone = now || o.tone || '', name = `${p.name}${tone ? ` en ${tone}` : ''}`, price = cop(p.price!), alt = w.alternative;
  if (LOST.test(t)) return `Tienes toda la razón, discúlpame. Ya tengo claro que te interesa el ${name}, que está en ${price}. ¿Quieres que lo dejemos listo?`;
  if (DISCOUNT.test(t) && budgetIn(t) === null && !/\$\s?\d/.test(t)) return o.other ? '' : `Entiendo, todos buscamos el mejor precio. El ${name} está en ${price}. ¿Cuánto tenías pensado invertir?${alt ? ` Si prefieres algo más económico, también te puedo mostrar el ${offer(alt)}.` : ''}`;
  if (/\b(?:muy|tan|esta|que) car[oa]s?\b|\bcostos[oa]s?\b|no me alcanza/.test(t)) return alt ? `Te entiendo, es una compra importante. Algo parecido y más económico es el ${offer(alt)}. ¿Te sirve esa opción o seguimos con el ${p.name}?` : `Te entiendo, es una compra importante. ¿Qué presupuesto tienes en mente para el ${p.name}?`;
  if (PRICE_ASK.test(t) && (o.again || o.other)) return o.again ? `Te confirmo el precio: ${price} por el ${name}. ¿Lo quieres o prefieres ver otra opción?` : `El ${name} está en ${price}. ¿Quieres que lo dejemos listo?`;
  if (now && !PRICE_ASK.test(t) && t.length < 60) return `Perfecto, el ${name} está en ${price}. ¿Quieres que lo dejemos listo?`;
  return '';
}
/**
 * Responde con lo que hay en el inventario cuando la IA no pudo: siempre habla de lo que pidió el cliente.
 * Vacío si lo que pregunta no es de producto; entonces no se inventa nada.
 */
export function compose(w: Wish, o: { name: string; greet: string | null; fresh: string; /** Otra forma de decirlo, si lo primero ya se le envió. */ other?: boolean; /** Pidió una recomendación: uno solo, no una lista. */ advice?: boolean; /** Lo último que se le envió. */ shown?: string; /** Datos del negocio, para las respuestas de la guía interna que los usan. */ business?: string; /** El color que ya había escogido. */ tone?: string; /** Vuelve a preguntar el precio que ya se le dio. */ again?: boolean }): string {
  const t = plain(o.fresh);
  const hello = o.greet ? `Hola${o.name ? `, ${o.name}` : ''}, ${o.greet}. Te comunicas con ALVAGARA. ` : o.name ? `${o.name}, ` : '';
  const say = (s: string) => `${hello}${o.greet || !o.name ? s : s[0]!.toLowerCase() + s.slice(1)}`;
  if (CONFUSED.test(t)) return say('Disculpa, no me expliqué bien. ¿Buscas algún equipo en especial o necesitas ayuda con otra cosa?');
  if (o.greet && ONLY_HELLO.test(t)) return `Hola${o.name ? `, ${o.name}` : ''}, ${o.greet}. Te comunicas con ALVAGARA y estamos encantados de ayudarte en lo que necesites. Cuéntame, ¿qué estás buscando o en qué te puedo colaborar?`;
  const settled = agreed(w, t, o); if (settled) return say(settled);
  if (w.outside && !w.outsideAsked) { const p = advicePlay(o.fresh); return say(p?.area === 'otros equipos' ? `Claro que sí, con gusto te ayudo. ${p.say} ${p.ask}` : 'Claro que sí, con gusto te ayudo con eso. Cuéntame, ¿para qué lo necesitas y para cuándo?'); }
  if (w.outside) return say('Perfecto, con eso ya tengo una buena idea de lo que necesitas. ¿Quieres que te confirme precio y disponibilidad?');
  // Dos dudas frecuentes que se pueden atender sin afirmar ningún dato.
  if (/\b(?:muy|tan|esta) car[oa]s?\b|\bcostos[oa]s?\b|no me alcanza/.test(t)) {
    const low = (w.budget || w.accepted) && w.picks.length ? [...w.picks].sort((x, y) => x.price! - y.price!)[0]! : null;
    return say(low ? `Te entiendo, es una compra importante. De lo que se ajusta a lo que buscas, lo más económico es el ${offer(low)}. ¿Te sirve esa opción o miramos otra?` : 'Te entiendo, es una compra importante y quieres que valga la pena. ¿Qué presupuesto tienes en mente? Así te muestro la opción que mejor se ajusta.');
  }
  if (/\bconfiables?\b|me da (?:miedo|desconfianza)|\bdesconfi/.test(t)) return say('Es normal tener esa duda antes de comprar, y me alegra que preguntes. ¿Qué es lo que más te preocupa: el equipo, el pago o la entrega?');
  const guided = fromGuide(w, o); if (guided) return say(guided);
  if (w.insists || w.outside || (OTHER_TOPIC.test(t) && !w.missing)) return '';
  const absent = w.also.filter((x) => /NO APARECE/.test(x)).map((x) => `el ${x.split(':')[0]}`);
  if (!w.picks.length && w.missing) return say(`Sobre ${absent.length > 1 ? `${listing(absent)}, te los` : `el ${w.missing}, te lo`} confirmo aparte. ¿Para cuándo lo necesitas?`);
  if (!w.picks.length && w.kinds.length && !o.greet) return say('Perfecto, con eso ya tengo una buena idea de lo que necesitas. ¿Quieres que te confirme precio y disponibilidad?');
  if (!w.picks.length) return o.greet && t.length < 40 && !t.includes('?') && !w.kinds.length && !w.model ? `${hello}Cuéntame, ¿qué estás buscando o en qué te puedo colaborar?` : '';
  const [first, b] = w.picks as [Product, Product?];
  // «De lo que te mostré»: el mismo que se le acaba de recomendar, no otro.
  const a = ((o.other || o.advice) && o.shown && w.picks.find((p) => o.shown!.includes(p.name))) || first;
  if (w.accepted && b) return say(`Claro que sí, mira:\n\n${menu(w.picks.slice(0, 3), colorIn(t))}\n\n¿Cuál te gustaría llevar?`);
  if (w.accepted && o.other) return say(`El ${offer(a, colorIn(t) || w.color).replace(' por $', ' está en $')}. ¿Quieres que lo dejemos listo?`);
  if (w.accepted) return say(`Claro, te puedo ofrecer el ${offer(a, colorIn(t) || w.color)}. ¿Te gustaría llevar ese o quieres que veamos otra opción?`);
  if (w.model && !w.missing && ASKS_COLOR.test(t) && colorsOf(a)) return say(`El ${a.name} está en ${colorsOf(a)}. ¿Cuál te gusta más, o quieres ver otra opción?`.replace(colorsOf(a).includes(' y ') ? '\u0000' : 'Cuál te gusta más, o', 'Te gusta ese color o'));
  if (w.cheapest) return say(`La opción más económica que te puedo mostrar es el ${offer(a)}. ¿Te sirve esa o me cuentas qué presupuesto tienes en mente?`);
  if ((o.other || o.advice) && !w.over) return w.missing ? '' : say(`${o.other ? 'De lo que te mostré, yo' : 'Yo'} te recomiendo el ${offer(a, w.color)}. ¿Te gustaría ese o buscamos otra opción?`);
  if (w.missing && w.also.some((x) => /sí está/.test(x))) return say(`${offers(w.picks.slice(0, 3))}Sobre ${listing(absent)}, te lo confirmo aparte. ¿Cuál te interesa más?`);
  if (w.missing && absent.length > 1) return say(`Sobre ${listing(absent)}, te los confirmo aparte. Lo más parecido que puedo mostrarte ya es el ${offer(a, w.color)}. ¿Te sirve esa opción mientras tanto?`);
  if (w.missing) return say(`Sobre el ${w.missing}, te lo confirmo aparte. Lo más parecido que puedo mostrarte ya es el ${offer(a, w.color)}. ¿Quieres que te confirme el precio del ${w.missing}, o te asesoro según para qué lo vas a usar?`);
  if (w.model && absent.length) return say(`${offers(w.picks.slice(0, 3), w.color)}Sobre ${listing(absent)}, te lo confirmo aparte. ¿Cuál te interesa más?`);
  if (w.model) return w.picks.length > 1 ? say(`${offers(w.picks.slice(0, 3), w.color)}¿Cuál te gusta más?`) : say(`Claro que sí, te puedo ofrecer el ${offer(a, w.color)}. ¿Te gusta ese o quieres ver otra opción?`);
  if (w.over) { const fits = w.budget ? w.picks.find((p) => p !== a && p.price! <= w.budget! * 1.05) : undefined; return say(`Lo que más se acerca a lo que buscas es el ${offer(a)}, que se pasa un poco de tu presupuesto.${fits ? ` Dentro de tu presupuesto te puedo mostrar el ${offer(fits)}.` : ''} ¿Cuál te interesa más?`); }
  if (w.budget && !w.over) return say(b ? `Con tu presupuesto te recomiendo estas opciones:\n\n${menu(w.picks.slice(0, 3))}\n\n¿Cuál te gusta más?` : `Con tu presupuesto te recomiendo el ${offer(a)}. ¿Te gusta esa opción?`);
  // Esa lista ya la vio: se le recomienda uno, no se le repite.
  if (b && o.shown?.includes(`• ${first.name}`)) return say(`De lo que te mostré, yo te recomiendo el ${offer(first, w.color)}. ¿Te gustaría ese o buscamos otra opción?`);
  if (b) return say(firstOptions(w, o.fresh, o.shown));
  return say(`Para lo que buscas te puedo mostrar el ${offer(a)}. ¿Te gusta esa opción?`);
}

/** Dato del negocio que el administrador escribió en «Datos del negocio», por el título de su línea. */
function factOf(business: string, title: RegExp) {
  const line = business.split('\n').find((l) => title.test(plain(l.split(':')[0] ?? '')) && l.includes(':'));
  return line ? line.slice(line.indexOf(':') + 1).trim().split(/\.\s+(?=[A-ZÁÉÍÓÚ])/)[0]!.replace(/\.$/, '') : '';
}
/** Dirección, horario y formas de pago, tal como están escritos. Vacío si pregunta otra cosa o el dato no está. */
export function faq(fresh: string, business: string): string {
  const t = plain(fresh); if (t.length > 120) return '';
  const where = /\bdonde (?:quedan|queda|estan|esta|se ubican|es)\b|\bdireccion\b|\bubica/.test(t), when = /\bhorarios?\b|\b(?:a que hora|hasta que hora)\b|\b(?:abren|cierran|atienden)\b/.test(t), pay = /\b(?:medios?|formas?|metodos?) de pago\b|\b(?:reciben|aceptan) (?:tarjetas?|nequi|daviplata|efectivo|transferencias?)/.test(t);
  const address = where ? factOf(business, /^direccion/) : '', hours = where || when ? factOf(business, /^horario/) : '', pays = pay ? factOf(business, /^(?:formas?|medios?) de pago/) : '';
  if ((where && !address) || (when && !hours) || (pay && !pays) || !(where || when || pay)) return '';
  return [address ? `Estamos en ${address}.` : '', hours ? `Atendemos ${hours}.` : '', pays ? `Recibimos ${pays}.` : '', where || when ? '¿Te gustaría venir a ver algún equipo en especial?' : '¿Qué equipo te interesa?'].filter(Boolean).join(' ').replace(/\bm\.\./g, 'm.');
}
/**
 * El código ya sabe qué contestar: sale al instante y sin gastar el cupo diario de la IA, que se guarda para lo que de verdad
 * la necesita (recomendar, comparar, resolver dudas).
 */
export function direct(w: Wish, fresh: string, advice: boolean) {
  const t = plain(fresh);
  if (ONLY_HELLO.test(t) || CONFUSED.test(t) || (w.outside && (!w.outsideAsked || !asksInfo(fresh)))) return true;
  if (/^(?:muchas |mil )?gracias\b.{0,25}$|^(?:chao|adios|hasta luego|feliz (?:dia|tarde|noche))\b.{0,25}$/.test(t.trim())) return true;
  if (w.model && !w.missing && w.exact.length && ASKS_COLOR.test(t) && t.length < 60) return true;
  // Pregunta cómo es o para qué sirve: lo asesora la IA, con investigación. Si no responde, sale la guía interna.
  if (asksInfo(fresh) && !PRICE_ASK.test(t)) return false;
  // Ya eligió un equipo: precio, color, rebaja o «ya habíamos quedado» se contestan con los datos de ese equipo.
  if (w.focus && (LOST.test(t) || DISCOUNT.test(t) || PRICE_ASK.test(t) || (!!toneOf(w.focus, fresh) && t.length < 60))) return true;
  // Otra cosa sobre ese equipo (garantía, envío, una duda): la responde la IA.
  if (w.accepted) return !OTHER_TOPIC.test(t) && (t.length < 60 || PRICE.test(t));
  // «Quiero un Samsung y un iPhone 17»: pide varias cosas y hay que responder por todas.
  if (OTHER_TOPIC.test(t) || advice || brandsAsked(fresh).length > 1) return false;
  // «Busco un celular», sin más: saludo, pocas opciones y la pregunta. Si dijo para qué o cómo lo quiere, lo asesora la IA.
  if (w.picks.length > 1 && !w.model && !w.missing && !w.budget && !w.newest && !w.color && !w.refused.length && kindsAsked(fresh).length === 1 && w.kinds.length === 1 && NOUN[w.kinds[0]!] && t.length < 90 && PRICE.test(t) && !/\b(?:para (?!mi\b)|con\b|otr[oa]s?\b|barat|economic|gama|mejor|grande|pequen|liviano|usad|segunda)/.test(t)) return true;
  return !!w.missing || w.cheapest || w.over || (!!w.model && w.exact.length > 0 && (PRICE.test(t) || t.length < 40));
}

/** Pide un precio o una cotización. «¿Cuánto dura la batería?» no es un precio. */
export const PRICE_ASK = /\b(?:precios?|cotiz\w*|valor|en cuanto|que vale)\b|\bcuanto (?:vale|valen|cuesta|cuestan|sale|salen|es|seria|cobran|piden)\b|\bcuanto\s*\??\s*$/;
export const YES = /^\s*(?:si|dale|claro|listo|ok|okay|bueno|porfa|por favor|de una|perfecto|confirmame|confirmalo)\b/;
/** Lo que Respi pregunta antes de pasar un producto que no está en la lista. */
const OFFERS_CHECK = /te confirme (?:el )?(?:precio|.{0,40}\?)/;
/**
 * Asesorar siempre se puede; el chat pasa a una persona solo cuando pide el PRECIO de algo que no está en la lista,
 * acepta que se lo confirmen, o insiste en que es justo ese. Si pregunta cómo es o para qué sirve, Respi lo asesora.
 */
export function needsPrice(w: Wish, turns: Line[]): boolean {
  const last = turns.map((x) => x.out).lastIndexOf(true);
  const fresh = plain(turns.slice(last + 1).map((x) => x.body).join('\n')), ours = last >= 0 ? plain(turns[last]!.body) : '';
  const price = PRICE_ASK.test(fresh), yes = OFFERS_CHECK.test(ours) && YES.test(fresh) && fresh.length < 60;
  if (w.outside) {
    if (!w.outsideAsked) return false; // La primera vez hace una pregunta: así la persona recibe el pedido claro.
    const first = turns.findIndex((x) => !x.out && plain(x.body).includes(w.outside));
    return w.company || yes || turns.slice(first).some((x) => !x.out && PRICE_ASK.test(plain(x.body)));
  }
  if (yes && /confirme precio y disponibilidad/.test(ours)) return true;
  if (price && w.kinds.length && !w.picks.length && !w.model) return true; // El precio de un tipo de producto del que no hay ninguno en la lista.
  if (!w.missing) return false;
  if (w.also.some((x) => /sí está/.test(x))) return w.insists && !asksInfo(fresh); // También pidió algo que sí hay: primero se le responde eso.
  // Ya se le dio el precio del parecido: si pregunta «¿y cuánto vale?» sin decir cuál, es el que pidió.
  if (price) return !w.accepted || (/\$\s?\d/.test(ours) && !colorIn(fresh));
  return yes || /\bconsig(?:u|o|a)|\baverigu|\bconfirma(?:me|s|r)/.test(fresh) || (w.insists && !asksInfo(fresh));
}

/** Lo que la IA tiene que saber del pedido, en palabras. */
export function wishText(w: Wish, /** Ya se le dio su precio. */ told = false): string {
  const out: string[] = []; const names = w.picks.map((p) => p.name).join('; ');
  if (w.model && !w.missing) out.push(`- Pidió: ${w.model.label}${w.color ? ` en ${w.color}` : ''}. SÍ está en INVENTARIO: háblale de ese${told ? '' : ' y dale su precio'}.`);
  if (w.focus && told) out.push('- YA SABE de qué equipo hablan, su precio, su estado y su color: no se los repitas si no los pregunta. Di «este celular» o «este equipo» en vez del nombre completo.');
  if (w.focus && !w.model) out.push(`- No le preguntes otra vez qué busca.`);
  if (w.accepted && told) out.push(`- Siguen hablando de: ${names}.`);
  else if (w.accepted) out.push(`- Siguió con lo que le mostraste: ${names}. Dale el precio y los detalles de ese${w.missing ? `; ya no hables del ${w.missing}` : ''}.`);
  else if (w.missing) out.push(`- Pidió: ${w.missing}. ESO EXACTO NO APARECE en el inventario. No digas que lo tienes, ni que no hay, ni lo cambies por otro sin avisar: dile que el ${w.missing} se lo confirmas aparte, ${names ? `muéstrale lo más parecido (${names}) aclarando en qué se diferencia, y pregúntale si quiere que le confirmes el precio del que pidió` : 'y pregúntale para cuándo lo necesita'}. Si pregunta cómo es o para qué sirve, ASESÓRALO igual sobre el ${w.missing} con la INVESTIGACIÓN EN INTERNET y la GUÍA DE ASESORÍA, sin dar su precio.`);
  if (w.also.length) out.push(`- Nombró varios equipos; respóndele por todos en el mismo mensaje: ${w.also.join('; ')}.`);
  if (w.outside) out.push(`- Pidió: ${w.outside}. No es un producto de la lista: no le pidas especificaciones técnicas ni le ofrezcas otra cosa. Asesóralo con la GUÍA DE ASESORÍA y hazle UNA pregunta sencilla.`);
  if (w.newest && names) out.push(`- Quiere lo más nuevo. Lo más nuevo del inventario es: ${names}. No le ofrezcas generaciones anteriores.`);
  if (w.cheapest && names) out.push(`- Quiere algo más económico y ya vio lo más barato: ${w.picks[0]!.name}. Díselo con amabilidad y pregúntale su presupuesto. No digas que se pasa.`);
  if (w.sealed) out.push('- Lo quiere NUEVO: no le ofrezcas usados.');
  if (w.refused.length) out.push(`- NO le gusta: ${w.refused.join(', ')}. No se lo vuelvas a ofrecer.`);
  if (w.budget && names && !w.model) out.push(w.over ? `- Ya dijo su presupuesto: no se lo preguntes. Lo que busca se pasa un poco: díselo con franqueza y ofrécele también lo mejor que sí le alcanza. Opciones: ${names}.` : `- Ya dijo su presupuesto: no se lo preguntes. Le alcanza para: ${names}. Recomiéndale una de esas.`);
  if (w.picks.some(isUsed)) out.push('- Los equipos que dicen «usado» NO son nuevos ni sellados: nunca digas que lo son. Si pregunta, dile que son usados y su salud de batería.');
  return out.join('\n');
}
