// Modo noche: qué se le dice al cliente fuera del horario laboral. Conversa y asesora, pero precios y cierre de la venta esperan a
// que abra ALVAGARA. Sin acceso a datos ni a la IA.
import type { Config } from './analysis/rules';
import { figures, inventedNumbers, unsupported } from './ai';
import { ASKS_ADVICE, compose, faq, ignores, LEAKS, LOST, ONLY_HELLO, PRICE_ASK, repeats, toneOf, unknownModels, YES, type Wish } from './wishes';
import { signalOf, UNSURE } from './handoff';
import { foreignIn, foreignReply, unsure } from './foreign';
import { DENIES, withoutBattery, type Product } from './inventory';
import { joined, withoutMeasures } from './specs';

/** Respuestas por cliente en cada cierre. Después calla hasta que abra la tienda. */
export const MAX_NIGHT = 15;
const DAY = 86_400, BOGOTA = -5 * 3600;
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const seconds = (hhmm: string) => Number(hhmm.slice(0, 2)) * 3600 + Number(hhmm.slice(3, 5)) * 60;
/** Inicio del día de Bogotá (epoch) y su día de la semana, lunes = 0. */
const dayOf = (now: number) => { const start = Math.floor((now + BOGOTA) / DAY) * DAY - BOGOTA; return { start, weekday: (new Date((start + BOGOTA) * 1000).getUTCDay() + 6) % 7 }; };
const clock = (hhmm: string) => { const h = Number(hhmm.slice(0, 2)); return `${h % 12 || 12}:${hhmm.slice(3, 5)} ${h < 12 ? 'a. m.' : 'p. m.'}`; };

