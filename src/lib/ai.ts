import { z } from 'zod';
import { MAX_TEXT } from './send';

export const MODELS = {
  'openai/gpt-oss-120b': 'Groq · GPT-OSS 120B · recomendado',
  'nvidia/nemotron-3-ultra-550b-a55b': 'NVIDIA · Nemotron 3 Ultra · más lento',
  'openai/gpt-oss-20b': 'Groq · GPT-OSS 20B · más rápido',
  'nvidia/nemotron-3.5-lightning-30b-a3b': 'NVIDIA · Nemotron 3.5 Lightning · rápido',
} as const;
export const PROVIDERS = ['groq', 'nvidia'] as const;
export type Provider = (typeof PROVIDERS)[number];
export const providerOf = (model: string): Provider => (model.startsWith('nvidia/') ? 'nvidia' : 'groq');
export const DEFAULT_MODEL = 'openai/gpt-oss-120b';
/** Los productos y precios van en el inventario. */
export const KINDS = { faq: 'Pregunta frecuente', policy: 'Política', snippet: 'Otro dato' } as const;

const id = z.string().uuid();
/** null: entrenamiento general, que usan todos los asesores. */
const advisorId = id.nullable();
const text = (max: number) => z.string().trim().max(max);

export const behaviour = z.object({
  enabled: z.boolean(),
  model: z.string().refine((m) => m in MODELS, 'Modelo desconocido'),
  systemPrompt: text(8000),
  tone: text(500),
  businessInfo: text(4000),
  rulesDo: text(2000),
  rulesDont: text(2000),
  escalation: text(2000),
  signature: text(200),
});
export type Behaviour = z.infer<typeof behaviour>;
export const profileInput = behaviour.extend({ advisorId });
export const keyInput = z.object({ advisorId, provider: z.enum(PROVIDERS), key: z.string().trim().min(20, 'La clave está incompleta').max(300).nullable() });
export const knowledgeInput = z.object({ id: id.optional(), advisorId, kind: z.enum(['faq', 'policy', 'snippet']), title: text(150).min(1, 'Escribe un título'), content: text(4000).min(1, 'Escribe el contenido'), enabled: z.boolean() });
export const exampleInput = z.object({ id: id.optional(), advisorId, customer: text(1000).min(1, 'Escribe el mensaje del cliente'), reply: text(1500).min(1, 'Escribe la respuesta ideal') });
export const itemInput = z.object({ id });
export const testInput = z.object({ advisorId, /** Contestar como el modo noche. */ night: z.boolean().optional(), messages: z.array(z.object({ out: z.boolean(), body: text(1500).min(1) })).min(1).max(30) });

export const suggestInput = z.object({ conversationId: id, instruction: text(300).default('') });
/** Pregunta del asesor a Respi. `before`: lo que ya hablaron, para poder seguir el hilo. */
const advice = z.object({ question: text(300), advice: text(3000), message: text(2000), note: text(300), sources: z.array(z.object({ title: text(200), url: text(600) })).max(3) });
export type Advice = z.infer<typeof advice>;
/** `proof`: firma del servidor en lo que investigó en internet. Sin ella, un consejo anterior es solo conversación. */
export type SignedAdvice = Advice & { proof: string };
export const adviceInput = z.object({ conversationId: id, question: text(300).min(3, 'Escribe tu pregunta'), before: z.array(advice.extend({ proof: z.string().max(64).default('') })).max(6), web: z.boolean() });
/** El asesor pide buscar un dato en internet. «¿Qué busca el cliente?» no cuenta. */
export const RESEARCH = /\binvest[ií]g|\baver[ií]gu|\bgoogle|\b(?:en|por) (?:la )?(?:internet|web)\b|\bb[uú]sca(?:lo|la|me|r|lo en)\b/i;
export const sendDraftInput = z.object({ draftId: id, text: z.string().trim().min(1, 'El borrador está vacío').max(MAX_TEXT) });
export const draftIdInput = z.object({ draftId: id });
export const chatAiInput = z.object({ conversationId: id, on: z.boolean() });
export const autoInput = z.object({ enabled: z.boolean(), minutes: z.number().int().min(1).max(60), businessOnly: z.boolean() });
export type AutoSettings = z.infer<typeof autoInput>;
/**
 * «Respi atiende sola». Vive en org_settings.ai.alone. Respi (una cuenta del equipo) responde sola en las líneas elegidas,
 * con una demora al azar; lo que no puede resolver pasa al asesor que se eligió para esa línea.
 * `handoffTo` sin `lines` es la forma anterior: todas las líneas de Respi, con una sola persona.
 */
