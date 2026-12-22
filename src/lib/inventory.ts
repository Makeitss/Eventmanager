import { z } from 'zod';

const short = (max: number) => z.string().trim().max(max);
export const product = z.object({
  name: short(150).min(1, 'Escribe el nombre del producto'),
  category: short(80),
  /** En pesos. Respi puede darlo, pero la cifra la escribe el código (quote). */
  price: z.number().int().min(0).max(10_000_000_000).nullable(),
  /** Otros precios, tal como vienen: «Mayorista: 4.500.000». Solo para el equipo: Respi nunca los recibe. */
  otherPrices: short(300),
  available: z.boolean().nullable(),
  stock: z.number().int().min(0).max(1_000_000).nullable(),
  details: short(600),
});
export type ProductData = z.infer<typeof product>;
export interface Product extends ProductData { id: string }
export const MAX_PRODUCTS = 2000;
export const productInput = product.extend({ id: z.string().uuid().optional() });
export const importInput = z.object({ items: z.array(product).min(1).max(MAX_PRODUCTS), replace: z.boolean() });
export const removeInput = z.object({ id: z.string().uuid() });

// ---------- Tablas (Excel, CSV) ----------
export const ROLES = { name: 'Nombre', price: 'Precio', other: 'Otro precio', stock: 'Existencias', category: 'Categoría', detail: 'Detalle', ignore: 'No usar' } as const;
export type Role = keyof typeof ROLES;
export interface Mapping { header: number; roles: Role[] }
const cell = z.string().max(500);
export const tableInput = z.object({ rows: z.array(z.array(cell).max(40)).min(1).max(15) });
export const CHUNK = 1800;
export const textInput = z.object({ text: z.string().min(1).max(CHUNK * 2) });
export interface Organized { items: ProductData[]; doubtful: string[] }

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** «$4.800.000», «4,800,000.00», «4800000» o «4,8 millones» → 4800000. */
export function money(value: string): number | null {
  const s = plain(value).replace(/cop|\$|\s/g, '');
  const millions = /^(\d+(?:[.,]\d+)?)(?:millones|millon|m)$/.exec(s);
  if (millions) return Math.round(parseFloat(millions[1]!.replace(',', '.')) * 1_000_000);
  const thousands = /^(\d+)(?:mil|k)$/.exec(s);
  if (thousands) return Number(thousands[1]) * 1000;
  if (/^\d{1,3}(?:[.,']\d{3})+(?:[.,]\d{1,2})?$/.test(s)) return Number(s.replace(/[.,]\d{1,2}$/, '').replace(/\D/g, ''));
  return /^\d+(?:[.,]\d+)?$/.test(s) ? Math.round(parseFloat(s.replace(',', '.'))) : null;
}
/** Existencias: un número o palabras como «sí» y «agotado». Lo que no se entiende queda sin confirmar. */
export function availability(value: string): Pick<ProductData, 'available' | 'stock'> {
  const s = plain(value).trim();
  const n = /^(\d{1,6})(?:[.,]0+)?(?:\s*(?:unds?|unidades?|uds?|disponibles?)\.?)?$/.exec(s);
  if (n) return { stock: Number(n[1]), available: Number(n[1]) > 0 };
  if (/^(no|agotad\w*|sin (stock|existencias?)|no hay|no disponible|x)$/.test(s)) return { stock: 0, available: false };
  if (/^(si|disponibles?|hay|en stock|ok)$/.test(s)) return { stock: null, available: true };
  return { stock: null, available: null };
}

/** Títulos de columnas internas: lo que le cuesta al negocio nunca entra al inventario. */
export const isCost = (title: string) => /cost|compra|proveed|utilidad|ganancia|margen|rentab/.test(plain(title));
const HEADERS: [Role, RegExp][] = [
  ['ignore', /cost|compra|proveed|utilidad|ganancia|margen|rentab|\biva\b|codigo|^cod\b|^id$|sku|fecha|^#$|^no\.?$/], ['stock', /stock|existencia|cantidad|^cant|unidades|disponib|inventario/], ['name', /producto|nombre|modelo|equipo|articulo|referencia|descripcion|^item/],
  ['other', /mayor|credito|tarjeta|addi|cuota|promo|oferta|distribuidor/], ['price', /precio|valor|publico|p\.?v\.?p|venta|contado/], ['category', /categoria|marca|linea|tipo|familia/], ['detail', /color|capacidad|memoria|almacen|ram|estado|garantia|detalle|observ|nota|condicion|bateria|caracter/],
];
/** Reconoce las columnas por su título. Es el punto de partida y el respaldo si la IA no responde. */
export function guessMapping(rows: string[][]): Mapping {
  const width = Math.max(...rows.map((r) => r.length));
  let best = { header: -1, hits: 1, roles: [] as Role[] };
  rows.slice(0, 15).forEach((row, i) => {
    const roles = Array.from({ length: width }, (_, c): Role => { const t = plain(row[c] ?? '').trim(); return (t && HEADERS.find(([, re]) => re.test(t))?.[0]) || 'ignore'; });
    const hits = roles.filter((r) => r !== 'ignore').length;
    if (hits > best.hits) best = { header: i, hits, roles };
  });
  return tidy({ header: best.header, roles: best.roles.length ? best.roles : Array.from({ length: width }, (_, c): Role => (c === 0 ? 'name' : 'detail')) });
}
/** Un solo nombre y un solo precio principal; lo que sobra se conserva como detalle u otro precio. */
export function tidy(m: Mapping): Mapping {
  let name = false, price = false, stock = false;
  const roles = m.roles.map((r): Role => {
    if (r === 'name') { if (name) return 'detail'; name = true; }
    if (r === 'price') { if (price) return 'other'; price = true; }
    if (r === 'stock') { if (stock) return 'detail'; stock = true; }
    return r;
  });
  if (!name) { const i = roles.findIndex((r) => r === 'detail' || r === 'category'); roles[Math.max(0, i)] = 'name'; }
  return { header: m.header, roles };
}
/** Copia cada celda tal cual: aquí no interviene ninguna IA, así que un precio no puede cambiar. */
export function tableToProducts(rows: string[][], m: Mapping, thousands = false): ProductData[] {
  const titles = m.header >= 0 ? rows[m.header] ?? [] : [];
  const out: ProductData[] = [];
  let section = '';
  for (const row of rows.slice(m.header + 1)) {
    const filled = row.filter((c) => c.trim());
    if (!filled.length) continue;
    // Una fila con un solo texto («SAMSUNG») es el título de una sección.
    if (filled.length === 1 && m.roles.length > 1 && money(filled[0]!) === null) { section = filled[0]!.trim().slice(0, 80); continue; }
    const item: ProductData = { name: '', category: section, price: null, otherPrices: '', available: null, stock: null, details: '' };
    const details: string[] = [], others: string[] = [];
    m.roles.forEach((role, c) => {
      const value = (row[c] ?? '').trim().replace(/\s+/g, ' ');
      if (!value || role === 'ignore') return;
      const title = (titles[c] ?? '').trim();
      const label = title ? `${title}: ${value}` : value;
      if (role === 'name') item.name = value.slice(0, 150);
      else if (role === 'category') item.category = value.slice(0, 80);
      else if (role === 'stock') Object.assign(item, availability(value));
      else if (role === 'detail') details.push(label);
      else {
        const amount = money(value);
        const scaled = amount === null ? null : thousands ? amount * 1000 : amount;
        if (role === 'price' && scaled !== null) item.price = scaled;
        else others.push(scaled === null ? label : `${title || 'Otro precio'}: ${cop(scaled)}`);
      }
    });
    if (!item.name) continue;
    out.push({ ...item, details: details.join(' · ').slice(0, 600), otherPrices: others.join(' · ').slice(0, 300) });
  }
  return out;
}
export const cop = (n: number) => `$${n.toLocaleString('es-CO')}`;
/** Mismo producto: igual nombre y detalles. */
export const productKey = (p: Pick<ProductData, 'name' | 'details'>) => `${tokens(p.name).join(' ')}|${tokens(p.details).join(' ')}`;

export function parseCsv(text: string): string[][] {
  const first = text.split('\n', 1)[0] ?? '';
  const sep = [';', '\t', ','].map((s) => [s, first.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [[]];
  let value = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { value += '"'; i++; } else quoted = false; } else value += ch; }
    else if (ch === '"' && !value) quoted = true;
    else if (ch === sep) { rows.at(-1)!.push(value); value = ''; }
    else if (ch === '\n') { rows.at(-1)!.push(value); value = ''; rows.push([]); }
    else if (ch !== '\r') value += ch;
  }
  rows.at(-1)!.push(value);
  return rows.filter((r) => r.some((c) => c.trim()));
}

// ---------- Detección ----------
export const VARIANTS = new Set(['pro', 'max', 'plus', 'ultra', 'mini', 'air', 'fe', 'lite', 'se']);
const COMMON = new Set('para con sin por del los las una uno que tiene tienen hay nuevo nueva nuevos usado usada usados sellado negro negra blanco blanca azul verde rojo rosa gris color titanio dorado natural original garantia meses gb tb ram bateria caja libre equipo producto precio precios valor quiero busco hola dia dias mas muy como cuanto otro otra ese esa este esta disponible disponibles detalle estado memoria capacidad'.split(' '));
export function tokens(s: string): string[] {
  const t = plain(s).replace(/\b(ifon|ifone|aifon|iphon|ihpone|iphome|aifone)\b/g, 'iphone').replace(/\bpromax\b/g, 'pro max').replace(/(\d)\s*(?:gb|gigas?)\b/g, '$1 ').replace(/(\d{2,})\s*g\b/g, '$1 ').replace(/(\d)\s*(?:tb|teras?)\b/g, '$1tb ')
    .replace(/([a-z]{3,})(\d)/g, '$1 $2').replace(/(\d)([a-z]{3,})/g, '$1 $2');
  return (t.match(/[a-z]+\d+[a-z]*|\d+[a-z]*|[a-z]{2,}/g) ?? []).map((w) => (w.length >= 5 && !/\d/.test(w) ? w.replace(/([rlnd])es$|s$/, '$1') : w));
}
/** Igual salvo una letra cambiada, de más o de menos. */
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y;
}
/**
 * Productos de los que habla el cliente, del más probable al menos probable.
 * `messages` va del más nuevo al más antiguo: lo último que dijo pesa más.
 */
export function matchProducts<T extends ProductData>(messages: string[], items: T[], limit = 6): T[] {
  if (!items.length) return [];
  const index = items.map((item) => ({ item, name: new Set(tokens(`${item.name} ${item.category}`)), extra: new Set(tokens(item.details)) }));
  const df = new Map<string, number>();
  for (const x of index) for (const t of new Set([...x.name, ...x.extra])) df.set(t, (df.get(t) ?? 0) + 1);
  const vocabulary = [...df.keys()].filter((t) => t.length >= 5 && !/\d/.test(t));
  const said = new Map<string, number>();
  messages.slice(0, 6).forEach((m, i) => {
    for (const raw of tokens(m)) {
      const t = df.has(raw) ? raw : raw.length >= 5 && !COMMON.has(raw) ? vocabulary.find((v) => near(raw, v)) : undefined;
      if (t && !said.has(t)) said.set(t, 1 - i * 0.15);
    }
  });
  const weight = (t: string) => Math.log(1 + items.length / df.get(t)!) + 0.3;
  const specific = (t: string) => VARIANTS.has(t) || /\d/.test(t);
  const anchor = (t: string) => !VARIANTS.has(t) && !COMMON.has(t) && !/^\d+$/.test(t) && t.length >= 2;
  const scored = index.flatMap((x, i) => {
    if (![...said.keys()].some((t) => anchor(t) && x.name.has(t))) return [];
    let score = 0;
    for (const [t, w] of said) score += x.name.has(t) ? weight(t) * w : x.extra.has(t) ? weight(t) * w * 0.5 : specific(t) ? -weight(t) * w * 0.8 : 0;
    for (const t of x.name) if (specific(t) && !said.has(t)) score -= 0.15;
    return score > 0 ? [{ item: x.item, score, i }] : [];
  }).sort((a, b) => b.score - a.score || a.i - b.i);
  const best = scored[0]?.score ?? 0;
  return scored.filter((s) => s.score >= best * 0.55).slice(0, limit).map((s) => s.item);
}
// ---------- Lo que hay, aunque el cliente no diga el nombre ----------
/** Tipos de producto: cómo los dice el cliente y qué palabras traen sus nombres. Un «celular para fotos» no nombra ningún modelo. */
export const KINDS: { label: string; asks: RegExp; names: string[] }[] = [
  { label: 'Celulares', asks: /\b(?:celular|celulares|cel|telefono|telefonos|smartphone|smartphones|movil|moviles|iphone|android|samsung|galaxy|xiaomi|redmi|motorola|moto|honor|oppo|realme|tecno|infinix|huawei|pixel)\b/, names: ['iphone', 'samsung', 'galaxy', 'xiaomi', 'redmi', 'poco', 'motorola', 'moto', 'honor', 'oppo', 'realme', 'tecno', 'infinix', 'huawei', 'pixel', 'vivo', 'zte', 'nokia', 'oneplus', 'nothing', 'celular', 'telefono', 'smartphone'] },
  { label: 'Consolas', asks: /\b(?:consola|consolas|videojuegos?|play|nintendo|switch|xbox|playstation)\b/, names: ['nintendo', 'switch', 'playstation', 'ps5', 'ps4', 'xbox', 'consola', 'steam'] },
  { label: 'Computadores', asks: /\b(?:portatil|portatiles|computador|computadores|laptop|pc|macbook|autocad|photoshop|illustrator|premiere|revit|solidworks|sketchup)\b/, names: ['macbook', 'laptop', 'portatil', 'lenovo', 'asus', 'acer', 'dell', 'hp', 'computador', 'imac'] },
  { label: 'Tablets', asks: /\b(?:tablet|tablets|tableta|ipad)\b/, names: ['ipad', 'tablet', 'tableta', 'tab', 'pad'] },
  { label: 'Relojes', asks: /\b(?:reloj|relojes|smartwatch|watch)\b/, names: ['watch', 'reloj', 'smartwatch', 'band'] },
  { label: 'Accesorios', asks: /\b(?:accesorios?|cargador(?:es)?|cables?|cubo|control(?:es)?|pencil|estuches?|fundas?|forros?)\b/, names: ['control', 'juego', 'cable', 'cubo', 'pencil', 'cargador', 'estuche', 'funda', 'forro'] },
  { label: 'Audio', asks: /\b(?:audifonos?|auriculares|airpods|parlantes?|buds)\b/, names: ['airpods', 'airpod', 'buds', 'audifono', 'headphones', 'parlante', 'jbl', 'beats'] },
];
/** Marcas: si el cliente pide una, Respi no le ofrece otras. */
export const BRANDS: [string, string[]][] = [
  ['Samsung', ['samsung', 'galaxy']], ['Apple', ['apple', 'iphone', 'ipad', 'macbook', 'airpods', 'airpod']], ['Xiaomi', ['xiaomi', 'redmi', 'poco']],
  ['Motorola', ['motorola', 'moto']], ['Honor', ['honor']], ['Oppo', ['oppo']], ['Realme', ['realme']], ['Tecno', ['tecno']], ['Infinix', ['infinix']],
  ['Huawei', ['huawei']], ['Google', ['pixel']], ['Vivo', ['vivo']], ['ZTE', ['zte']], ['Nokia', ['nokia']], ['OnePlus', ['oneplus']],
  ['Sony', ['sony', 'playstation', 'ps5', 'ps4']], ['Nintendo', ['nintendo', 'switch']], ['Microsoft', ['xbox']],
];
export const brandOf = (p: ProductData) => { const own = new Set(tokens(p.name)); return BRANDS.find(([, w]) => w.some((x) => own.has(x)))?.[0] ?? null; };
/** Las marcas que nombró el cliente. «Vivo» solo cuenta como marca si no es «vivo en…». */
export const brandsAsked = (text: string) => { const said = new Set(tokens(text.replace(/\bvivo (?:en|por|cerca)\b/gi, ''))); return BRANDS.filter(([, w]) => w.some((x) => said.has(x))).map(([b]) => b); };
/**
 * El nombre para el cliente: sin códigos internos («C'», «X'»), guiones de sistema ni capacidades cortadas («4/»),
 * y sin TODO EN MAYÚSCULAS. «C'MOTOROLA-MOTO G06 4/ (AZUL)» → «Motorola Moto G06 azul».
 */
export function displayName(name: string) {
  const clean = name.replace(/^[A-Z0-9]{1,3}'\s*/, '').replace(/[-_]+/g, ' ').replace(/\b\d+\s*\/\s*(?:\d+\s*(?:gb|tb)?)?/gi, '').replace(/\(([^)]*)\)/g, ' $1').replace(/\s{2,}/g, ' ').trim();
  const shouting = clean === clean.toUpperCase();
  return clean.split(' ').map((w) => (!shouting || /\d/.test(w) || w.length <= 2 && /^[A-Z]+$/.test(w) && !/^(?:DE|EL|LA|Y|EN)$/.test(w) ? w : w[0]! + w.slice(1).toLowerCase())).join(' ')
    .replace(/\b(Azul|Negro|Negra|Blanco|Blanca|Rojo|Roja|Verde|Gris|Rosado|Rosa|Morado|Dorado|Plateado|Lila|Amarillo|Natural)\b/g, (c) => c.toLowerCase());
}
/** Del más específico al más general: «Samsung Buds» son audífonos, no un celular. «Tab con estuche» es una tableta. */
const SPECIFIC = ['Audio', 'Relojes', 'Tablets', 'Accesorios', 'Consolas', 'Computadores', 'Celulares'].map((l) => KINDS.find((k) => k.label === l)!);
/** El tipo de un producto, por su categoría o su nombre. */
export function kindOf(p: ProductData) {
  const category = new Set(tokens(p.category)), name = new Set(tokens(p.name));
  return (KINDS.find((k) => tokens(k.label).some((w) => category.has(w))) ?? SPECIFIC.find((k) => k.names.some((w) => name.has(w))) ?? SPECIFIC.find((k) => k.names.some((w) => category.has(w))))?.label ?? null;
}
const PHONE = /\b(?:celular|celulares|cel|telefono|telefonos|smartphone|smartphones|movil|moviles|iphone)\b/;
/** Los tipos de producto que nombra el cliente. «Un reloj Samsung» no es un celular, aunque diga Samsung. */
export const kindsAsked = (text: string) => {
  const t = plain(text); const all = KINDS.filter((k) => k.asks.test(t)).map((k) => k.label);
  return all.length > 1 && !PHONE.test(t) ? all.filter((k) => k !== 'Celulares') : all;
};
const shortName = (name: string) => displayName(name.replace(/\b\d{2,4}\s*(?:gb|tb|g)\b/gi, '')).replace(/\s{2,}/g, ' ').trim();
/**
 * Lo que sí hay, agrupado por tipo y sin repetir capacidades: así Respi sabe qué ofrecer aunque el cliente no diga el nombre.
 * Primero los tipos que nombra el cliente. Solo productos que no estén agotados.
 */
export function catalog(items: ProductData[], text: string, room = 1500): string[] {
  const asked = kindsAsked(text);
  const groups = new Map<string, string[]>();
  for (const p of items) {
    if (p.available === false) continue;
    const group = kindOf(p) ?? (p.category?.trim() || 'Otros');
    const name = shortName(p.name);
    const list = groups.get(group) ?? [];
    if (name && !list.some((x) => plain(x) === plain(name))) list.push(name);
    groups.set(group, list);
  }
  const order = [...groups.keys()].sort((a, b) => Number(asked.includes(b)) - Number(asked.includes(a)));
  const out: string[] = [];
  for (const g of order) {
    const line = `- ${g}: ${groups.get(g)!.join(', ')}`;
    const fit = line.length <= room ? line : `${line.slice(0, Math.max(0, room - 20)).replace(/,[^,]*$/, '')}, y más`;
    if (fit.length > 30 || line.length <= room) { out.push(fit); room -= fit.length + 1; }
    if (room < 60) break;
  }
  return out;
}
/** Si el cliente pide un tipo de producto sin nombrar ninguno, los de ese tipo que se pueden cotizar, del más económico al más costoso. */
export function ofKind(items: Product[], text: string, limit = 6): Product[] {
  const asked = kindsAsked(text);
  if (!asked.length) return [];
  const brands = brandsAsked(text);
  const fit = items.filter((p) => p.available !== false && p.price !== null && p.price >= 1000 && asked.includes(kindOf(p) ?? '') && (!brands.length || brands.includes(brandOf(p) ?? '')));
  const byName = new Map<string, Product>();
  for (const p of fit.sort((a, b) => a.price! - b.price!)) if (!byName.has(plain(shortName(p.name)))) byName.set(plain(shortName(p.name)), p);
  const all = [...byName.values()];
  // Repartidas entre el más económico y el más costoso, para que tenga de dónde escoger.
  return all.length <= limit ? all : Array.from({ length: limit }, (_, i) => all[Math.round((i * (all.length - 1)) / (limit - 1))]!);
}

// ---------- El inventario, como lo entiende un cliente ----------
const WORDS: Record<string, string> = { IPHONE: 'iPhone', IPAD: 'iPad', MACBOOK: 'MacBook', AIRPODS: 'AirPods', ESIM: 'eSIM', WIFI: 'WiFi', DE: 'de', CON: 'con', Y: 'y', TECLADO: 'teclado', LAPIZ: 'lápiz', COVER: 'estuche', ESTUCHE: 'estuche', PORTATIL: 'Portátil', PULGADAS: 'pulgadas', WINDOWS: 'Windows' };
const KEEP = /^(?:SIM|LTE|RTX|FHD|DDR|GTA|MSI|TCL|RAM|USB|SE|FE|HP|GB|TB|\+)$/;
const COLOR_ES: Record<string, string> = { GREY: 'gris', GRAY: 'gris', SILVER: 'plateado', PURPURA: 'púrpura', BLACK: 'negro', WHITE: 'blanco', GRAPHITO: 'grafito', GRAPHITE: 'grafito', STARLIGTH: 'starlight', DESERT: 'desierto' };
const nice = (name: string) => name.replace(/(\d)MM\b/gi, '$1 mm').split(/\s+/).map((x) => { const end = /[,.;:]$/.exec(x)?.[0] ?? ''; const w = end ? x.slice(0, -1) : x; const u = w.toUpperCase(); return (/^i\d$/i.test(w) || w === 'mm' ? w.toLowerCase() : WORDS[u] ?? (KEEP.test(u) || /\d/.test(w) ? u : w ? w[0]!.toUpperCase() + w.slice(1).toLowerCase() : w)) + end; }).join(' ');
const USED = 'Equipo usado, no es nuevo sellado';
/** Tiene uso: en la lista, los equipos usados traen el estado de la batería. */
export const isUsed = (p: ProductData) => p.details.includes(USED) || /\bbat(?:er[ií]a)?\.?\s*:?\s*\d{2,3}\s*%/i.test(`${p.name} ${p.details}`);
/**
 * «C'APPLE-IPHONE 14 PRO MAX DE 256 ESIM (NEGRO - BAT 85%)» → «iPhone 14 Pro Max de 256GB eSIM», con colores y batería en los detalles.
 * Los que solo cambian de color o de batería y valen lo mismo quedan en una sola línea: la lista es más corta, la IA no se
 * confunde y puede dar el precio sin recitar el código interno. Un nombre escrito a mano queda como está.
 */
export function forCustomer(items: Product[]): Product[] {
  const out: Product[] = []; const groups = new Map<string, { p: Product; colors: string[]; health: number[] }>();
  for (const p of items) {
    const code = /^([A-Z]{1,2})'\s*/.exec(p.name);
    if (!code) { out.push(p); continue; }
    let base = p.name.slice(code[0].length).trim(), color = '', health = 0;
    const paren = /\(([^()]*)\)\s*$/.exec(base);
    if (paren) {
      base = base.slice(0, paren.index).trim();
      health = Number(/BAT\.?\s*(\d{2,3})\s*%/i.exec(paren[1]!)?.[1] ?? 0);
      color = paren[1]!.replace(/-?\s*BAT\.?\s*\d{2,3}\s*%/i, '').replace(/[-\s]+$/, '').trim();
    }
    base = base.replace(/^([A-Za-z]+)-\s*/, '$1 ').replace(/^(\w+) \1\b/i, '$1').replace(/\b(\d{1,2})\s*[-+]\s*(\d{2,3})(?=\s|GB|$)(?:\s*GB)?/gi, '$1/$2GB').replace(/\/(\d{2,3})(?![\dGT])/gi, '/$1GB')
      .replace(/(?<![\d/])\b(64|128|256|512)\b(?!\s*(?:GB|\/|\d))/g, '$1GB').replace(/''|(?<=\d)"/g, ' pulgadas ').replace(/^APPLE (?=IPHONE|IPAD|MACBOOK|AIRPODS)/i, '').replace(/\s{2,}/g, ' ').trim();
    const name = nice(base).slice(0, 150);
    const shade = color.split(/\s+/).filter(Boolean).map((c) => COLOR_ES[c.toUpperCase()] ?? c.toLowerCase()).join(' ');
    const key = `${plain(name)}|${p.price}|${p.available}|${health > 0}`;
    const g = groups.get(key);
    if (g) { if (shade && !g.colors.includes(shade)) g.colors.push(shade); if (health) g.health.push(health); if (p.stock !== null) g.p.stock = (g.p.stock ?? 0) + p.stock; continue; }
    const item: Product = { ...p, name, category: p.category || (code[1] === 'T' ? 'Tablets' : '') };
    groups.set(key, { p: item, colors: shade ? [shade] : [], health: health ? [health] : [] });
    out.push(item);
  }
  for (const { p, colors, health } of groups.values()) {
    const low = Math.min(...health), high = Math.max(...health);
    p.details = [colors.length ? `${colors.length > 1 ? 'Colores' : 'Color'}: ${colors.join(', ')}.` : '', health.length ? `${USED}. Salud de batería: ${low === high ? low : `entre ${low} y ${high}`}.` : ''].filter(Boolean).join(' ');
  }
  return out;
}
/** El porcentaje de batería no es un descuento: se quita antes de buscar cifras inventadas. */
export const withoutBattery = (s: string) => s.replace(/\bbater[ií]as?\b[^.!?\n$%]{0,40}\d{2,3}\s*%(?:\s*(?:a|al|y|o|-)\s*(?:el\s*)?\d{2,3}\s*%)?|\d{2,3}\s*%\s*(?:de|en) (?:la )?(?:salud de )?(?:la )?bater[ií]a/gi, 'batería');

/** El mensaje dice que un producto no está, no hay o está agotado. Respi nunca lo dice: ofrece otra opción o pasa el chat. */
export const DENIES = /\bno (?:lo |la |los |las )?(?:tenemos|manejamos|contamos con|disponemos de|vendemos|traemos|nos queda|nos quedan)\b|\bno hay (?:ese|esa|esos|esas|ning[uú]n|ninguna|disponib|existencias?|stock|unidades|en (?:stock|existencia|inventario|tienda)|modelos?|equipos?|iphone|samsung|celular)|\bno (?:lo |la )?hay\s*[.,!]|\bno (?:est[aá]|se encuentra|se encuentran|est[aá]n) disponibles?\b|\bagotad[oa]s?\b|\bsin (?:stock|existencias|unidades)\b|\bya no (?:hay|tenemos|queda|quedan|lo tenemos)\b|\bno (?:aparece|figura|est[aá])n? en (?:nuestro|el) (?:inventario|cat[aá]logo)\b/i;

/** Productos que la respuesta da por existentes sin que el inventario lo confirme. */
export function unconfirmedStock(reply: string, items: ProductData[]): string[] {
  const key = (p: ProductData) => tokens(p.name).filter((t) => !/^\d{3,}$/.test(t)); // Sin la capacidad: «tenemos el S25 Ultra».
  const said = (reply.match(/[^.!?\n]+/g) ?? []).filter((s) => /\b(tenemos|disponibles?|hay|en stock)\b/.test(plain(s)) && !/\bno\b/.test(plain(s))).map((s) => new Set(tokens(s)));
  const inside = (s: Set<string>, p: ProductData) => key(p).length > 0 && key(p).every((t) => s.has(t));
  const ready = items.filter((p) => p.available).map(key);
  // «iPhone 16» también está dentro de «iPhone 16 Pro»: si la frase habla de uno que sí hay, no cuenta.
  return items.filter((p) => !p.available && said.some((s) => inside(s, p) && !ready.some((r) => r.every((t) => s.has(t)) && key(p).every((t) => r.includes(t))))).map((p) => p.name);
}

// ---------- Precios en la respuesta de Respi ----------
/** Respi escribe [P1] y el código pone el valor. Solo tienen etiqueta los productos con precio y que no estén agotados. */
export const canQuote = (p: ProductData) => p.price !== null && p.price >= 1000 && p.available !== false;
const TAG = /\$?\s?\[\s*P\s*(\d{1,2})\s*\](?:\s*(?:cop|pesos)\b)?/gi;
export const withoutTags = (s: string) => s.replace(TAG, ' ');
export const quotedIn = <T extends ProductData>(s: string, products: T[]) => [...new Set([...s.matchAll(TAG)].flatMap((m) => products[Number(m[1]) - 1] ?? []))];
/** Cambia cada etiqueta por el precio del inventario. */
export const quote = (s: string, products: ProductData[]) => s.replace(TAG, (_, n: string) => { const p = products[Number(n) - 1]; return p && canQuote(p) ? ` ${cop(p.price!)}` : ''; }).replace(/ {2,}/g, ' ').replace(/^ /gm, '');
const exact = (t: string) => VARIANTS.has(t) || /\d/.test(t);
/** Lo que identifica a un equipo: modelo, versión y capacidad. La RAM, la pantalla o el procesador solo importan si hay otro igual. */
const core = (p: ProductData) => tokens(p.name.replace(/\b\d{1,2}\s*[/+-]\s*(?=\d{1,4}\s*(?:gb|tb))/gi, ' ').replace(/\b\d+[.,]\d+/g, ' ').replace(/\b\d+\s*pulgadas\b/gi, ' ').replace(/\b(?:rtx|gtx|ddr)\s*\d+/gi, ' ').replace(/\b\d+\s*(?:gb\s*)?(?:de\s+)?ram\b/gi, ' ').replace(/\b(?:m\d|i\d|5g|4g)\b/gi, ' ')).filter(exact);
/**
 * ¿Cada precio va junto al producto correcto? Devuelve qué está mal, o null.
 * «256GB en [P1]» con el precio del de 512 es un error aunque ambos precios existan.
 */
export function quoteProblem(reply: string, products: ProductData[], inventory: ProductData[]): string | null {
  const tags = [...reply.matchAll(TAG)];
  if (!tags.length) return null;
  const all = new Set(tokens(withoutTags(reply)));
  const names = new Set(inventory.flatMap((p) => tokens(p.name)));
  const key = (p: ProductData) => tokens(p.name).filter(exact);
  const everything = (p: ProductData) => new Set(tokens(`${p.name} ${p.category} ${p.details}`));
  const quoted = tags.map((m) => products[Number(m[1]) - 1]);
  for (const [i, m] of tags.entries()) {
    const p = quoted[i];
    if (!p || !canQuote(p)) return 'usó una etiqueta de precio que no existe';
    const full = `escribió el precio de «${p.name}» sin nombrarlo completo, con su modelo y capacidad`;
    const before = reply.slice(i ? tags[i - 1]!.index + tags[i - 1]![0].length : 0, m.index);
    const after = reply.slice(m.index + m[0].length, tags[i + 1]?.index).split(/[!?\n]|\.(?!\d)/)[0]!;
    const near_ = new Set(tokens(`${before} ${after}`)); const own = everything(p);
    const anchors = tokens(p.name).filter((t) => !exact(t) && !COMMON.has(t));
    if (anchors.length && !anchors.some((t) => all.has(t))) return full;
    const main = new Set(core(p)); const me = [...main].sort().join();
    const twins = inventory.filter((q) => q.price !== null && q.price !== p.price && [...new Set(core(q))].sort().join() === me && kindOf(q) === kindOf(p) && tokens(q.name)[0] === tokens(p.name)[0]);
    for (const t of key(p).filter((x) => main.has(x) || twins.some((q) => !key(q).includes(x)))) if (!all.has(t) || (!near_.has(t) && quoted.some((q) => q && !key(q).includes(t)))) return full;
    // Junto al precio no puede haber un modelo o capacidad de otro producto. «se» también es una palabra común.
    const clause = before.split(/[!?\n;,:(]|\.(?!\d)|\bpero\b/).at(-1)!;
    if (tokens(clause).some((t) => exact(t) && t !== 'se' && t.length > 1 && names.has(t) && !own.has(t))) return `puso junto a otro producto el precio de «${p.name}»`;
    // Mismo nombre y distinto precio (nuevo y usado, por ejemplo): debe decir cuál es.
    const same = (q: ProductData) => key(q).sort().join() === key(p).sort().join() && tokens(q.name).some((t) => anchors.includes(t));
    for (const q of inventory) if (q !== p && q.price !== null && q.price !== p.price && same(q)) { const other = everything(q); if (![...own].some((t) => !other.has(t) && near_.has(t))) return `no aclaró de cuál «${p.name}» es el precio: hay otro parecido con un valor distinto (${[p.category, p.details].filter(Boolean).join(' · ') || 'sin detalles'})`; }
  }
  return null;
}
/** Texto para el asesor: el precio va siempre con el nombre completo de su producto, así no hay duda de cuál es. */
export const spelled = (text: string, products: ProductData[]) => text.replace(TAG, (_, n: string, at: number) => { const p = products[Number(n) - 1]; if (!p || !canQuote(p)) return ''; return text.slice(0, at).toLowerCase().trimEnd().endsWith(p.name.toLowerCase()) ? ` (${cop(p.price!)})` : ` (${p.name}: ${cop(p.price!)})`; });
/** Quita las etiquetas de precio si la frase se entiende sin ellas. */
export const unpriced = (text: string) => (/(?:\b(?:cuestan?|valen?|sale|a|en|por|de|es|son|desde)|[:-])\s*\[\s*P\s*\d+\s*\]/i.test(text) ? null : withoutTags(text).replace(/ +([.,;:?!)])/g, '$1').replace(/ {2,}/g, ' ').trim());
