// Especificaciones: qué dato técnico pregunta el cliente y cómo hablar del equipo del que ya se viene hablando, sin repetir lo dicho.
import { cop, isUsed, kindOf, type Product } from './inventory';
import { modelsIn, PRICE_ASK } from './wishes';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** El dato, en inglés para el buscador. Al buscador solo llegan esto y el modelo, nunca el chat. */
const SPECS: [RegExp, string][] = [
  [/\besp[a-z]{0,3}f[a-z]*c[a-z]*ion(?:es)?\b|\bcaracteristicas?\b|\bficha(?: tecnica)?\b|\bque (?:mas )?(?:trae|ofrece)\b|\bdetalles tecnicos\b/, 'key specs: display size and refresh rate, processor, main camera megapixels, battery capacity mAh'],
  [/\bmega ?pi[xc]\w*|\bmpx?\b|\bcamaras?\b|\blentes?\b|\bzoom\b|\bselfies?\b/, 'camera megapixels: main, ultrawide, telephoto and front camera'],
  [/\bbateria\b(?!.*\b(?:salud|estado|porcentaje)\b)|\bmah\b|\bcarga rapida\b|\bautonomia\b/, 'battery capacity mAh, battery life and charging watts'],
  [/\bpantalla\b|\bpulgadas\b|\bhz\b|\bhercios\b|\bamoled\b|\boled\b|\bnits\b/, 'display size inches, type, resolution and refresh rate Hz'],
  [/\bprocesador\b|\bque chip\b|\bram\b|\btarjeta (?:de video|grafica)\b/, 'processor, graphics and RAM'],
  [/\b(?:cuanto pesa|peso|dimensiones|cuanto mide|que tan (?:grande|pesad))/, 'weight and dimensions'],
  [/\bresist\w*|\bagua\b|\bip ?6\d\b|\bsumergi\w*/, 'water and dust resistance IP rating'],
  [/\b5g\b|\bnfc\b|\besim\b|\bdual sim\b|\busb\b|\btipo c\b|\bpuertos?\b|\bbluetooth\b/, 'connectivity: 5G, NFC, SIM and ports'],
];
export const specsOf = (text: string) => { const t = plain(text); return /\b(?:salud|estado) (?:de|del) (?:la )?bateria\b/.test(t) ? '' : SPECS.filter(([rx]) => rx.test(t)).map(([, d]) => d).slice(0, 2).join('; '); };
/** «Google Pixel 10 Pro», sin capacidad ni SIM. */
export const modelOf = (p: Product) => p.name.replace(/\b(?:de\s+)?(?:\d{1,2}\s*[/+-]\s*)?\d{1,4}\s*(?:gb|tb)\b/gi, ' ').replace(/\be?SIM\b|\s\+(?=\s|$)|\bBat \d+%?/gi, ' ').replace(/\s+/g, ' ').trim();

const VARIANT = /\b(?:fold|flip|xl|fe|ultra|plus|max|mini|lite|air|pro)\b/g;
/** La página es de otro modelo: «Pixel 10 Pro Fold» no sirve para el Pixel 10 Pro. */
export const otherModel = (title: string, name: string) => { const t = plain(title), n = plain(name), nums = (s: string): string[] => s.match(/\d+/g) ?? []; return (t.match(VARIANT) ?? []).some((v) => !new RegExp(`\\b${v}\\b`).test(n)) || (nums(n).length > 0 && nums(t).length > 0 && !nums(n).some((x) => nums(t).includes(x))); };

const UNIT = '(?:mah|nits?|ppi|hz|mpx?|megap[ií]xel(?:es)?|megapixels?|w|vatios|watts|mm|gramos|g)\\b';
/** «5.000 mAh» y «5,000 mAh» son el mismo dato: sin el punto no parece un precio. */
export const joined = (s: string) => s.replace(new RegExp(`(\\d{1,3})[.,](\\d{3})(?=\\s*${UNIT})`, 'gi'), '$1$2');
/** El texto sin sus medidas técnicas, para buscar ahí cifras de dinero. */
export const withoutMeasures = (s: string) => joined(s).replace(new RegExp(`\\d+(?:[.,]\\d+)?\\s*${UNIT}`, 'gi'), ' ');

const NOUN: Record<string, string> = { Celulares: 'este celular', Computadores: 'este computador', Tablets: 'esta tablet', Relojes: 'este reloj' };
/** Ya se le dio el precio de este equipo. */
export const priceTold = (p: Product | null | undefined, before: string[]) => !!p && before.some((b) => b.includes(cop(p.price!)));
/**
 * Lo que escribió la IA, sin repetir del equipo lo que el cliente ya sabe: su precio y que es usado salen si no los volvió a
 * preguntar, y el nombre completo pasa a «este celular». Vacío si todo el mensaje era repetido.
 */
export function retell(reply: string, p: Product | null, before: string[], fresh: string): string {
  if (!p || !before.length) return reply;
  const words = modelOf(p).split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const name = `${words.length > 2 ? `(?:${words[0]}\\s+)?${words.slice(1).join('\\s+')}` : words.join('\\s+')}(?!\\s*(?:pro|max|plus|ultra|fe|mini|lite|air)\\b)`;
  if (!before.slice(-2).some((b) => new RegExp(`${name}|\\best[ea] (?:celular|computador|tablet|reloj|equipo)`, 'i').test(b))) return reply;
  if (new Set(modelsIn(`${reply}\n${fresh}`).map((m) => m.label)).size > 1) return reply; // Compara varios: los nombres hacen falta.
  const t = plain(fresh), asksPrice = PRICE_ASK.test(t) || /\b(?:rebaj|descuent|car[oa]\b|costos|cuotas|credito|compr|llevo)/.test(t), asksState = /\b(?:usad|nuev|sellad|segunda|exhibicion|estado|bateria|color)/.test(t);
  const usedTold = isUsed(p) && before.some((b) => /\busad[oa]\b/i.test(b));
  const kept = (reply.match(/[^.!?\n]+(?:\.(?=\d)[^.!?\n]*)*[.!?]*\s*/g) ?? []).filter((s) => !(!asksPrice && priceTold(p, before) && /\[\s*P\s*\d+\s*\]|\$\s?\d/i.test(s)) && !(!asksState && usedTold && /\busad[oa]\b/i.test(s) && !s.includes('?'))).join('').trim();
  if (kept.replace(/¿[^?]*\?/g, '').trim().length < 15 && kept !== reply.trim()) return '';
  if (/\[\s*P\s*\d+\s*\]/i.test(kept)) return kept; // Junto a un precio va el nombre completo.
  const noun = NOUN[kindOf(p) ?? ''] ?? 'este equipo';
  return kept.replace(new RegExp(`\\b(el|la|del|al)\\s+${name}(?:\\s+(?:de\\s+)?(?:\\d+\\s*/\\s*)?\\d+\\s*(?:GB|TB)\\b)?(?:\\s+SIM \\+ eSIM|\\s+eSIM)?`, 'gi'), (_, a: string) => (/^del$/i.test(a) ? `de ${noun}` : /^al$/i.test(a) ? `a ${noun}` : /^[A-Z]/.test(a) ? noun[0]!.toUpperCase() + noun.slice(1) : noun));
}