/** «lunes a viernes, de 9:00 a. m. a 6:00 p. m.» */
export function hoursText(config: Config): string {
  const bh = config.business_hours; if (!bh || !bh.days.length) return '';
  const days = [...new Set(bh.days)].sort((a, b) => a - b); const run = days.length > 2 && days.at(-1)! - days[0]! === days.length - 1;
  return `${run ? `${DAYS[days[0]!]} a ${DAYS[days.at(-1)!]}` : days.map((d) => DAYS[d]).join(', ')}, de ${clock(bh.start ?? '00:00')} a ${clock(bh.end ?? '23:59')}`;
}
/** Cuándo vuelve a abrir la tienda. `now` y `at` en segundos. null si no hay ningún día de atención. */
export function nextOpen(now: number, config: Config): { at: number; when: string } | null {
  const bh = config.business_hours; if (!bh) return null;
  const today = dayOf(now); const start = bh.start ?? '00:00';
  for (let d = 0; d <= 7; d++) {
    const at = today.start + d * DAY + seconds(start); const weekday = (today.weekday + d) % 7;
    if (at > now && bh.days.includes(weekday)) return { at, when: `${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `el ${DAYS[weekday]}`} a las ${clock(start)}` };
  }
  return null;
}
/** A qué hora cerró la última vez, en segundos. */
export function lastClose(now: number, config: Config): number {
  const bh = config.business_hours; const today = dayOf(now);
  if (bh) for (let d = 0; d <= 7; d++) { const at = today.start - d * DAY + seconds(bh.end ?? '23:59'); if (at <= now && bh.days.includes((today.weekday + 14 - d) % 7)) return at; }
  return now - DAY;
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const THANKS = /^(?:\s|[,.;:!?¡¿)(]|\p{Extended_Pictographic}|\b(?:ok|okay|vale|listo|lista|bueno|dale|perfecto|muchas|mil|gracias|entiendo|entendido|si|no|claro|igualmente|feliz|buena|buenas|noche|noches|quedo|atento|atenta|chao|hasta|manana|super|genial)\b)+$/u;
/** Solo saludó: todavía no dice qué necesita. */
export const onlyHello = (text: string) => !text.trim() || ONLY_HELLO.test(plain(text));
/** «Ok, gracias»: después de haberle respondido, no hace falta nada más. */
export const courtesy = (text: string, asked = false) => THANKS.test(plain(text)) && (!asked || /\b(?:gracias|chao|hasta|noches?|atent[oa]|feliz)\b/.test(plain(text))); // «Sí» a una pregunta nuestra no es una despedida.

export interface Night {
  /** «mañana a las 9:00 a. m.» */ when: string;
  /** «buenas noches» */ greet: string;
  name: string;
  /** Cuántas veces ya se le respondió desde que cerró. */ sent: number;
  /** Ya hablaba con la tienda hace poco: no se le vuelve a saludar. */ known: boolean;
  /** Lo que escribió ahora. */ fresh: string;
  /** «lunes a sábado, de 9:00 a. m. a 7:00 p. m.» */ hours?: string;
}
/** Pide algo que no tiene nada que ver con la tienda: se le dice y no se anota como solicitud. */
export const notOurs = (fresh: string) => foreignIn(fresh)?.mixed === false;
/** El mensaje de siempre, cuando todavía no se sabe qué busca o no hay con qué asesorar. */
export const nightMessage = (n: Night) => tidy(plainMessage(n));
function plainMessage(n: Night): string {
  const hello = helloOf(n);
  if (signalOf(n.fresh) === 'bot') return `${hello}Sí, esta es una respuesta automática porque estamos fuera de horario laboral. Cuéntame qué necesitas y una persona del equipo lo revisa ${n.when}.`;
  if (notOurs(n.fresh)) return alienMessage(n, []);
  if (n.sent === 0) return onlyHello(n.fresh)
    ? `${hello}En este momento estamos fuera de horario laboral, pero te puedo ir asesorando y dejar lista tu solicitud para ${n.when}, cuando abramos. Cuéntame, ¿qué estás buscando?`
    : `${hello}En este momento estamos fuera de horario laboral, pero ya recibimos tu solicitud y quedamos pendientes para atenderte ${n.when}, cuando abramos. ¿Quieres agregar algún detalle?`;
  if (onlyHello(n.fresh)) return `Seguimos fuera de horario laboral. Cuéntame qué necesitas y lo dejamos anotado para ${n.when}.`;
  return n.sent === 1 ? `Listo, tu solicitud queda anotada. Quedamos pendientes para atenderte ${n.when}. ¿Quieres agregar algún detalle?` : `Perfecto, también queda anotado. Quedamos pendientes ${n.when}.`;
}
const helloOf = (n: Night) => (n.known ? '' : `Hola${n.name ? `, ${n.name}` : ''}, ${n.greet}. Te comunicas con ALVAGARA. `);
/** Pidió algo que no es de la tienda. No queda anotado. `talking`: ya hablaban de un equipo. */
export const alienMessage = (n: Night, sent: string[], talking = false) => tidy(`${helloOf(n)}${foreignReply({ name: '', greet: null, talking, sent, topic: !!foreignIn(n.fresh)?.topic })}${n.sent ? '' : ` Ahora estamos fuera de horario laboral y abrimos ${n.when}, pero te puedo ir asesorando.`}`);
/** No se sabe si lo que pide es de la tienda: se aclara, sin decirle que quedó anotado. */
export const unsureMessage = (n: Night, before: string[], sent: string[]) => (unsure(n.fresh, before) ? `${opening(n)}${sent.some((x) => x.includes(UNSURE)) ? 'Disculpa, no te entendí bien, y por aquí solo te puedo ayudar con tecnología. ¿Qué equipo o accesorio necesitas?' : UNSURE}` : '');
/** En la primera respuesta del cierre, antes de asesorar: que sepa que está cerrado y cuándo abren. */
export const opening = (n: Night) => `${helloOf(n)}${n.sent ? '' : `Ahora estamos fuera de horario laboral y abrimos ${n.when}, pero te puedo ir asesorando. `}`;

// ---------- Precios y cierre: esperan a que abran ----------
const CLOSES = /\b(?:compr(?:ar|arlo|arla|o)|pag(?:o|ar|arlo|arla)|separ\w*|apart(?:ar\w*|a|ame\w*|o)|reserv\w*|rebaj\w*|descuent\w*|cuotas?|credito|financ\w*|addi|me l[oa] llevo|l[oa] llevo|l[oa] quiero|disponib\w*|factura|parte de pago|link|nequi|cuenta)\b/;
const CHEAP = /\b(?:muy|tan|esta|que) car[oa]s?\b|no me alcanza/;
/** Pide precio, pagar, separar, descuento o envío: de noche eso se explica, no se resuelve. */
export const wantsDeal = (n: Night, w: Wish, lastOut = '') => {
  const t = plain(n.fresh); const known = !!w.focus || w.accepted || !!w.model;
  return PRICE_ASK.test(t) || CHEAP.test(t) || (CLOSES.test(t) && (known || !/\b(?:quiero|busco|quisiera|necesito|me gustaria) comprar\b/.test(t))) || (known && LOST.test(t)) || (!!w.focus && /Lo dejo anotado|Es el que quieres/.test(lastOut) && YES.test(t) && t.length < 40);
};
/** De qué equipo habla, con el color si ya lo escogió. Sin precio. */
export function thingOf(w: Wish, theirs: string[]): string {
  if (w.missing && !w.accepted) return w.missing;
  const p = w.focus; if (!p) return w.outside;
  const tone = [...theirs].reverse().map((x) => toneOf(p, x)).find(Boolean);
  return `${p.name}${tone ? ` en ${tone}` : ''}`;
}
export function dealMessage(n: Night, thing: string, sent: string[]): string {
  const t = plain(n.fresh), sorry = LOST.test(t) ? 'Tienes toda la razón, discúlpame. ' : '';
  const hours = n.hours ? ` Nuestro horario es ${n.hours}.` : '';
  const what = /\b(?:rebaj\w*|descuent\w*)\b/.test(t) || CHEAP.test(t) ? 'el precio y cualquier descuento los revisa el equipo' : /\b(?:cuotas?|credito|financ\w*|addi)\b/.test(t) ? 'el crédito y el precio los revisa el equipo' : /\b(?:disponib\w*)\b/.test(t) ? 'la disponibilidad y el precio los confirma el equipo' : 'el precio y el cierre de la compra los maneja el equipo';
  const What = what[0]!.toUpperCase() + what.slice(1), hello = helloOf(n);
  const options = thing ? [
    ...(sorry ? [`${sorry}Ya tengo claro que quieres el ${thing}: queda anotado, y ${n.when}, apenas abramos, te damos el precio y cerramos la compra.`] : []),
    `Ya dejé anotado que te interesa el ${thing}. ${What} en horario laboral: hay que esperar a que ALVAGARA abra y te atendemos ${n.when}.${hours} Mientras tanto, ¿quieres que te cuente algo más de ese equipo?`,
    `A esta hora solo te puedo asesorar; ${what} cuando abramos. Tu solicitud del ${thing} ya quedó anotada y te escribimos ${n.when}. ¿Tienes alguna otra duda del equipo?`,
    `Te entiendo. Como estamos cerrados, ${what}, y eso lo ven contigo ${n.when}. El ${thing} sigue anotado. ¿Te resuelvo alguna otra duda mientras tanto?`,
    `Eso queda pendiente para ${n.when}, apenas abramos: ${what}. Cualquier otra duda del ${thing} te la resuelvo por aquí.`,
  ] : [
    `${sorry}${What} en horario laboral: hay que esperar a que ALVAGARA abra y te atendemos ${n.when}.${hours} ¿Qué equipo te interesa? Así lo dejo anotado y te voy asesorando.`,
    `${sorry}A esta hora solo te puedo asesorar; ${what} cuando abramos. Dime qué equipo buscas y te escribimos con toda la información ${n.when}.`,
    `${sorry}Los precios te los damos ${n.when}. ¿Qué equipo quieres que deje anotado?`,
  ];
  return tidy(hello + (options.find((x) => !repeats(hello + x, sent.slice(-3))) ?? options.at(-1)!));
}
/** «a. m..» → «a. m.» */
const tidy = (s: string) => s.replace(/m\.\.(?!\.)/g, 'm.');
/** «Sí», cuando se le ofreció contarle más del equipo. */
export const moreAbout = (n: Night, thing: string, lastOut: string) => (thing && YES.test(plain(n.fresh)) && n.fresh.length < 25 && /algo más de ese equipo|otra duda|Cualquier otra duda/.test(lastOut) ? `Claro que sí. ¿Qué te gustaría saber del ${thing}: la pantalla, la batería, el rendimiento o si te sirve para lo que necesitas?` : '');
/** Una queja o alguien que pide una persona: de noche se anota y se dice cuándo lo atienden. */
export const careMessage = (n: Night) => `${helloOf(n)}Gracias por contármelo. ${n.sent ? 'A' : 'En este momento estamos fuera de horario laboral y a'} esta hora no hay asesores, pero ya dejé tu mensaje anotado para que una persona del equipo te atienda ${n.when}, apenas abramos. ¿Quieres agregar algún detalle para que lo tengan a la mano?`;

/** Lo que arma el código con el inventario, sin un solo precio. */
export function nightCompose(w: Wish, n: Night, business: string, sent: string[], lastOut: string): string {
  const info = faq(n.fresh, business); if (info) return opening(n) + info;
  for (const other of [false, true]) {
    const raw = compose(w, { name: '', greet: null, fresh: n.fresh, business, shown: lastOut, advice: ASKS_ADVICE.test(n.fresh), other });
    const s = raw.replace(/ - \$\d{1,3}(?:\.\d{3})*/g, '').replace(/ por \$\d{1,3}(?:\.\d{3})*/g, '').replace(/ está en \$\d{1,3}(?:\.\d{3})*/g, ' te puede servir').replace(/te l(os?) confirmo aparte/g, `te l$1 confirma el equipo ${n.when}`)
      .replace(/¿Quieres que te confirme el precio del [^?]*?, o te asesoro/g, '¿Te asesoro').replace(/¿Quieres que te confirme precio y disponibilidad\?/g, `El precio y la disponibilidad te los confirma el equipo ${n.when}.`)
      .replace(/¿Quieres que lo dejemos listo\?/g, '¿Lo dejo anotado para cuando abramos?').replace(/¿Te gustaría llevar ese o quieres que veamos otra opción\?/g, '¿Es el que quieres o miramos otra opción?');
    if (s && !/\$/.test(s) && !repeats(opening(n) + s, sent)) return tidy(opening(n) + s);
  }
  return '';
}

const CLAIMS_PERSON = /\bsoy (?:una persona|humano|humana|un asesor|una asesora|asesor|asesora)\b|\bno soy (?:un )?(?:bot|robot)\b/;
/** Lo que respalda la respuesta de noche: productos, datos del negocio y la conversación. */
export interface Support { facts: string; talk: string; inventory: Product[]; wish: Wish; sent: string[] }
/** Por qué no puede salir lo que escribió la IA de noche, o null si está bien. Puede asesorar; nunca dar un precio, prometer ni cerrar. */
export function nightProblem(reply: string, n: Night, s?: Support): string | null {
  const t = plain(reply), sources = [s?.facts ?? '', s?.talk ?? '', n.fresh, n.when, n.hours ?? ''];
  if (reply.length < 20 || reply.length > 700) return 'largo';
  if (figures(withoutBattery(withoutMeasures(reply))).size || /\$|\[\s*(?:p\s*\d|valor)/i.test(reply)) return 'cifras';
  if (/\b(?:cuesta|cuestan|vale|valen|descuento|promocion|gratis|te l[oa] (?:separo|aparto|reservo|envio))\b/.test(t)) return 'habla de precios o cierra la venta';
  if (DENIES.test(reply) || unsupported(reply, sources).length) return 'promete o niega';
  if (LEAKS.test(reply) || CLAIMS_PERSON.test(t) || /https?:|www\./.test(t)) return 'texto que no debe salir';
  if (inventedNumbers(joined(reply), sources).length) return 'números inventados';
  if (!s) return null;
  if (/fuera de(?:l)? horario|te comunicas con/.test(t)) return 'repite el aviso que ya agrega el sistema';
  if (unknownModels(reply, s.inventory, `${s.talk}\n${n.fresh}`).length) return 'nombra un equipo que no está';
  return repeats(reply, s.sent) ? 'repite' : ignores(reply, s.wish, n.fresh) ? 'vuelve a preguntar qué busca' : null;
}
