// Qué dice el anuncio: comparación de textos, precios y señales de venta. Viene de Andromeda (text_utils y sales_signals).
import { PHRASES, STOPWORDS } from './tables';

/** Minúsculas, sin tildes y con espacios simples. El texto subrayado se lee con guiones bajos: cuentan como espacios. */
export const plain = (s: string) => s.replace(/_/g, ' ').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').split(/\s+/).filter(Boolean).join(' ');
export const unique = <T>(xs: T[]) => [...new Set(xs)];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = (pattern: string, corpus: string) => new RegExp(`(?<!\\w)${pattern}(?!\\w)`).test(corpus);
export const contains = (corpus: string, phrase: string) => { const p = plain(phrase); return !!p && whole(escape(p), corpus); };
export const findPhrases = (texts: string[], phrases: readonly string[]) => { const corpus = plain(texts.join(' \n ')); return phrases.filter((p) => contains(corpus, p)); };

/** «consola» encuentra «consolas» y al revés. Las palabras cortas se comparan tal cual. */
function anyNumber(word: string) {
  if (word.length < 4 || !/^[a-z]+$/.test(word)) return escape(word);
  return word.endsWith('es') ? `${escape(word.slice(0, -2))}(?:es|e|s)?` : word.endsWith('s') ? `${escape(word.slice(0, -1))}s?` : `${escape(word)}(?:s|es)?`;
}
const containsAnyNumber = (corpus: string, phrase: string) => { const w = plain(phrase).split(' ').filter(Boolean); return !!w.length && whole(w.map(anyNumber).join('\\s+'), corpus); };
/** Las palabras de una frase corta pueden venir partidas en varias líneas o en un logo. */
const scattered = (corpus: string, phrase: string) => { const w = plain(phrase).split(' ').filter(Boolean); return w.length > 1 && w.length <= 3 && w.every((x) => containsAnyNumber(corpus, x)); };
export function matchKeywords(texts: string[], keywords: string[]) {
  const corpus = plain(texts.join(' \n ')); const found = keywords.filter((k) => containsAnyNumber(corpus, k) || scattered(corpus, k));
  return { found, missing: keywords.filter((k) => !found.includes(k)) };
}

/** Como suena en español: la voz transcrita escribe «Albagara» por «Alvagara». */
const bySound = (s: string) => plain(s).replace(/v/g, 'b').replace(/z/g, 's').replace(/c(?=[ei])/g, 's').replace(/ll/g, 'y').replace(/qu(?=[ei])/g, 'k').replace(/c(?=[aou]|\b)/g, 'k').replace(/h/g, '');
export const soundsPresent = (text: string, name: string) => { const n = bySound(name); return !!n && whole(`${escape(n)}s?`, bySound(text)); };

const STOP = new Set(STOPWORDS);
/** Palabras con significado, para saber si dos anuncios dicen lo mismo. */
export const words = (texts: string[]) => new Set((plain(texts.join(' ')).match(/\w+/g) ?? []).filter((w) => w.length >= 3 && !STOP.has(w)));

// ---------- Precios y contacto ----------
const ADDRESS = /\b(?:carrera|crr|cra|kra|kr|calle|cll|cl|avenida|av|diagonal|dg|transversal|tv)\.?\s*\d+\s*[a-z]?\s*(?:#|no\.?|n°)\s*\d+/;
const SHOP = /\b(?:local|centro comercial|c\.\s?c\.)\s*\d*/;
const PHONE = /(?<!\d)3\d{2}[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/;
const HANDLE = /(?<![\w@])@[a-z0-9_.]{3,30}/;
const NUMBER = '\\d[\\d.,]*\\d|\\d';
const PREFIXED = `(?:\\$|\\bcop\\b|\\busd\\b|\\bus\\$)\\s?(?<num>${NUMBER})`;
const PRICES = [PREFIXED, `(?<![\\w.,])(?<num>${NUMBER})\\s?(?<unit>cop|pesos|usd|dolares|mil|k)\\b`, '(?<![\\w.,$])(?<num>\\d{1,3}(?:\\.\\d{3})+)(?![\\w.,]|\\s?(?:mah|gb|mb|tb|km|kg|w|hz|mp|mm)\\b)'];
const PROOF = /(?:mas de|\+)\s?\d[\d.]*\s+(?:clientes|equipos|ventas|personas|familias)|\d[\d.]*\s+(?:clientes|equipos) (?:felices|satisfechos|vendidos|entregados)/g;

export function parsePrice(num: string, unit?: string): number | null {
  const bare = /[.,]\d{1,2}$/.test(num) && !/^\d{1,3}(?:[.,]\d{3})+$/.test(num) ? num.replace(/[.,]\d{1,2}$/, '') : num; // Sin centavos.
  const digits = bare.replace(/[.,]/g, ''); if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits) * (unit === 'mil' || unit === 'k' ? 1000 : 1);
  return value > 0 ? value : null;
}
export function findPrices(texts: string[]) {
  const corpus = plain(texts.join(' \n '));
  return unique(PRICES.flatMap((p) => [...corpus.matchAll(new RegExp(p, 'g'))].flatMap((m) => parsePrice(m.groups!['num']!, m.groups!['unit']) ?? []))).sort((a, b) => b - a);
}
/** Un teléfono, una dirección, un usuario o un precio con moneda: la lectura de pantalla no los inventa. */
export const hasContact = (text: string) => { const t = plain(text); return [PHONE, ADDRESS, SHOP, HANDLE, new RegExp(PREFIXED)].some((r) => r.test(t)); };

// ---------- Señales ----------
export interface Signals {
  precios: number[]; facilidad_compra: string[]; financiacion: string[]; confianza: string[]; llamada_accion: string[]; oferta: string[]; urgencia: string[]; mayorista: string[]; margen: string[]; lista_precios: string[];
  presencia: string[]; seguir: string[]; formulario: string[]; beneficio_contacto: string[]; prueba_social: string[];
}
/** «por mayor» sobra si ya se encontró «al por mayor». */
const longest = (found: string[]) => found.filter((p) => !found.some((o) => o !== p && o.includes(p)));
export function detectSignals(texts: string[]): Signals {
  const corpus = plain(texts.join(' \n ')); const find = (...lists: (keyof typeof PHRASES)[]) => findPhrases(texts, lists.flatMap((l) => PHRASES[l]));
  const percent = /\d{1,2}\s?%/.exec(corpus)?.[0]; const financiacion = longest(find('financing')); const store = ADDRESS.test(corpus) || SHOP.test(corpus) ? ['dirección de la tienda'] : [];
  return {
    precios: findPrices(texts), financiacion, facilidad_compra: longest(unique([...find('easy_purchase'), ...financiacion])), confianza: [...longest(find('trust', 'supplier_trust')), ...store],
    llamada_accion: [...longest(find('call_to_action')), ...(PHONE.test(corpus) ? ['número de contacto'] : [])], oferta: [...find('offer'), ...(percent ? [percent] : [])], urgencia: find('urgency'),
    mayorista: longest(find('wholesale')), margen: longest(find('resale_margin')), lista_precios: longest(find('price_list')), presencia: [...longest(find('presence')), ...store],
    seguir: [...longest(find('follow')), ...(HANDLE.test(corpus) ? ['usuario de Instagram'] : [])], formulario: longest(find('form')), beneficio_contacto: longest(find('lead_benefit')),
    prueba_social: unique([...longest(find('proof')), ...(corpus.match(PROOF) ?? [])]),
  };
}
