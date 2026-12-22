/**
 * Motor de análisis por reglas, portado de docs/referencias/04_REGLAS_ANALISIS.ts sin cambiar su lógica
 * (solo ajustes de tipos). Los tiempos `t` son segundos epoch y la zona es Colombia (UTC-5 fija).
 * `\b` en JavaScript es solo ASCII: ningún patrón lo deja pegado a una letra con tilde.
 */

import { QUICK_REPLIES } from '../quick-replies';

/** Sube al cambiar una regla: los chats ya analizados se recalculan solos, por tandas (refreshStale). */
const RULES = 2;
export const TZ_OFFSET_SEC = -5 * 3600; // Colombia no tiene horario de verano

// ---------------------------------------------------------------------------------------------
// Catálogos por defecto (editables desde Configuración → Reglas)
// ---------------------------------------------------------------------------------------------
export const PRODUCTS: [string, RegExp][] = [
  ["iPhone", /\biphone|\bi\s?phone|\bip\s?1[1-9]\b/i],
  ["Samsung", /samsung|galaxy|\bs2[2-9]\b|\bs2[2-9]\s?(ultra|fe|plus)|\ba[0-9]{2}\b|z\s?flip|z\s?fold/i],
  ["Xiaomi / Redmi / Poco", /xiaomi|redmi|\bpoco\b|note\s?1[0-9]/i],
  ["Motorola", /motorola|\bmoto\s?[gez]\d*/i],
  ["Google Pixel", /\bpixel\b|google pixel/i],
  ["Otros celulares", /\bhonor\b|huawei|\boppo\b|\bvivo\s?[xyv]\d|realme|\btecno\b|infinix|doogee|\bzte\b/i],
  ["MacBook", /macbook|mac\s?book/i],
  ["Portátil", /port[aá]til|laptop|computador|\bpc\b|lenovo|\bdell\b|\basus\b|\bhp\b|acer|gamer|core\s?i[3579]|ryzen/i],
  ["iPad / Tablet", /\bipad|tablet|\btab\b/i],
  ["Nintendo", /nintendo|switch/i],
  ["PlayStation / Xbox", /\bps5\b|\bps4\b|playstation|xbox/i],
  ["Reloj", /apple\s?watch|\bwatch\b|reloj|smartwatch/i],
  ["Audífonos", /airpods|aud[ií]fonos|\bbuds\b/i],
  ["Starlink", /starlink/i],
  ["Accesorios", /cargador|\bcubo\b|cable|estuche|forro|vidrio templado|pencil|l[aá]piz|teclado|manilla/i],
];

export const PAYMENTS: [string, RegExp][] = [
  ["Vanti Listo", /vanti|recibo del gas|recibo de gas/i],
  ["Addi", /\baddi\b/i],
  ["Sistecrédito", /sistecr[eé]dito/i],
  ["Crédito / cuotas", /cr[eé]dito|cuotas|financ/i],
  ["Contado / efectivo", /contado|efectivo/i],
  ["Transferencia", /transferencia|transfer[ií]|nequi|daviplata|bancolombia|consign/i],
  ["Tarjeta", /tarjeta|dat[aá]fono/i],
  ["Abono / separar", /abono|apartar|separar/i],
];

export const CITIES = [
  "bogotá", "bogota", "medellín", "medellin", "cali", "barranquilla", "cartagena",
  "bucaramanga", "cúcuta", "cucuta", "pereira", "manizales", "ibagué", "ibague",
  "villavicencio", "neiva", "pasto", "montería", "monteria", "santa marta",
  "valledupar", "tunja", "armenia", "popayán", "popayan", "sincelejo", "soacha",
  "chía", "chia", "zipaquirá", "zipaquira", "funza", "mosquera", "madrid",
  "facatativá", "facatativa", "fusagasugá", "fusagasuga", "girardot", "sogamoso",
  "duitama", "yopal", "riohacha", "quibdó", "quibdo", "florencia", "envigado",
  "bello", "itagüí", "itagui", "palmira", "tuluá", "tulua", "buenaventura",
  "barrancabermeja", "floridablanca", "girón", "giron", "dosquebradas", "cajicá", "cajica",
];
export const CITY_CANON: Record<string, string> = {
  bogota: "Bogotá", medellin: "Medellín", cucuta: "Cúcuta", ibague: "Ibagué", monteria: "Montería",
  popayan: "Popayán", chia: "Chía", zipaquira: "Zipaquirá", facatativa: "Facatativá", fusagasuga: "Fusagasugá",
  quibdo: "Quibdó", itagui: "Itagüí", tulua: "Tuluá", giron: "Girón", cajica: "Cajicá",
};

export const WHOLESALE_RE =
  /revend|mayorist|al por mayor|cantidad m[ií]nima|para (mi|un|el) negocio|c[aá]mara de comercio|distribu|por cantidad|precios? (de )?mayor/i;

/** Pedidos por volumen: «20 unidades», «diez celulares», «tengo una tienda», «lista de precios». */
export const WHOLESALE_VOLUME_RE =
  /\b(\d{2,4}|diez|quince|veinte|treinta|cincuenta|cien)\s*(unidades|equipos|celulares|cajas|iphones?|port[aá]tiles|cargadores)\b|\bcajas? de\b|\b(mi|tengo (una|un)) (tienda|local|almac[eé]n|negocio)\b|lista de precios|\bnit\b/i;

/**
 * El mensaje que escribe el anuncio de Meta al hacer clic. Dice de qué anuncio llegó el cliente, pero no prueba nada de él:
 * quien toca el de revendedores «compra para revender» aunque quiera una sola unidad.
 */
