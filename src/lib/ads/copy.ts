// El texto que acompaña al anuncio en Meta: límites, botón y datos sin respaldo.
import { detectSignals, findPhrases, plain } from './signals';
import { FIRST_WORDS, META_BUTTONS, OBJECTIVE_BUTTONS } from './tables';
import type { AdForm, Customer, Objective, Priority } from './types';

export const REELS_CHARS = 44, FEED_CHARS = 125, FACEBOOK_CHARS = 150, TITLE_FACEBOOK = 27, TITLE_MAX = 40;
export type AdCopy = Pick<AdForm, 'texto_principal' | 'titulo' | 'boton'>;
export interface Tip { prioridad: Priority; mensaje: string }
export interface CopyReport { texto_principal_caracteres: number; titulo_caracteres: number; boton: string | null; boton_valido: boolean | null; visible_en_reels: string; visible_en_feed: string; recomendaciones: Tip[] }
export const ORDER: Record<Priority, number> = { alta: 0, media: 1, baja: 2 };
export const copyTexts = (c: AdCopy) => [c.texto_principal, c.titulo, c.boton].filter(Boolean);
export const matchButton = (b: string) => META_BUTTONS.find((x) => plain(x) === plain(b)) ?? null;
const visible = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n).trimEnd()}…`);
const suited = (o: Objective) => OBJECTIVE_BUTTONS[o]!.map((b) => `«${b}»`).join(', ');

function primaryTips(primary: string, video: boolean, wholesale: boolean, o: Objective): Tip[] {
  if (!primary) return [{ prioridad: 'media', mensaje: 'Escribe un texto principal: Andromeda también lo lee para decidir a quién mostrar el anuncio. Empieza nombrando a tu comprador o su deseo.' }];
  const tips: Tip[] = []; const tip = (prioridad: Priority, mensaje: string) => { tips.push({ prioridad, mensaje }); };
  if (video && primary.length > REELS_CHARS) tip('media', `En Reels solo se leen los primeros ${REELS_CHARS} caracteres: «${visible(primary, REELS_CHARS)}». Pon ahí ${FIRST_WORDS[o]}; el resto queda detrás de «más».`);
  if (primary.length > FEED_CHARS) tip(primary.length > FACEBOOK_CHARS ? 'media' : 'baja', `El texto principal tiene ${primary.length} caracteres; Meta recomienda ${FEED_CHARS} en Instagram y hasta ${FACEBOOK_CHARS} en el feed de Facebook. Lo que pasa de ahí casi nadie lo lee: deja ${
    o === 'reconocimiento' ? 'el nombre de la marca, qué te hace distinto y la invitación al principio.' : o === 'clientes_potenciales' ? 'a quién va dirigido, qué recibe y la invitación a dejar sus datos al principio.' : wholesale ? 'las condiciones para negocios y la llamada a la acción al principio.' : 'el precio, la facilidad de pago y la llamada a la acción al principio.'}`);
  const s = detectSignals([primary.slice(0, FEED_CHARS)]);
  if (o === 'reconocimiento') { if (!(s.confianza.length || s.presencia.length || s.seguir.length)) tip('baja', 'La parte visible del texto principal no dice qué te hace distinto (garantía, años en el mercado, tienda física) ni invita a conocerte. Dilo en la primera línea, junto a tu marca.'); }
  else if (o === 'clientes_potenciales') { if (!(s.formulario.length || s.beneficio_contacto.length || s.lista_precios.length)) tip('baja', 'La parte visible del texto principal no dice qué recibe quien deja sus datos (catálogo, lista de precios, asesoría) ni invita al formulario. Dilo en la primera línea, con a quién va dirigido.'); }
  else if (wholesale) { if (!(s.mayorista.length || s.margen.length || s.lista_precios.length)) tip('baja', 'La parte visible del texto principal no dice que es para negocios: ni precio mayorista, pedido mínimo o lista de precios, ni cuánto gana el revendedor. Dilo en la primera línea.'); }
  else if (!(s.precios.length || s.oferta.length || s.facilidad_compra.length)) tip('baja', 'La parte visible del texto principal no menciona precio, oferta ni facilidad de compra. Para quien compra por impulso, dilo en la primera línea.');
  return tips;
}
function titleTips(title: string, o: Objective): Tip[] {
  if (!title) return [{ prioridad: 'baja', mensaje: `Agrega un título (aparece junto al botón en los feeds): ${o === 'reconocimiento' ? 'tu marca y lo que te hace distinto' : 'el producto y su beneficio o precio'} en pocas palabras.` }];
  if (title.length > TITLE_MAX) return [{ prioridad: 'media', mensaje: `El título tiene ${title.length} caracteres; Meta recomienda hasta ${TITLE_MAX} (y ${TITLE_FACEBOOK} en el feed de Facebook). Acórtalo para que no se corte.` }];
  return title.length > TITLE_FACEBOOK ? [{ prioridad: 'baja', mensaje: `El título tiene ${title.length} caracteres; en el feed de Facebook Meta recomienda ${TITLE_FACEBOOK}. Puede cortarse ahí.` }] : [];
}
function buttonTips(c: AdCopy, button: string | null, screen: string[], o: Objective): Tip[] {
  if (!c.boton) return [{ prioridad: 'baja', mensaje: `Indica qué botón usarás. Para ${o === 'reconocimiento' ? 'dar a conocer la marca' : o === 'clientes_potenciales' ? 'conseguir contactos' : 'compra por impulso'} funcionan ${suited(o)}.` }];
  if (!button) return [{ prioridad: 'media', mensaje: `«${c.boton}» no es un botón de Meta. Elige uno de la lista, por ejemplo ${suited(o)}.` }];
  if (o === 'reconocimiento') return []; // En un anuncio de marca cualquier botón de Meta sirve.
  const whatsapp = findPhrases([c.texto_principal, c.titulo, ...screen], ['whatsapp', 'wasap', 'wpp']).length > 0;
  if (o === 'clientes_potenciales') return whatsapp ? [{ prioridad: 'media', mensaje: 'El anuncio invita a escribir por WhatsApp, pero la campaña es de formulario: quien toque el botón no llega a WhatsApp. Di «déjanos tus datos y un asesor te contacta», o usa una campaña de mensajes.' }] : [];
  if (whatsapp && button !== 'Enviar mensaje de WhatsApp') return [{ prioridad: 'media', mensaje: `El anuncio invita a escribir por WhatsApp, pero el botón es «${button}». Usa «Enviar mensaje de WhatsApp» para que el botón haga lo que promete el anuncio.` }];
  return ['Más información', 'Ver más', 'Ver detalles'].includes(button) ? [{ prioridad: 'baja', mensaje: `«${button}» no pide comprar. Para quien compra por impulso prueba ${suited(o)}.` }] : [];
}
export function checkCopy(c: AdCopy, video: boolean, screen: string[], customer: Customer, o: Objective): CopyReport {
  const primary = c.texto_principal.trim(), title = c.titulo.trim(), button = matchButton(c.boton);
  return {
    texto_principal_caracteres: primary.length, titulo_caracteres: title.length, boton: button, boton_valido: c.boton ? button !== null : null, visible_en_reels: visible(primary, REELS_CHARS), visible_en_feed: visible(primary, FEED_CHARS),
    recomendaciones: [...primaryTips(primary, video, customer === 'mayorista', o), ...titleTips(title, o), ...buttonTips(c, button, screen, o)].sort((a, b) => ORDER[a.prioridad] - ORDER[b.prioridad]),
  };
}

/** Cifras, urgencias y venta al por mayor que el texto afirma y no están en ninguna fuente. */
export function unverifiedClaims(texts: string[], sources: string[], wholesaleSources = sources): string[] {
  const bare = (n: string) => n.replace(/[.,]/g, '').replace(/^0+/, '') || '0'; const numbers = (t: string) => [...t.matchAll(/\d[\d.,]*/g)]; const known = new Set(numbers(sources.join(' ')).map((m) => bare(m[0]))); const all = texts.join(' ');
  const seen = new Set<string>(); const odd = numbers(all).filter((m) => { const n = bare(m[0]); if (known.has(n) || seen.has(n)) return false; seen.add(n); return true; }).sort((a, b) => bare(b[0]).length - bare(a[0]).length);
  const found = odd.map((m) => { const before = /(\S+\s+)?\S*$/.exec(all.slice(0, m.index))?.[0] ?? '', after = /^\S*(\s+\S+)?/.exec(all.slice(m.index + m[0].length))?.[0] ?? ''; return `cifra «${(before + m[0] + after).replace(/\s+/g, ' ').replace(/^[ ,.;:]+|[ ,.;:]+$/g, '')}»`; });
  const a = detectSignals(texts), b = detectSignals(sources);
  return [...found, ...a.urgencia.filter((u) => !b.urgencia.includes(u)).map((u) => `urgencia «${u}»`), ...(a.mayorista.length && !detectSignals(wholesaleSources).mayorista.length ? [`venta al por mayor «${a.mayorista[0]}»`] : [])];
}
