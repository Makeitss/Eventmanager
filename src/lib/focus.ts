// De qué equipo se está hablando. Sigue toda la conversación: lo que el cliente nombra («la mac air de 15»), lo que se le
// recomendó y aceptó («sí me gusta, ¿qué precio tiene?») y lo que deja atrás. Sirve para cualquier producto del inventario,
// no solo celulares. Así Respi no vuelve a preguntar qué busca cuando ya habían quedado en un equipo.
import { asksInfo } from './playbook';
import { brandOf, kindOf, kindsAsked, tokens, VARIANTS, type Product } from './inventory';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Palabras que están en los nombres pero no dicen cuál producto es. */
const NOISE = new Set('pulgada pulgadas wifi esim sim lte fhd ddr ram tipo windows core de con lapiz teclado wcc mm generacion original negro blanco azul gris verde rosa plateado silver grey gray sellado nuevo usado garantia unidad'.split(' '));
const BRANDS = new Set('apple lenovo samsung xiaomi dell msi sony nintendo asus acer hp motorola google poco huawei honor oppo sail jbl microsoft'.split(' '));
/** Solas no bastan: «control», «portátil» o «tab» no dicen cuál. */
const WEAK = new Set('portatil control juego idea one tab tablet tableta pad series serie galaxy redmi computador reloj mario gamer'.split(' '));
const words = (s: string) => tokens(s).filter((w) => /^[a-z]/.test(w) && !/\d/.test(w) && w.length >= 2 && !NOISE.has(w));
const variantsIn = (s: string) => [...new Set(tokens(s).filter((w) => VARIANTS.has(w) && w !== 'se'))];
const num = (s: string) => Number(s.replace(',', '.'));
/** Pantalla en pulgadas: «15 pulgadas», «15"» o el «14» suelto al final del nombre. */
const sizeOf = (p: Product) => { const t = plain(p.name); const m = /(\d{1,2}(?:[.,]\d)?)\s*(?:pulg|"|'')/.exec(t) ?? (kindOf(p) === 'Computadores' ? /\s(1[0-7])\s*$/.exec(t) : null); return m ? num(m[1]!) : null; };
const capsOf = (s: string) => [...plain(s).matchAll(/(?<!\d)(64|128|256|512)(?!\d)|(\d)\s*tb\b/g)].map((m) => m[1] ?? `${m[2]}tb`);
const sizesSaid = (t: string) => [...t.matchAll(/(\d{1,2}(?:[.,]\d)?)\s*(?:pulg\w*|"|'')|\b(?:de|la|el|una|un)\s+(1[0-7])\b(?!\s*(?:gb|gigas?|ram|mil|cuotas|meses|dias|\/|[.,]\d))/g)].map((m) => num(m[1] ?? m[2]!));
/** «Mac», «mac book», «macbok»: todos son un MacBook. */
export const spellMac = (s: string) => s.replace(/\bmac\s*boo?ks?\b|\bmacs?\b(?!\s*(?:mini|os|studio)\b)/gi, 'MacBook');

/** Deja los que cumplen lo que dijo (tamaño, versión, chip, capacidad). `exact`: todo lo que dijo se cumple. */
function narrow(list: Product[], text: string): { list: Product[]; exact: boolean; told: boolean } {
  const t = plain(text); let exact = true, told = false, left = list;
  const keep = (fits: (p: Product) => boolean) => { told = true; const next = left.filter(fits); if (next.length) left = next; else exact = false; };
  const v = variantsIn(text); if (v.length) keep((p) => (v.includes('air') && v.includes('pro') ? v.some((x) => variantsIn(p.name).includes(x)) : v.every((x) => variantsIn(p.name).includes(x)))); // «¿Air o Pro?» nombra los dos.
  const sizes = sizesSaid(t); if (sizes.length && left.some((p) => sizeOf(p))) keep((p) => sizes.some((s) => { const own = sizeOf(p); return own !== null && Math.floor(own) === Math.floor(s); }));
  const chip = t.match(/\b(?:m[1-9]|i[3579])\b/g); if (chip) keep((p) => chip.some((c) => plain(p.name).includes(c)));
  const caps = capsOf(t); if (caps.length) keep((p) => caps.some((c) => capsOf(p.name).includes(c)));
  return { list: left, exact, told };
}
/** Productos que nombra un texto, sin los celulares (esos se reconocen por su modelo). `exact`: está tal como lo dijo. */
function match(text: string, stock: Product[]) {
  const said = new Set(words(text)); if (!said.size) return null;
  const scored = stock.filter((p) => kindOf(p) !== 'Celulares').map((p) => {
    const hit = [...new Set(words(p.name))].filter((w) => said.has(w) && !VARIANTS.has(w));
    return { p, hit, strong: hit.filter((w) => !BRANDS.has(w) && !WEAK.has(w)).length, all: hit.length };
  }).filter((x) => x.strong || x.all >= 2);
  if (!scored.length) return null;
  const best = Math.max(...scored.map((x) => x.strong * 3 + x.all));
  const top = scored.filter((x) => x.strong * 3 + x.all === best);
  return { ...narrow(top.map((x) => x.p), text), hit: top[0]!.hit };
}
/** Los que nombra. Vacío si no nombra ninguno o si pide una versión que no está. */
export function namedProducts(text: string, stock: Product[]): Product[] { const m = match(spellMac(text), stock); return m?.exact ? m.list : []; }
const NICE: Record<string, string> = { macbook: 'MacBook', ipad: 'iPad', airpod: 'AirPods', msi: 'MSI', dell: 'Dell' };
/** Nombró un equipo en una versión que no está («MacBook Air de 17 pulgadas»): cómo se llama y lo más parecido. */
export function missingVersion(text: string, stock: Product[]): { label: string; near: Product[] } | null {
  const said = spellMac(text), m = match(said, stock); if (!m || m.exact || !m.told) return null;
  const up = (w: string) => NICE[w] ?? w[0]!.toUpperCase() + w.slice(1), size = sizesSaid(plain(said))[0];
  const cap = capsOf(said)[0];
  return { label: [...m.hit, ...variantsIn(said)].map(up).join(' ') + (size ? ` de ${size} pulgadas` : '') + (cap ? ` de ${/tb$/.test(cap) ? cap.replace('tb', ' TB') : `${cap} GB`}` : ''), near: m.list };
}

export interface Focus { picks: Product[]; /** El cliente lo eligió o siguió con él, no solo se le mostró. */ since: number }
const REFERS = /\b(?:me gusta|me interesa|me sirve|me convence|ese|esa|este|esta|precio|cuanto|vale|cuesta|valor|lo quiero|la quiero|lo llevo|la llevo|comprar(?:lo|la)?|rebaja|descuento|el primero|la primera|el segundo|la segunda|dale|listo|de una|perfecto|que colou?r(?:es)?)\b|^\s*(?:si|ok|bueno)\b/;
const REJECTS = /\bno me (?:gusta|convence|sirve|interesa)|\b(?:otro|otra|otros|otras)\b|\bdiferente|\bmas (?:barat|economic)|\balgo (?:mejor|mas)|\bprefiero\b/;
const LEADS = /\b(?:(?:te|yo te) recomiendo|te recomendaria|una buena opcion para ti es|me quedaria con|te puedo ofrecer)\s+(?:el|la|un|una|los|las)\s+/;
const OWN = /\b(?:tengo|uso|tenia|para|con)\s+(?:un|una|el|la|mi|los|las)\s+(?:macbook|ipad|reloj|watch|portatil|computador|tablet)\b/g;
const REFUSED = /\b(?:no (?:me gustan?|quiero|busco)|nada de|que no sea|no)\s+(?:(?:el|la|un|una|los|las|ese|esa)\s+)?(?:macbook|ipad|dell|lenovo|msi|watch)\b[^,.;\n]*/g;

/**
 * `byModel` reconoce los celulares por su modelo exacto. `lines` va del más antiguo al más nuevo.
 * Null si todavía no hay un equipo del que se esté hablando, o si el cliente cambió de tema.
 */
export function focusOf(lines: { out: boolean; body: string }[], stock: Product[], byModel: (text: string) => Product[]): Focus | null {
  const named = (text: string) => { const phones = byModel(text); return phones.length ? phones : namedProducts(text, stock); };
  let context: string[] = []; // El tipo de producto del que se habla.
  let cur: Product[] = [], shown: Product[] = [], lead = false, since = -1;
  const take = (list: Product[], i: number) => { cur = list; since = i; };
  lines.forEach((x, i) => {
    const body = spellMac(x.body);
    if (x.out) {
      const at = LEADS.exec(plain(body));
      // «Te recomiendo el X… ¿o prefieres el Y?»: si dice que sí, es el X.
      const first = at ? named(body.slice(at.index + at[0].length).split(/[,;:.](?!\d)|\bporque\b|\bpor \$| y el | o el /)[0]!) : [];
      lead = first.length > 0 && first.length <= 2;
      shown = lead ? first : [...new Set(body.split(/[,;.?](?!\d)| y (?:el|la) | o (?:el|la) /).flatMap((part) => { const n = named(part); return n.length <= 3 ? n : []; }))].slice(0, 4);
      return;
    }
    const t = plain(body).replace(OWN, ' ').replace(REFUSED, ' ');
    const kinds = kindsAsked(t);
    if (kinds.length) context = kinds;
    // «La Lenovo», hablando de tablets: las Lenovo de ese tipo.
    const brand = words(t).find((w) => BRANDS.has(w)), only = brand && t.length < 40 && context.length && !context.includes('Celulares') ? stock.filter((p) => context.includes(kindOf(p) ?? '') && words(p.name).includes(brand)) : [];
    const exact = named(t), said = (exact.length || only.length > 4 ? exact : only).filter((p) => !kinds.length || kinds.includes(kindOf(p) ?? '') || kinds.every((k) => k === 'Celulares'));
    if (said.length) {
      // Repite el mismo con menos detalle («el valor de la mac»): sigue siendo el que ya habían elegido.
      const kept = cur.filter((p) => said.includes(p)), seen = shown.filter((p) => said.includes(p));
      return take(kept.length && kept.length < said.length ? kept : !cur.length && seen.length && seen.length < said.length ? seen : said, i);
    }
    const base = cur.length > 1 ? cur : cur.length ? [] : shown;
    if (base.length && !REJECTS.test(t)) { const n = narrow(base, t); if (n.told && n.exact && n.list.length < base.length) return take(n.list, i); }
    if (kinds.length && !cur.some((p) => kinds.includes(kindOf(p) ?? ''))) return take([], i); // Cambió de tema.
    if (REJECTS.test(t)) return take([], i);
    const order = /\b(?:el|la) (?:primer[oa]|segund[oa])\b/.exec(t);
    if (order && shown.length > 1) { const p = shown[/segund/.test(order[0]) ? 1 : 0]; if (p) return take([p], i); }
    // «El pixel», de los que se le mostraron: la palabra que solo tiene ese.
    const alone = shown.filter((p) => words(p.name).some((w) => w.length > 3 && !/\d/.test(w) && words(t).includes(w) && !shown.some((q) => q !== p && words(q.name).includes(w))));
    if (shown.length > 1 && alone.length === 1) return take(alone, i);
    if (!shown.length || !(REFERS.test(t) || (shown.length === 1 && asksInfo(t))) || kinds.length) return;
    // Ya había uno y se le mostró otro: solo cambia si dice que ese le gusta.
    if (!cur.length || (lead && !shown.some((p) => cur.includes(p)) && /\bme (?:gusta|interesa|convence|sirve)\b|\b(?:ese|esa|este|esta)\b|\bdale\b/.test(t))) take(shown, i);
  });
  return cur.length && cur.length <= 4 ? { picks: cur, since } : null;
}

/** Uno parecido que cuesta menos, para cuando le parece caro. */
export function cheaperThan(p: Product, stock: Product[]): Product | null {
  const same = stock.filter((x) => x.price !== null && x.price >= 1000 && x.price < p.price! && kindOf(x) === kindOf(p));
  const brand = same.filter((x) => brandOf(x) === brandOf(p));
  return (brand.length ? brand : same).sort((a, b) => b.price! - a.price!)[0] ?? null;
}