export interface Ad { name: string; text: string; wholesale: boolean }
const wordsOf = (s?: string | null) => (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/g) ?? [];
/** El anuncio con el que empieza el chat. Se reconoce por sus primeras seis palabras: el cliente a veces cambia el final. */
export function adOf(first: string | null | undefined, ads: Ad[]): Ad | null {
  const body = ` ${wordsOf(first).join(" ")} `;
  return ads.find((a) => { const w = wordsOf(a.text).slice(0, 6); return w.length > 2 && body.includes(` ${w.join(" ")} `); }) ?? null;
}
/** Lo que el cliente agregó al mensaje del anuncio. */
const withoutAd = (body: string | null | undefined, ad: Ad | null) => { if (!ad) return body ?? ""; const own = new Set(wordsOf(ad.text)); return wordsOf(body).filter((w) => !own.has(w)).join(" "); };

// Venta cerrada: el cliente pagó o recibió, o el asesor confirmó el pago, la factura o el envío. Una pregunta no cuenta.
export const SALE_ADVISOR_RE = new RegExp(
  "gracias por (tu|su) compra|compra (confirmada|exitosa|realizada)|pago (recibido|confirmado)|recib(imos|[ií]) (tu|su|el) pago|" +
  "ya (qued[oó]|est[aá]) (pago|pagado|facturad)|(te|le) (env[ií]o|comparto|adjunto|mando) (la )?factura|n[uú]mero de gu[ií]a|gu[ií]a de (env[ií]o|despacho)|" +
  "ya (fue |qued[oó] )?(despachad|enviad)[oa]|(tu|su) pedido (ya )?(sali[oó]|va en camino|fue despachado)|" +
  "disfrut[ae] (tu|su) (nuevo |nueva )?(equipo|celular|iphone|compra|port[aá]til)|felicitaciones por (tu|su) (compra|nuevo|nueva)", "i");
export const SALE_CUSTOMER_RE = new RegExp(
  "ya (te |les )?(transfer[ií]|consign[eé]|pagu[eé])|ya hice (el |la )?(pago|transferencia|consignaci[oó]n)|" +
  "(env[ií]o|adjunto|te mando|aqu[ií] (est[aá]|va)) (el )?comprobante|comprobante de (pago|transferencia)|" +
  "ya (me )?lleg[oó] (el|mi) (equipo|celular|iphone|pedido|port[aá]til)", "i");

// Etapas (orden de avance: la conversación queda en la MÁS AVANZADA a la que llegó)
export const STAGES = [
  "En conversación", "Solo mensaje automatizado", "Cotizado", "Pasado a gerente",
  "En financiación", "Visita agendada", "Sin respuesta",
] as const; // + "Venta cerrada" (la detectan las reglas o se pone a mano) y "Perdido" (solo a mano)
export type Stage = (typeof STAGES)[number] | "Venta cerrada" | "Perdido";

export const VISIT_RE = new RegExp(
  "te esperamos|los esperamos|nos vemos (el|ma[ñn]ana|hoy|en la tienda)|" +
  "(pas[oaá]r?[eé]?|voy|ir[eé]?|visitar|acerc[ao]r?(te|me)?|llegar?[eé]?)\\b[^\\n]{0,40}\\b(tienda|local|centro comercial|alta tecnolog|punto f[ií]sico)|" +
  "(visita|cita)\\b[^\\n]{0,30}\\b(tienda|local|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|ma[ñn]ana|hoy)|" +
  "(agend|program|separ)\\w*\\b[^\\n]{0,40}\\b(visita|tienda|local)", "i");
export const CALL_RE = /llam|llamada|te marco|te timbro/i;
export const FIN_PROVIDER_RE = /vanti|addi|sistecr[eé]dito|banco de bogot[aá]|cr[eé]dito|financ/i;
export const FIN_PROCESS_RE = new RegExp(
  "recibo (del|de) gas|recibo p[uú]blico|\\bcupo\\b|titular|c[eé]dula|\\bppt\\b|estudio|aprobad|preaprobad|" +
  "solicitud|formulario|validamos|validar|video (del|de la) due|autorizaci[oó]n|link de addi|documentos|" +
  "desembols|cuota inicial|firm(a|ar) (el )?pagar", "i");
export const GERENTE_RE =
  /gerente|gerencia comercial|te (voy a )?transfer|le pas[eé] (el|tu) contacto|encargad[ao] de (los )?distribuidores/i;
export const FOLLOWUP_RE = /a[uú]n est[aá]s? interesad|sigues interesad|qued[oó] atent|qued[oó] pendiente|pudiste revisar/i;

export const PRICE_RE = /\$\s?\d{1,3}(?:[.,']\d{3}){1,2}\b|\b\d{1,3}(?:[.,']\d{3}){2}\b/g;
export const NAME_RE =
  /(?:mi nombre es|me llamo|habla con|hablas con)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?)/;