export const aloneLine = z.object({ lineId: id, handoffTo: id });
/** Quién recibe los traspasos que la guía no manda al asesor de la línea. null: los recibe el asesor de la línea. */
export const aloneRoles = z.object({ supervisor: id.nullable(), tecnico: id.nullable(), comercial: id.nullable() });
export const NO_ROLES = { supervisor: null, tecnico: null, comercial: null };
export type AloneLine = z.infer<typeof aloneLine>;
export const aloneInput = z.object({
  enabled: z.boolean(), advisorId: id.nullable(), handoffTo: id.nullable(), lines: z.array(aloneLine).max(30).default([]), roles: aloneRoles.default(NO_ROLES),
  minSeconds: z.number().int().min(15, 'La demora mínima es de 15 segundos').max(600), maxSeconds: z.number().int().min(15).max(900, 'La demora máxima es de 15 minutos'),
  message: z.string().trim().max(300, 'El mensaje puede tener hasta 300 caracteres'),
}).refine((a) => a.maxSeconds >= a.minSeconds, 'La demora máxima debe ser mayor que la mínima')
  .refine((a) => new Set(a.lines.map((l) => l.lineId)).size === a.lines.length, 'Cada línea va una sola vez')
  .refine((a) => !a.enabled || (!!a.advisorId && (a.lines.length > 0 || !!a.handoffTo)), 'Elige la cuenta de Respi y al menos una línea con su asesor')
  .refine((a) => !a.advisorId || (a.handoffTo !== a.advisorId && a.lines.every((l) => l.handoffTo !== a.advisorId) && Object.values(a.roles).every((r) => r !== a.advisorId)), 'Los chats deben pasar a una persona distinta de Respi');
export type AloneSettings = z.infer<typeof aloneInput>;
export const ALONE_DEFAULT: AloneSettings = { enabled: false, advisorId: null, handoffTo: null, lines: [], roles: NO_ROLES, minSeconds: 30, maxSeconds: 90, message: 'Dame un momentico y ya te confirmo 🙌' };
/** «Modo noche» (org_settings.ai.night): fuera del horario laboral contesta una IA sencilla en las líneas elegidas. */
export const nightInput = z.object({ enabled: z.boolean(), lines: z.array(id).max(30) }).refine((n) => !n.enabled || n.lines.length > 0, 'Elige al menos una línea para el modo noche');
export type NightSettings = z.infer<typeof nightInput>;
export const NIGHT_DEFAULT: NightSettings = { enabled: false, lines: [] };
export const powerInput = z.object({ on: z.boolean() });
export const nightKeyInput = z.object({ key: z.string().trim().min(20, 'La clave está incompleta').max(300).refine((k) => /^(?:gsk_|nvapi-)/.test(k), 'La clave debe ser de Groq (empieza por gsk_) o de NVIDIA (empieza por nvapi-)').nullable() });
/** Clave de Groq propia de una línea de Respi, para repartir las consultas. null la quita. */
export const lineKeyInput = z.object({ lineId: id, key: z.string().trim().min(20, 'La clave está incompleta').max(300).nullable() });
/** El cliente pide a una persona o pregunta si habla con una máquina: no se le responde como si nada. */
export const HUMAN_ASK = /\b(?:(?:eres|es|sos|habl(?:o|ando) con|me responde|me contesta) (?:un |una |el |la )?(?:bot|robot|chatbot|m[aá]quina|ia\b|inteligencia artificial|contestadora|programa)|chatbot|respuesta autom[aá]tica|persona real|eres (?:real|humano|humana|una persona)|hablar con (?:alguien|una persona|un humano|un asesor|un vendedor|el due[ñn]o|el encargado)|me atiende (?:una persona|alguien|un humano))/i;
export const discardInput = z.object({ draftId: id, reason: text(300).default('') });

