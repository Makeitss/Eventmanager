// Modo noche: qué se le dice al cliente fuera del horario laboral. Sin acceso a datos ni a la IA.
import type { Config } from './analysis/rules';
import { figures, inventedNumbers, unsupported } from './ai';
import { signalOf } from './handoff';
import { foreignIn } from './foreign';
import { DENIES } from './inventory';
import { LEAKS, ONLY_HELLO } from './wishes';

/** Respuestas por cliente en cada cierre: saluda, anota y confirma. Después calla hasta que abra la tienda. */
export const MAX_NIGHT = 3;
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
export const courtesy = (text: string) => THANKS.test(plain(text));

export interface Night {
  /** «mañana a las 9:00 a. m.» */ when: string;
  /** «buenas noches» */ greet: string;
  name: string;
  /** Cuántas veces ya se le respondió desde que cerró. */ sent: number;
  /** Ya hablaba con la tienda hace poco: no se le vuelve a saludar. */ known: boolean;
  /** Lo que escribió ahora. */ fresh: string;
}
/** Pide algo que no tiene nada que ver con la tienda: se le dice y no se anota como solicitud. */
export const notOurs = (fresh: string) => foreignIn(fresh)?.mixed === false;
/** El mensaje de siempre. Sale si el modo noche no tiene clave, si su IA falla o si lo que escribió no pasa los controles. */
export function nightMessage(n: Night): string {
  const hello = n.known ? '' : `Hola${n.name ? `, ${n.name}` : ''}, ${n.greet}. Te comunicas con ALVAGARA. `;
  if (signalOf(n.fresh) === 'bot') return `${hello}Sí, esta es una respuesta automática porque estamos fuera de horario laboral. Cuéntame qué necesitas y una persona del equipo lo revisa ${n.when}.`;
  if (notOurs(n.fresh)) return `${hello}${n.sent ? '' : 'En este momento estamos fuera de horario laboral. '}En ALVAGARA no manejamos ese tipo de productos: somos una tienda de tecnología. Si necesitas un celular, un computador o un accesorio, cuéntame y lo dejamos anotado para ${n.when}.`;
  if (n.sent === 0) return onlyHello(n.fresh)
    ? `${hello}En este momento estamos fuera de horario laboral, pero cuéntame qué necesitas y dejamos anotada tu solicitud para estar pendientes ${n.when}, cuando abramos.`
    : `${hello}En este momento estamos fuera de horario laboral, pero ya recibimos tu solicitud y quedamos pendientes para atenderte ${n.when}, cuando abramos. ¿Quieres agregar algún detalle?`;
  if (onlyHello(n.fresh)) return `Seguimos fuera de horario laboral. Cuéntame qué necesitas y lo dejamos anotado para ${n.when}.`;
  return n.sent === 1 ? `Listo, tu solicitud queda anotada. Quedamos pendientes para atenderte ${n.when}. ¡Gracias por escribirnos!` : `Perfecto, también queda anotado. Quedamos pendientes ${n.when}.`;
}

/** De noche no se vende ni se confirma nada. Estas palabras solo valen si las usó el cliente («preguntas por el precio…»). */
const TOPICS = /\b(?:disponib\w*|precios?|garantias?|envios?|creditos?|cuotas|reserv\w*|apart\w*|separ\w*)\b/g;
const SELLS = /\b(?:tenemos|cuesta|cuestan|valen|descuento|promocion|gratis|te recomiendo|claro que si)\b/;
const CLAIMS_PERSON = /\bsoy (?:una persona|humano|humana|un asesor|una asesora|asesor|asesora)\b|\bno soy (?:un )?(?:bot|robot)\b/;
/** Por qué no puede salir lo que escribió la IA de noche, o null si está bien. */
export function nightProblem(reply: string, n: Night): string | null {
  const t = plain(reply), said = plain(n.fresh);
  if (reply.length < 20 || reply.length > 420) return 'largo';
  if (figures(reply).size || reply.includes('$')) return 'cifras';
  if (DENIES.test(reply) || SELLS.test(t) || (t.match(TOPICS) ?? []).some((w) => !said.includes(w.slice(0, 5))) || unsupported(reply, [n.fresh, n.when]).length) return 'promete o vende';
  if (LEAKS.test(reply) || CLAIMS_PERSON.test(t) || /https?:|www\./.test(t)) return 'texto que no debe salir';
  if (!t.includes(plain(n.when))) return 'no dice cuándo abre';
  if (n.sent === 0 && !/fuera de(?:l| nuestro)? horario|horario laboral/.test(t)) return 'no avisa que está cerrado';
  if (inventedNumbers(reply, [n.when, n.fresh]).length) return 'números inventados';
  return n.known && /^\s*¡?hola\b/.test(t) ? 'vuelve a saludar' : null;
}