export const ADVISOR_SOY_RE = /[Ss]oy ([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+ [A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)/;
export const IPHONE_MODEL_RE = /iphone\s*(1[1-9]|[xX][rRsS]?)\s*(pro\s*max|pro|plus|air|mini|e)?/gi;

// Mensajes automáticos de WhatsApp Business (llegan sin texto): no cuentan como respuesta del asesor.
export const AUTO_TYPES = new Set(["automated_greeting_message", "away_message"]);

// Cierre de cortesía del cliente (no requiere respuesta)
export const COURTESY_RE = new RegExp(
  "^[\\W_]*(?:(?:ok[a-z]*|vale|listo|dale|bueno|perfecto|s[uú]per|genial|excelente|claro|entendido|" +
  "muchas gracias|mil gracias|gracias|bendiciones|igualmente|de nada|feliz (?:d[ií]a|tarde|noche)|" +
  "buen (?:d[ií]a)|buenas noches|chao|adi[oó]s|hasta luego|👍|🙏|🙌|👌|❤️|😊|☺️)[\\W_]*){1,4}$", "i");

// Último mensaje del asesor que deja la conversación en manos de otro o la cierra
export const HANDOFF_RE = new RegExp(
  "gerente.{0,120}(comunic|contact|escrib|llam)|" +
  "(en breve|pronto|m[aá]s tarde|ahorita|ma[nñ]ana).{0,60}(comunic|contact|escrib|llam)|" +
  "te (va|van|vamos|voy) a (contactar|llamar|escribir|comunicar)|" +
  "(se|nos) (pondr[aá]n?|comunicar[aá]n?|contactar[aá]n?) (en contacto|contigo)|" +
  "ya (la|el) (gerente|asesor[a]?|encargad[oa]) tiene tu (contacto|n[uú]mero)|" +
  "qued(o|amos) (muy )?(atent|pendiente)|estaremos atent|" +
  "cualquier (cosa|duda|inquietud|pregunta)|" +
  "feliz (d[ií]a|tarde|noche|fin de semana)|que (tengas?|est[eé]s?) (un |una )?(muy )?(buen|feliz|lind|excelente)", "i");

export const MISSED_CALL = ["miss", "reject", "declin", "unanswer", "busy", "cancel", "timeout", "perdid"];

// ---------------------------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------------------------
export interface Msg {
  t: number;                 // segundos epoch
  from_me: boolean;
  type: string;              // chat | image | video | ptt | audio | document | sticker | call_log | revoked | ciphertext | automated_greeting_message | away_message ...
  body?: string | null;
  duration?: number | null;
  extra?: { outcome?: string | null; duration?: number | null; video?: boolean } | string | null;
  auto?: boolean;
}
export interface Config {
  business_hours?: { start: string; end: string; days: number[] };   // days: 0 = lunes
  sla_minutes?: number;                // 15
  cold_after_hours?: number;           // 24
  no_reply_hours?: number;             // 3
  auto_reply_patterns?: string[];
  followup_patterns?: string[];
  /** Mensajes de los anuncios. */
  ads?: Ad[];
  /** Números y usuarios internos: no son clientes. */
  excluded?: string[];
}
export const DEFAULT_CONFIG: Required<Config> = {
  business_hours: { start: "09:00", end: "18:00", days: [0, 1, 2, 3, 4] },
  sla_minutes: 15,
  cold_after_hours: 24,
  no_reply_hours: 3,
  auto_reply_patterns: ["Bienvenido(a) a ALVAGARA", "Gracias por comunicarte", "Sigue respondiendo con mensajes automáticos"],
  followup_patterns: ["aún estas interesado", "aún estás interesado", "aun estas interesado"],
  ads: [],
  excluded: [],
};

// ---------------------------------------------------------------------------------------------
// Utilidades de tiempo
// ---------------------------------------------------------------------------------------------
const low = (s?: string | null) => (s ?? "").toLowerCase();

/** Fecha "local Colombia" a partir de epoch (devuelve un Date cuyos getUTC* son la hora de Bogotá). */
const co = (ts: number) => new Date((ts + TZ_OFFSET_SEC) * 1000);
const hhmm = (ts: number) => { const d = co(ts); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
/** Lunes = 0 … domingo = 6 (como Python weekday()). */
const weekday = (ts: number) => (co(ts).getUTCDay() + 6) % 7;

export function fmtSecs(sec: number | null | undefined): string {
  if (sec == null) return "—";
  sec = Math.floor(sec);
  if (sec < 60) return `${sec} s`;
  if (sec < 3600) return `${Math.floor(sec / 60)} min`;
  const mins = Math.floor(sec / 60); const h = Math.floor(mins / 60); const m = mins % 60;
  if (h < 48) return `${h} h ${String(m).padStart(2, "0")} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}
export const fmtCop = (v: number) => "$" + v.toLocaleString("en-US").replace(/,/g, ".");

export function inBusinessHours(ts: number, cfg: Config): boolean {
  const bh = cfg.business_hours; if (!bh) return true;
  if (!bh.days.includes(weekday(ts))) return false;
  const t = hhmm(ts);
  return (bh.start ?? "00:00") <= t && t < (bh.end ?? "23:59");
}

/** Segundos entre t0 y t1 DENTRO del horario laboral. Ej.: cliente escribe 7 p. m., asesor responde 9:05 a. m. → 5 min. */
export function businessSeconds(t0: number | null, t1: number | null, cfg: Config): number {
  if (t0 == null || t1 == null || t1 <= t0) return 0;
  const bh = cfg.business_hours; if (!bh) return t1 - t0;
  const [sh, sm] = bh.start.split(":").map(Number) as [number, number]; const [eh, em] = bh.end.split(":").map(Number) as [number, number];
  let dayStart = Math.floor((t0 + TZ_OFFSET_SEC) / 86400) * 86400 - TZ_OFFSET_SEC; // 00:00 Bogotá del día de t0
  const lastDay = Math.floor((t1 + TZ_OFFSET_SEC) / 86400) * 86400 - TZ_OFFSET_SEC;
  let total = 0;
  for (let i = 0; i < 400 && dayStart <= lastDay; i++, dayStart += 86400) {
    if (!bh.days.includes(weekday(dayStart + 1))) continue;
    const ws = dayStart + sh * 3600 + sm * 60; const we = dayStart + eh * 3600 + em * 60;
    total += Math.max(0, Math.min(t1, we) - Math.max(t0, ws));
  }
  return total;
}

// ---------------------------------------------------------------------------------------------
// Detectores
// ---------------------------------------------------------------------------------------------
const squash = (s?: string | null) => (s ?? "").toLowerCase().trim().replace(/([a-záéíóúñ])\1+/g, "$1"); // 'Listoo dalee' → 'listo dale'

export function isAuto(m: Msg, patterns: string[]): boolean {
  if (!m.from_me) return false;
  if (AUTO_TYPES.has(m.type)) return true;
  const body = low(m.body);
  return patterns.some((p) => p && body.includes(p.toLowerCase()));
}
export const isCourtesy = (m: Msg) => m.type === "sticker" || (m.type === "chat" && COURTESY_RE.test(squash(m.body)));
/** Confirmación corta sin pregunta ni datos: 'listo', 'ok dale', 'perfecto'. */
export function isShortAck(m: Msg): boolean {
  if (m.type === "sticker") return true;
  if (m.type !== "chat") return false;
  const b = (m.body ?? "").trim();
  return b.length > 0 && b.length <= 40 && !b.includes("?") && !/\d/.test(b) && b.split(/\s+/).length <= 6;
}
export function parsePrices(text: string): number[] {
  const out: number[] = [];
  for (const m of (text ?? "").match(PRICE_RE) ?? []) {
    const digits = m.replace(/\D/g, ""); if (!digits) continue;
    let v = parseInt(digits, 10);
    if (m.trim().startsWith("$") && v >= 300 && v <= 20000 && digits.length <= 5) v *= 1000; // "$4.800" = 4.800.000
    if (v >= 50000 && v <= 40000000) out.push(v);
  }
  return out;
}
function callExtra(m: Msg): { outcome?: string | null; duration?: number | null; video?: boolean } {
  const ex = m.extra;
  if (ex && typeof ex === "object") return ex;
  if (typeof ex === "string" && ex) { try { const v = JSON.parse(ex); return v && typeof v === "object" ? v : {}; } catch { return {}; } }
  return {};
}

const failedCall = (m: Msg) => m.type === "call_log" && m.from_me && MISSED_CALL.some((w) => low(callExtra(m).outcome).includes(w));
/** ¿El equipo atendió al cliente con esto? Un mensaje nuestro o una llamada suya que sí se contestó. */
export const attends = (m: Msg) => (m.from_me ? !failedCall(m) : m.type === "call_log" && ["answered", "accepted"].includes(low(callExtra(m).outcome)));

/** Lo que afirma un texto: una pregunta («¿quieres pasar por la tienda?», «¿ya te llegó el equipo?») no es un hecho. */
const stated = (s: string) => s.replace(/[^.!?\n]*\?/g, " ");
const CANNED = QUICK_REPLIES.map((q) => q.body.slice(0, 60));
/** Una respuesta rápida es un texto fijo («Te esperamos para atenderte»): no dice en qué va este cliente. */
const told = (m: Msg) => (m.from_me && CANNED.some((c) => (m.body ?? "").includes(c)) ? "" : m.body ?? "");
/** Con qué reglas y anuncios se analizó un chat. Si ya no es la misma marca, hay que recalcularlo. */
export function rulesStamp(ads: Ad[]): string {
  let h = 0; for (const c of JSON.stringify(ads)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${RULES}-${h.toString(36)}`;
}

// ---------------------------------------------------------------------------------------------
// analyze(): una conversación → todas las métricas (equivale a analyzer.analyze)
// ---------------------------------------------------------------------------------------------
export function analyze(messages: Msg[], meta: { last_t?: number }, cfgIn: Config = {}, nowSec = Math.floor(Date.now() / 1000)) {
  const cfg = { ...DEFAULT_CONFIG, ...cfgIn };
  const sla = cfg.sla_minutes * 60;
  const msgs = [...messages].sort((a, b) =>
    a.t - b.t || Number(!!a.from_me) - Number(!!b.from_me) || Number(AUTO_TYPES.has(a.type)) - Number(AUTO_TYPES.has(b.type)));
  // Llamar y que no contesten no es haberle respondido al cliente.
  for (const m of msgs) m.auto = isAuto(m, cfg.auto_reply_patterns) || failedCall(m);

  const them = msgs.filter((m) => !m.from_me);
  const mine = msgs.filter((m) => m.from_me);
  const humanMine = mine.filter((m) => !m.auto);

  // ---- tiempos (solo cuenta el horario laboral) ----
  const resp: number[] = [], respRaw: number[] = [], custResp: number[] = [];
  let firstResponse: number | null = null, firstResponseRaw: number | null = null;
  let pendingCustomer: number | null = null, pendingMe: number | null = null;
  for (const m of msgs) {
    if (!m.from_me && !attends(m)) {
      if (pendingCustomer === null) pendingCustomer = m.t;
      if (pendingMe !== null) { custResp.push(m.t - pendingMe); pendingMe = null; }
    } else {
      if (m.auto) continue;
      if (pendingCustomer !== null) {
        const raw = m.t - pendingCustomer; const delta = businessSeconds(pendingCustomer, m.t, cfg);
        resp.push(delta); respRaw.push(raw);
        if (firstResponse === null) { firstResponse = delta; firstResponseRaw = raw; }
        pendingCustomer = null;
      }
      pendingMe = m.t;
    }
  }

  // ---- ¿está esperando respuesta? ----
  const lastHuman = [...msgs].reverse().find((m) => !m.auto) ?? null;
  let waiting = !!(lastHuman && !attends(lastHuman));
  let closedReason: string | null = null;
  if (waiting && humanMine.length) {
    let lastReplyI = -1; msgs.forEach((m, i) => { if (m.from_me && !m.auto) lastReplyI = i; });
    const trailing = msgs.slice(lastReplyI + 1).filter((m) => !m.from_me);
    const lastReply = low(msgs[lastReplyI]!.body);
    if (trailing.every(isCourtesy)) closedReason = "cortesía";                       // "gracias", "ok", "listo 👍"
    else if (HANDOFF_RE.test(lastReply) && trailing.every(isShortAck)) closedReason = "traspaso / despedida";
  }
  if (closedReason) { waiting = false; pendingCustomer = null; }
  const waitingSince = waiting ? pendingCustomer : null;
  const waitingSec = waitingSince ? businessSeconds(waitingSince, nowSec, cfg) : null;       // horario laboral
  const waitingRawSec = waitingSince ? nowSec - waitingSince : null;                          // reloj corrido

  // ---- contenido ----
  const textAll = msgs.map((m) => low(m.body)).join(" \n");
  const textThem = them.map((m) => low(m.body)).join(" \n");
  const hits = (text: string) => {
    const out: [string, number, number][] = [];
    for (const [name, rx] of PRODUCTS) {
      const g = new RegExp(rx.source, "gi"); const found = [...text.matchAll(g)];
      if (found.length) out.push([name, found.length, found[0]!.index ?? 0]);
    }
    return out;
  };
  const textMeShort = humanMine.filter((m) => (m.body ?? "").length < 600).map((m) => low(m.body)).join(" \n");
  let h = hits(textThem); if (!h.length) h = hits(textMeShort);       // primero lo que pide el CLIENTE; si no, lo que ofrece el asesor
  h.sort((a, b) => b[1] - a[1] || a[2] - b[2]);
  const products = h.map((x) => x[0]);
  const models = [...new Set([...textAll.matchAll(IPHONE_MODEL_RE)].map((r) => `iPhone ${r[1]!.toUpperCase()} ${titleCase(r[2] ?? "")}`.trim()))].sort();
  const payments = PAYMENTS.filter(([, rx]) => rx.test(textAll)).map(([n]) => n);
  const cities: string[] = [];
  for (const c of CITIES) {
    // Límites Unicode (en JS `\b` no ve "á" como letra: "bogotá," no cerraba la palabra).
    if (new RegExp("(?<![\\p{L}\\p{N}_])" + c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}\\p{N}_])", "u").test(textThem)) {
      const canon = CITY_CANON[c] ?? titleCase(c); if (!cities.includes(canon)) cities.push(canon);
    }
  }
  const prices = [...new Set(humanMine.flatMap((m) => parsePrices(m.body ?? "")))].sort((a, b) => a - b);
  // Mayorista: solo por lo que dice el CLIENTE, sin el texto que escribió el anuncio.
  const ad = adOf(them[0]?.body, cfg.ads);
  const customerOwn = them.map((m, i) => (i ? m.body ?? "" : withoutAd(m.body, ad))).join(" \n");
  const wholesale = WHOLESALE_RE.test(customerOwn) || WHOLESALE_VOLUME_RE.test(customerOwn);

  let detectedName: string | null = null;
  for (const m of msgs) { const mm = NAME_RE.exec(m.body ?? ""); if (mm && !m.from_me) detectedName = mm[1]!; }
  let advisorNamed: string | null = null;
  for (const m of [...humanMine, ...mine.filter((x) => x.auto)]) {
    const mm = NAME_RE.exec(m.body ?? "") ?? ADVISOR_SOY_RE.exec(m.body ?? ""); if (mm) advisorNamed = mm[1]!;
  }

  // ---- etapa (reglas; la IA la confirma si está activa) ----
  let stage: Stage; let stageEvidence = "";
  const firstMatch = (rx: RegExp, pool: Msg[]) => { for (const m of pool) { if (rx.test(told(m))) return m; } return null; };
  let visitM: Msg | null = null;
  // Que el negocio pregunte «¿quieres pasar por la tienda?» es una invitación, no una visita agendada.
  for (const m of msgs) { const b = m.from_me ? stated(told(m)) : m.body ?? ""; if (!m.auto && VISIT_RE.test(b) && !CALL_RE.test(b)) visitM = m; } // la ÚLTIMA que cumpla
  const finProcM = firstMatch(FIN_PROCESS_RE, msgs.filter((m) => !m.auto));
  const finActive = !!(finProcM && FIN_PROVIDER_RE.test(textAll));
  const gerM = firstMatch(GERENTE_RE, humanMine);
  const saleM = humanMine.find((m) => SALE_ADVISOR_RE.test(stated(told(m)))) ?? them.find((m) => SALE_CUSTOMER_RE.test(stated(m.body ?? ""))) ?? null;
  if (saleM) { stage = "Venta cerrada"; stageEvidence = (saleM.body ?? "").slice(0, 160); }
  else if (!humanMine.length) stage = mine.length ? "Solo mensaje automatizado" : "Sin respuesta";
  else if (visitM) { stage = "Visita agendada"; stageEvidence = (visitM.body ?? "").slice(0, 160); }
  else if (finActive) { stage = "En financiación"; stageEvidence = (finProcM!.body ?? "").slice(0, 160); }
  else if (gerM) { stage = "Pasado a gerente"; stageEvidence = (gerM.body ?? "").slice(0, 160); }
  else if (prices.length) stage = "Cotizado";
  else {
    const lastH = humanMine[humanMine.length - 1]!;
    const clientAfter = them.filter((m) => m.t > lastH.t);
    const silentH = (nowSec - lastH.t) / 3600;
    if (!clientAfter.length && (FOLLOWUP_RE.test(lastH.body ?? "") || silentH >= cfg.no_reply_hours)) {
      stage = "Sin respuesta"; stageEvidence = "El cliente no ha vuelto a responder al asesor";
    } else stage = "En conversación";
  }

  const lastT = msgs.length ? msgs[msgs.length - 1]!.t : meta.last_t ?? 0;
  const cold = !!(msgs.length && msgs[msgs.length - 1]!.from_me && nowSec - lastT > cfg.cold_after_hours * 3600 && stage !== "Venta cerrada");
  const mainTopic = products[0] ?? (wholesale ? "Compra mayorista" : "Sin producto identificado");

  // ---- llamadas ----
  const calls = msgs.filter((m) => m.type === "call_log");
  let nIn = 0, nOut = 0, missedIn = 0, missedOut = 0, nVideo = 0, callSecs = 0, withDetail = 0;
  for (const m of calls) {
    const ex = callExtra(m); const dur = ex.duration ?? m.duration ?? null; const outcome = low(ex.outcome);
    const hasDetail = !!outcome || dur != null; withDetail += Number(hasDetail);
    const missed = (!!outcome && MISSED_CALL.some((w) => outcome.includes(w))) || (hasDetail && !outcome && !dur);
    if (ex.video) nVideo++; if (dur) callSecs += Math.floor(dur);
    if (m.from_me) { nOut++; missedOut += Number(missed); } else { nIn++; missedIn += Number(missed); }
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const med = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const k = s.length >> 1; return s.length % 2 ? s[k]! : (s[k - 1]! + s[k]!) / 2; };

  const result = {
    n_msgs: msgs.length, n_in: them.length, n_out: mine.length, n_out_auto: mine.length - humanMine.length,
    n_audio: msgs.filter((m) => m.type === "ptt" || m.type === "audio").length,
    n_media: msgs.filter((m) => ["image", "video", "document", "sticker"].includes(m.type)).length,
    n_calls: calls.length, n_calls_in: nIn, n_calls_out: nOut, n_calls_missed_in: missedIn, n_calls_missed_out: missedOut,
    n_video_calls: nVideo, call_secs: callSecs, calls_with_detail: withDetail,
    first_t: msgs[0]?.t ?? null, last_t: lastT, last_from_me: !!(msgs.length && msgs[msgs.length - 1]!.from_me),
    started_by_customer: !!(msgs.length && !msgs[0]!.from_me),
    duration_sec: msgs.length > 1 ? msgs[msgs.length - 1]!.t - msgs[0]!.t : 0,
    first_response_sec: firstResponse, first_response_raw_sec: firstResponseRaw,
    avg_response_sec: avg(resp), median_response_sec: med(resp),
    max_response_sec: resp.length ? Math.max(...resp) : null, max_response_raw_sec: respRaw.length ? Math.max(...respRaw) : null,
    n_responses: resp.length, sla_breaches: resp.filter((x) => x > sla).length,
    avg_customer_response_sec: avg(custResp),
    waiting, waiting_since: waitingSince, waiting_sec: waitingSec, waiting_raw_sec: waitingRawSec, closed_reason: closedReason,
    cold, products, models, main_topic: mainTopic, wholesale, ad: ad?.name ?? null, payments, cities, prices,
    stage, stage_source: "reglas", stage_evidence: stageEvidence,
    detected_name: detectedName, advisor_named: advisorNamed,
  };
  return { ...result, auto_summary: buildSummary(result) };
}
const titleCase = (s: string) => s.replace(/\w\S*/g, (w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase());

export interface SummaryInput {
  wholesale: boolean; models: string[]; products: string[]; payments: string[]; cities: string[]; prices: number[]; stage: string;
  n_calls: number; n_calls_in: number; n_calls_out: number; n_calls_missed_in: number; waiting: boolean; waiting_sec: number | null;
}
export function buildSummary(a: SummaryInput): string {
  const p: string[] = [];
  p.push(a.wholesale ? "Mayorista" : "Cliente");
  const interest = a.models.length ? a.models : a.products;
  if (interest.length) p.push("interesado en " + interest.slice(0, 4).join(", "));
  if (a.payments.length) p.push("pago: " + a.payments.slice(0, 3).join(", "));
  if (a.cities.length) p.push(a.cities.slice(0, 2).join(", "));
  if (a.prices.length) p.push("cotizado: " + a.prices.slice(0, 3).map(fmtCop).join(" / "));
  if (a.n_calls) {
    const det: string[] = [];
    if (a.n_calls_in) det.push(`${a.n_calls_in} del cliente`);
    if (a.n_calls_out) det.push(`${a.n_calls_out} del asesor`);
    if (a.n_calls_missed_in) det.push(`${a.n_calls_missed_in} perdida${a.n_calls_missed_in !== 1 ? "s" : ""}`);
    p.push(`📞 ${a.n_calls} llamada${a.n_calls !== 1 ? "s" : ""}` + (det.length ? ` (${det.join(", ")})` : ""));
  }
  p.push("etapa: " + a.stage);
  if (a.waiting && a.waiting_sec != null) p.push("⚠ esperando respuesta hace " + fmtSecs(a.waiting_sec) + " (en horario laboral)");
  return p.join(" · ");
}

// ---------------------------------------------------------------------------------------------
// Alertas (alerts.py)
// ---------------------------------------------------------------------------------------------
export const ALERT_DEFAULTS = {
  enabled: true, wait_minutes: 15, repeat_minutes: 30, ignore_after_hours: 48, stale_line_minutes: 30,
  only_business_hours: true, windows_notification: true /* → en el CRM: notificación del navegador/push */,
};
export function waitingList<T extends { waiting: boolean; waiting_sec: number | null; waiting_raw_sec: number | null }>(convs: T[], st = ALERT_DEFAULTS): T[] {
  const lo = st.wait_minutes * 60, hi = st.ignore_after_hours * 3600;
  return convs
    .filter((c) => c.waiting && c.waiting_sec != null && c.waiting_sec >= lo && (c.waiting_raw_sec || c.waiting_sec) <= hi)
    .sort((a, b) => (b.waiting_sec! - a.waiting_sec!));
}
export function alertShouldRun(cfg: Config, st = ALERT_DEFAULTS, now = Math.floor(Date.now() / 1000)) {
  return st.enabled && (!st.only_business_hours || inBusinessHours(now, cfg));
}
/** Mensajes de "línea sin datos" (alerts.line_problem) → úsalos como `reason` en el CRM. */
export function lineProblem(hb: { at?: number; tabs?: { page?: string | { state?: string }; frozen?: boolean }[] } | null, now: number, lastSync?: number | null): string {
  if (!hb || now - (hb.at ?? 0) > 25 * 60)
    return "No llegan datos de esa línea. Revisa que WhatsApp esté vinculado y el puente (bridge) en línea; si usa la extensión, abre web.whatsapp.com en ese perfil y presiona F5.";
  const tabs = hb.tabs ?? [];
  if (!tabs.length) return "No hay ninguna pestaña de WhatsApp Web abierta en ese perfil. Ábrela en web.whatsapp.com.";
  const states = tabs.map((t) => (typeof t.page === "object" && t.page ? t.page.state : null));
  if (tabs.some((t) => t.frozen)) return "Chrome puso a dormir la pestaña de WhatsApp. Agrega web.whatsapp.com a 'Mantener siempre activos estos sitios' y presiona F5.";
  if (tabs.some((t) => t.page === "recargada")) return "Chrome había descargado la pestaña de WhatsApp; la extensión la volvió a cargar.";
  if (states.includes("sin_libreria")) return "WhatsApp Web se actualizó y la librería de lectura (wa-js) no es compatible. Hay que actualizarla.";
  if (states.includes("sin_sesion")) return "WhatsApp cerró la sesión y pide el código QR. Escanéalo con el celular de esa línea.";
  if (states.includes("sin_extension")) return "La pestaña de WhatsApp se abrió antes de recargar la extensión. Presiona F5.";
  if (states.includes("error_servidor")) return "La extensión no logra enviar al servidor. Revisa la clave de acceso.";
  if (states.includes("cargando")) return "WhatsApp Web sigue cargando. Si no termina, presiona F5.";
  return "La extensión responde pero no envía lecturas. Presiona F5 en WhatsApp Web.";
}

// ---------------------------------------------------------------------------------------------
// Prioridad de seguimiento (exportar_seguimiento.py) y puntaje de oportunidad (exportar_oportunidades.py)
// ---------------------------------------------------------------------------------------------
export const HOT_STAGES = new Set(["Visita agendada", "En financiación", "Pasado a gerente"]);
export function followUpPriority(c: { waiting: boolean; stage: string }, temp?: string) {
  if (c.stage === "Venta cerrada" && !c.waiting) return "4 Baja";
  if (c.waiting) return "1 Urgente";
  if (temp === "caliente" || HOT_STAGES.has(c.stage)) return "2 Alta";
  if (c.stage === "Cotizado" || c.stage === "En conversación" || temp === "tibio") return "3 Media";
  return "4 Baja";
}
export interface AiResult {
  venta_cerrada?: boolean; cotizado?: boolean; paso_a_gerente?: boolean; financiacion_iniciada?: boolean; visita_agendada?: boolean;
  cliente_dejo_de_responder?: boolean; tema?: string; modelo?: string; mayorista?: boolean; resumen?: string;
  siguiente_paso?: string; temperatura?: "caliente" | "tibio" | "frío"; evidencia?: string; etapa?: Stage; tipo_cliente?: string;
}
export function opportunityScore(c: { stage: string; prices?: number[]; payments?: string[]; models?: string[]; cities?: string[]; n_in?: number; waiting?: boolean }, ai: AiResult = {}) {
  if (c.stage === "Venta cerrada") return { score: 0, why: ["venta cerrada"], level: null }; // Ya no es una oportunidad abierta.
  let pts = 0; const why: string[] = [];
  const add = (n: number, txt: string) => { pts += n; if (n > 0) why.push(txt); };
  if (c.stage === "Visita agendada" || ai.visita_agendada) add(40, "visita agendada");
  if (c.stage === "En financiación" || ai.financiacion_iniciada) add(40, "financiación en proceso");
  if (c.stage === "Pasado a gerente" || ai.paso_a_gerente) add(20, "pasado a gerente");
  if (c.stage === "Cotizado" || ai.cotizado || c.prices?.length) add(20, "ya se le cotizó");
  add(({ caliente: 30, tibio: 12, "frío": -15 } as Record<string, number>)[ai.temperatura ?? ""] ?? 0, `cliente ${ai.temperatura ?? ""} (IA)`);
  const pays = c.payments ?? [];
  if (pays.includes("Abono / separar")) add(20, "quiere abonar/separar");
  else if (pays.length) add(10, "habló de forma de pago (" + pays.slice(0, 2).join(", ") + ")");
  if (c.models?.length) add(8, "pidió un modelo concreto");
  if (c.cities?.length) add(5, "dio su ciudad");
  const nIn = c.n_in ?? 0;
  if (nIn >= 8) add(12, `muy participativo (${nIn} mensajes)`); else if (nIn >= 4) add(8, `participativo (${nIn} mensajes)`);
  if (c.waiting) add(15, "está esperando respuesta");
  if (ai.cliente_dejo_de_responder) add(-10, "");
  const score = Math.max(0, Math.min(100, pts));
  return { score, why, level: score >= 60 ? "Alta" : score >= 35 ? "Media" : null }; // se excluyen "Solo mensaje automatizado" y chats sin mensajes del cliente
}
export function opportunityAction(c: { waiting: boolean; stage: string }, ai: AiResult = {}) {
  if (c.waiting) return "Responderle ya: el cliente escribió de último.";
  if (c.stage === "Venta cerrada") return "Confirmar la entrega y pedir una reseña o un referido.";
  if (c.stage === "Visita agendada" || ai.visita_agendada) return "Confirmar la visita (día, hora, producto apartado).";
  if (c.stage === "En financiación" || ai.financiacion_iniciada) return "Hacer seguimiento al estudio de crédito y pedir documentos faltantes.";
  if (c.stage === "Pasado a gerente" || ai.paso_a_gerente) return "Confirmar con gerencia si ya lo contactaron y cerrar el pedido mayorista.";
  if (ai.cliente_dejo_de_responder) return "Retomar con mensaje personalizado sobre lo cotizado (disponibilidad, forma de pago).";
  return ai.siguiente_paso || "Retomar la conversación y proponer cierre.";
}

// ---------------------------------------------------------------------------------------------
// Clasificación con IA (classifier.py). La IA responde 6 preguntas sí/no + datos; el CÓDIGO calcula la etapa.
// ---------------------------------------------------------------------------------------------
export const TOPICS = [...PRODUCTS.map(([n]) => n), "Compra mayorista", "Varios productos", "Sin producto identificado"];
const B = { type: "boolean" } as const;
export const CLASSIFY_SCHEMA = {
  type: "object",
  properties: {
    cotizado: B, paso_a_gerente: B, financiacion_iniciada: B, visita_agendada: B, venta_cerrada: B, cliente_dejo_de_responder: B,
    tema: { type: "string", enum: TOPICS }, modelo: { type: "string" }, mayorista: B, resumen: { type: "string" },
    siguiente_paso: { type: "string" }, temperatura: { type: "string", enum: ["caliente", "tibio", "frío"] }, evidencia: { type: "string" },
  },
  additionalProperties: false,
  required: ["cotizado", "paso_a_gerente", "financiacion_iniciada", "visita_agendada", "venta_cerrada", "cliente_dejo_de_responder", "tema", "modelo", "mayorista", "resumen", "siguiente_paso", "temperatura", "evidencia"],
} as const;

/** Prompt de clasificación (parametriza {negocio}, {ahora}, {ultimo_de}, {hace}, {chat}). Los nombres de la gerente/crédito son del negocio: hazlos configurables. */
export const CLASSIFY_PROMPT = `Analiza esta conversación de WhatsApp entre ASESOR de {negocio} (tienda de tecnología en Bogotá
que vende de contado y con crédito Vanti Listo / Addi) y un CLIENTE. Los mensajes [AUTOMÁTICO] no los
escribió una persona.

Responde cada pregunta con true o false según lo que PASÓ en la conversación:
- cotizado: ¿el asesor le dio al cliente el precio de algún producto concreto (un valor en pesos)?
- paso_a_gerente: ¿el asesor transfirió al cliente a la gerente comercial ({gerente}) o le pasó el contacto de gerencia?
- financiacion_iniciada: ¿el cliente EMPEZÓ un trámite de crédito: envió o va a enviar recibo del gas,
  documentos, cédula/PPT, validó cupo, tiene cupo aprobado, hizo solicitud en Addi? Si solo preguntó
  si hay crédito o el asesor solo explicó las opciones = false.
- visita_agendada: ¿el cliente quedó en ir a la tienda física (un día u hora), o el asesor le dijo
  "te esperamos"? Agendar una llamada = false.
- venta_cerrada: ¿el cliente YA compró: envió el comprobante, dijo que pagó o que le llegó el equipo, o el asesor
  confirmó el pago, la factura o el envío? Si solo dijo que va a comprar o a pasar = false.
- cliente_dejo_de_responder: ¿el asesor hizo una pregunta o envió información y el cliente ya no contestó?
- mayorista: ¿el cliente es comerciante y quiere comprar para revender? El mensaje marcado [TEXTO DEL ANUNCIO] lo
  escribió el anuncio, no el cliente: NO cuenta como prueba.

Además:
- tema: producto principal que quiere el CLIENTE (de la lista permitida). "Compra mayorista" si quiere
  revender sin producto concreto; "Sin producto identificado" si no hay.
- modelo: modelo exacto si se menciona (ej. "iPhone 17 Pro Max 256 GB"), o "".
- resumen: máximo 25 palabras, qué quiere el cliente y en qué quedó.
- siguiente_paso: máximo 15 palabras, acción concreta para el asesor.
- temperatura: caliente (quiere comprar ya), tibio (interesado), frío (no responde / no interesado).
- evidencia: frase corta copiada de la conversación que muestra lo más importante.

Ahora: {ahora}. Último mensaje de: {ultimo_de}, hace {hace}.

Conversación (más antigua arriba):
{chat}`;

/** Prioridad fija: Venta cerrada > Visita agendada > En financiación > Pasado a gerente > Cotizado > Sin respuesta > En conversación */
export function stageFromAnswers(res: AiResult, rulesQuoted: boolean): Stage {
  if (res.venta_cerrada) return "Venta cerrada";
  if (res.visita_agendada) return "Visita agendada";
  if (res.financiacion_iniciada) return "En financiación";
  if (res.paso_a_gerente) return "Pasado a gerente";
  if (res.cotizado || rulesQuoted) return "Cotizado";
  if (res.cliente_dejo_de_responder) return "Sin respuesta";
  return "En conversación";
}

/** Texto de la conversación para el prompt (classifier._chat_text): últimos 40 mensajes, listas largas recortadas a 350 caracteres. */
export const TYPE_LABEL: Record<string, string> = {
  ptt: "[nota de voz]", audio: "[audio]", image: "[imagen]", video: "[video]", document: "[documento]", sticker: "[sticker]",
  call_log: "[llamada]", vcard: "[contacto]", location: "[ubicación]", revoked: "[mensaje eliminado]", ciphertext: "[mensaje no disponible]",
  automated_greeting_message: "[saludo automático]", away_message: "[mensaje de ausencia]",
};
export function chatText(messages: Msg[], limit = 40, ads: Ad[] = []): string {
  const first = [...messages].sort((a, b) => a.t - b.t).find((m) => !m.from_me); const fromAd = first && adOf(first.body, ads) ? first : null;
  const DIAS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
  return [...messages].sort((a, b) => a.t - b.t).slice(-limit).map((m) => {
    const d = co(m.t); const wd = DIAS[weekday(m.t)];
    const stamp = `${wd} ${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")} ${hhmm(m.t)}`;
    let body = (m.body ?? "").trim().replace(/\n/g, " ") || (TYPE_LABEL[m.type] ?? "[adjunto]");
    if (body.length > 350) body = body.slice(0, 350) + " …[lista larga recortada]";
    const tag = m === fromAd ? " [TEXTO DEL ANUNCIO]" : m.auto || AUTO_TYPES.has(m.type) ? " [AUTOMÁTICO]" : "";
    return `[${stamp}] ${m.from_me ? "ASESOR" : "CLIENTE"}${tag}: ${body}`;
  }).join("\n");
}