export type KnowledgeInput = z.infer<typeof knowledgeInput>;
export type ExampleInput = z.infer<typeof exampleInput>;
/** Siempre trae un texto. Si falta un dato, `needsHuman` es true y `reason` dice qué confirmar: nunca sale solo. */
export interface Reply { reply: string; silent: boolean; needsHuman: boolean; reason: string; nextStep: string; missing: string[]; sources: string[]; /** Solo en el probador de la cuenta de Respi: a quién pasaría el chat. */ handoff?: string; /** Respi sola: el caso de la guía de traspasos (src/lib/handoff.ts). */ caseKey?: string; /** Por qué la respuesta la armó el código con el inventario y no la IA. Se ve en el probador. */ byCode?: string; /** Solo en el probador: el mensaje de espera que recibiría el cliente; null si no le escribe nada. */ notice?: string | null }
export interface TrainingProfile extends Behaviour { id: string; advisorId: string | null; keys: Record<Provider, boolean> }
export interface TrainingData {
  canSetKey: boolean;
  /** Claves puestas en los secretos del servidor: sirven para todos. */
  serverKeys: Record<Provider, boolean>;
  auto: AutoSettings;
  alone: AloneSettings;
  /** Respi apagada: los mensajes llegan, pero no contesta nada sola. */
  off: boolean;
  /** hours: el horario laboral en palabras. closedNow: si ahora está cerrado. opens: cuándo vuelve a abrir. */
  night: NightSettings & { hasKey: boolean; closedNow: boolean; opens: string; hours: string };
  /** Líneas activas: dueño, miembros y si Respi tiene una clave de Groq propia en ella. */
  lines: { id: string; name: string; owner: string | null; members: string[]; hasKey: boolean }[];
  people: { id: string; name: string }[];
  profiles: TrainingProfile[];
  knowledge: { id: string; advisorId: string | null; kind: KnowledgeInput['kind']; title: string; content: string; enabled: boolean }[];
  /** learned: de dónde lo aprendió Respi sola (ai-learn.server.ts), o null si lo escribió una persona. */
  examples: { id: string; advisorId: string | null; customer: string; reply: string; learned: string | null }[];
  versions: { id: string; advisorId: string | null; version: number; at: string | null; by: string; behaviour: Behaviour }[];
}

export const emptyBehaviour: Behaviour = { enabled: true, model: DEFAULT_MODEL, systemPrompt: '', tone: '', businessInfo: '', rulesDo: '', rulesDont: '', escalation: '', signature: '' };
/** Punto de partida para el entrenamiento general. Sin precios ni condiciones: eso lo agrega el negocio. */
export const starter: Behaviour = {
  ...emptyBehaviour,
  systemPrompt: 'Atiendes por WhatsApp a clientes de ALVAGARA, tienda de tecnología. Ayudas a elegir el producto según su uso y presupuesto, resuelves dudas con honestidad y acompañas hasta la compra o la visita a la tienda.\n\nSi el cliente solo saluda, saluda y pregunta qué busca. Si ya dio un dato, no lo vuelvas a pedir. Haz una sola pregunta por mensaje. Cuando muestre intención de comprar, propón el siguiente paso concreto.',
  tone: 'Cercano, respetuoso y claro. Mensajes de 1 a 4 frases, con 0 a 2 emojis.',
  rulesDo: 'Confirma modelo y capacidad.\nResponde primero lo que preguntó y termina con una sola pregunta.',
  rulesDont: 'No presiones ni critiques a otras tiendas.\nNo pidas claves, códigos de verificación ni datos completos de tarjetas.',
  escalation: 'Reclamos, garantías, devoluciones, comprobantes de pago, temas legales o cuando pida hablar con una persona.',
};

// ---------- Cifras ----------
const digitsOf = (s: string) => Number(s.replace(/\D/g, ''));
/**
 * Precios y porcentajes que menciona un texto, en un formato comparable.
 * "$4.800.000", "4,8 millones" y "4800 mil" son la misma cifra.
 */
export function figures(source: string): Set<string> {
  const found = new Set<string>();
  let rest = source.toLowerCase().replace(/(\d+(?:[.,]\d+)?)\s*(?:millones|millón|millon|palos?)\b/g, (_, n: string) => { found.add(String(Math.round(parseFloat(n.replace(',', '.')) * 1_000_000))); return ' '; });
  rest = rest.replace(/(\d{1,3}(?:[.,]\d{3})+|\d{2,5})\s*(?:mil|k)\b/g, (_, n: string) => { found.add(String(digitsOf(n) * 1000)); return ' '; });
  rest = rest.replace(/(\d+(?:[.,]\d+)?)\s*(?:%|por ciento)/g, (_, n: string) => { found.add(`${parseFloat(n.replace(',', '.'))}%`); return ' '; });
  for (const m of rest.matchAll(/\$\s*(\d[\d.,']*)|\b(\d{1,3}(?:[.,']\d{3})+)\b|\b(\d{5,8})\b/g)) {
    const n = digitsOf(m[1] ?? m[2] ?? m[3] ?? '');
    if (n) found.add(String(n));
  }
  return found;
}
export const HIDDEN = '[valor]';
/** Tapa precios y porcentajes: la IA no los recibe. Las capacidades, modelos y plazos se conservan. */
export const scrub = (s: string) => s.replace(/\$\s*\d(?:[\d.,']*\d)?(?:\s*(?:millones|millón|millon|mil|k)\b)?|\b\d+(?:[.,]\d+)?\s*(?:millones|millón|millon|palos?)\b|\b(?:\d{1,3}(?:[.,]\d{3})+|\d{2,5})\s*(?:mil|k)\b|\b\d{1,3}(?:[.,']\d{3})+\b|\b\d{5,8}\b|\b\d+(?:[.,]\d+)?\s*(?:%|por ciento)/gi, HIDDEN);
/** Números de la respuesta que no están en la información ni en la conversación (48 MP, 5x…). */
export function inventedNumbers(reply: string, sources: string[]): string[] {
  const known = new Set(sources.join(' ').match(/\d+/g) ?? []);
  return [...new Set(reply.match(/\d+/g) ?? [])].filter((n) => !['1', '2', '3'].includes(n) && !known.has(n));
}
/** Temas que siempre revisa una persona antes de responder. */
export const SENSITIVE = /reclam|garant[ií]a|devoluci|devuelv|reembols|demand|estaf|denunci|robad|da[ñn]ad|defect|no (?:me )?(?:prende|funciona|sirve|carga)|se da[ñn][oó]|comprobante|consign|transferenc|ya pagu|abon[eé]|soporte de pago|cancelar (?:el|mi) pedido|abogad|superintendencia/i;
/** Cifras de la respuesta que no aparecen en ninguna fuente del negocio. */
export function inventedFigures(reply: string, sources: string[]): string[] {
  const known = figures(sources.join('\n'));
  return [...figures(reply)].filter((f) => !known.has(f));
}
// ---------- Promesas ----------
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const TOPICS: [string, RegExp][] = [
  ['existencias', /\b(disponibles?|en stock|existencias?|en bodega|entrega inmediata|al instante|hoy mismo)\b|(?<!no )(?<!no l[oa]s? )\btenemos\b/], ['productos agotados', /\b(agotad[oa]s?|no (l[oa]s? )?(tenemos|hay|quedan?|estan? disponibles?))\b/], ['reservas', /\b(reserv\w*|apart(?!ament|e\b)\w*|separ(ar\w*|amos|emos\w*))\b/],
  ['garantía', /\bgarantias?\b/], ['envíos', /\b(envios?|enviamos|domicilios?|entregas?|entregamos)\b/], ['cuotas o crédito', /\b(cuotas?|addi|sistecredito|financia\w*|creditos?)\b/],
  ['formas de pago', /\b(transferencias?|link de pago|tarjetas?(?! (?:de (?:video|sonido|red|memoria)|grafica|madre|dedicada|sim))|efectivo|nequi|daviplata|contra ?entrega|pse)\b/], ['avisos', /\b(te|le) (avis|notific)\w*/], ['explicar la compra', /\b(proceso|pasos) de (la )?compra\b|\bcomo (es|funciona|se hace) la compra\b/],
  ['equipos usados', /\b(usad[oa]s?|parte de pago|retoma\w*)\b/], ['regalos o descuentos', /\b(gratis|obsequi\w*|regal\w*|descuentos?|promocion\w*)\b/], ['devoluciones', /\b(devoluci\w*|reembols\w*)\b/],
];
// «Te confirmo que sí enviamos» es una afirmación, no una duda.
const HEDGE = /\b((?:confirm\w*|verific\w*|averigu\w*|consult\w*|revis\w*)\b(?! que\b)|no (tengo|dispongo|cuento|se|sabemos)|aun no)\b/;
/** Ofrecer esto en una pregunta también es prometerlo: «¿te lo envío?». */
const OFFERS = new Set(['reservas', 'envíos', 'formas de pago', 'cuotas o crédito', 'avisos', 'explicar la compra', 'regalos o descuentos']);
const sentences = (text: string) => plain(text).replace(/,?\s*\b(pero|aunque|sin embargo)\b/g, '\n').match(/[^.!?\n]+(?:\.(?=\d)[^.!?\n]*)*[.!?]?/g) ?? [];
/** Frases que afirman algo: sin preguntas ni «voy a confirmarlo». */
export const assertions = (text: string) => sentences(text).filter((s) => !s.endsWith('?') && !HEDGE.test(s)).join('\n');
/** Quita «un asesor te confirma…»: no es un dato, y la segunda IA lo confunde con uno. */
export const withoutReferral = (text: string) => (text.match(/[^.!?\n]+(?:\.(?=\d)[^.!?\n]*)*[.!?]?/g) ?? []).filter((s) => !(/asesor/i.test(s) && HEDGE.test(plain(s)))).join(' ').trim();
/** «No tenemos el iPhone 14 disponible» no ofrece existencias: eso lo mira «productos agotados». */
const SOLD_OUT = /\bno (l[oa]s? )?(tenemos|hay|quedan?|estan? disponibles?)\b/;
const TERM = /\b(\d+|un|una|dos|tres|seis|doce)\s+(hora|dia|semana|mes|ano)(?:e?s)?\b/g;
const NUMBER: Record<string, string> = { un: '1', una: '1', dos: '2', tres: '3', seis: '6', doce: '12' };
const terms = (s: string) => new Set([...plain(s).matchAll(TERM)].map((m) => `${NUMBER[m[1]!] ?? m[1]} ${m[2]}`));
/** Temas sobre los que la respuesta promete algo que el negocio no ha escrito en ninguna parte. */
export function unsupported(reply: string, sources: string[]): string[] {
  const known = plain(sources.join('\n')); const said = assertions(reply); const offered = sentences(reply).filter((s) => !HEDGE.test(s)).join('\n'); const found = TOPICS.filter(([name, re]) => re.test(OFFERS.has(name) ? offered : name === 'existencias' ? said.split('\n').filter((s) => !SOLD_OUT.test(s)).join('\n') : said) && !re.test(known)).map(([name]) => name);
  const knownTerms = terms(known);
  return [...terms(said)].some((x) => !knownTerms.has(x)) ? [...found, 'plazos'] : found;
}
/** Quita correos, celulares, cédulas y tarjetas antes de enviar un texto al proveedor de IA. */
export const redact = (s: string) => s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[correo]').replace(/\b(?:\d[ -]?){12,18}\d\b/g, '[número]').replace(/(?:\+?57[ -]?)?\b3\d{2}[ -]?\d{3}[ -]?\d{4}\b/g, '[número]').replace(/\b\d{9,}\b/g, '[número]');
