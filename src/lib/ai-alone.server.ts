// «Respi atiende solo». Solo servidor. En los chats de la cuenta de Respi responde sin esperar a nadie y,
// cuando no puede resolver algo, le pasa el chat a una persona: nunca envía lo que no tiene respaldo.
import type { Json } from '@/integrations/supabase/types';
import { ALONE_DEFAULT, aloneInput, type AloneSettings } from './ai';
import { AiError } from './ai-providers.server';
import { handOverBySystem } from './commerce.server';
import { CASES, isCase, namedAdvisor, waitMessage, type CaseKey } from './handoff';
import { inBusinessHours } from './analysis/rules';
import { loadConfig } from './ingest.server';
import type { Session } from './ai.server';

type Client = Session['admin'];
function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}
const object = (value: Json | undefined) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
/** El pulso del puente llega cada 15 s: el azar se toma hasta 15 s antes del máximo para no pasarse. */
const PULSE = 15;

/** Lo guardado, aunque esté apagado. */
export async function readAlone(db: Client, org: string): Promise<AloneSettings> {
  const r = await db.from('org_settings').select('ai').eq('org_id', org).maybeSingle();
  check(r.error);
  const parsed = aloneInput.safeParse(object(r.data?.ai)['alone']);
  return parsed.success ? parsed.data : ALONE_DEFAULT;
}
/** Solo si está encendido y completo. */
export type On = AloneSettings & { advisorId: string };
export async function loadAlone(db: Client, org: string): Promise<On | null> {
  const a = await readAlone(db, org);
  return a.enabled && a.advisorId && (a.lines.length || a.handoffTo) ? { ...a, advisorId: a.advisorId } : null;
}
/**
 * A quién pasa Respi los chats de esta línea, o null si Respi no atiende en ella.
 * Con líneas elegidas, la persona de esa línea. En la forma anterior, la única persona, en las líneas donde Respi es dueña o miembro.
 */
export function handoffFor(a: On, line: { id: string; advisor_id: string | null; members: string[] }) {
  if (a.lines.length) return a.lines.find((l) => l.lineId === line.id)?.handoffTo ?? null;
  return a.handoffTo && (line.advisor_id === a.advisorId || line.members.includes(a.advisorId)) ? a.handoffTo : null;
}
/** Para los chats nuevos: si la línea es de Respi, el chat nace a nombre de Respi. */
export async function respiOf(db: Client, org: string, lineId: string): Promise<string | null> {
  const a = await loadAlone(db, org);
  if (!a) return null;
  if (a.lines.length) return a.lines.some((l) => l.lineId === lineId) ? a.advisorId : null;
  const line = await db.from('whatsapp_lines').select('advisor_id,line_members(user_id)').eq('id', lineId).single();
  check(line.error);
  return handoffFor(a, { id: lineId, advisor_id: line.data!.advisor_id, members: (line.data!.line_members ?? []).map((m) => m.user_id) }) ? a.advisorId : null;
}

export async function saveAlone(s: Session, org: string, input: AloneSettings) {
  const people = [...new Set([input.advisorId, input.handoffTo, ...input.lines.map((l) => l.handoffTo), ...Object.values(input.roles)].filter((x): x is string => !!x))];
  if (input.enabled) {
    const found = await s.admin.from('profiles').select('id').eq('org_id', org).eq('active', true).in('id', people);
    check(found.error);
    if ((found.data ?? []).length !== people.length) throw new AiError('Respi y las personas que reciben los chats deben estar activas en el equipo.');
  }
  const lines = input.lines.length ? await s.admin.from('whatsapp_lines').select('id,advisor_id').eq('org_id', org).is('deleted_at', null).in('id', input.lines.map((l) => l.lineId)) : { data: [], error: null };
  check(lines.error);
  if (input.lines.length && (lines.data ?? []).length !== input.lines.length) throw new AiError('Una de las líneas elegidas ya no existe.');
  const r = await s.admin.from('org_settings').select('ai').eq('org_id', org).single();
  check(r.error);
  check((await s.admin.from('org_settings').update({ ai: { ...object(r.data!.ai), alone: { ...input, lines: input.lines.map((l) => ({ ...l })), roles: { ...input.roles } } } }).eq('org_id', org)).error);
  if (input.enabled && input.lines.length) {
    // Respi y quien recibe los chats tienen que ver la línea para poder escribir en ella.
    const members = input.lines.flatMap((l) => [{ line_id: l.lineId, user_id: input.advisorId! }, { line_id: l.lineId, user_id: l.handoffTo }]);
    check((await s.admin.from('line_members').upsert(members, { onConflict: 'line_id,user_id' })).error);
    // Los chats de la línea que no son de nadie, o que quedaron del dueño cuando el dueño no es quien los recibe, pasan a Respi.
    for (const l of input.lines) {
      const owner = (lines.data ?? []).find((x) => x.id === l.lineId)!.advisor_id;
      const loose = owner && owner !== l.handoffTo && owner !== input.advisorId ? `assigned_to.is.null,assigned_to.eq.${owner}` : 'assigned_to.is.null';
      check((await s.admin.from('conversations').update({ assigned_to: input.advisorId! }).eq('line_id', l.lineId).is('hidden_at', null).or(loose)).error);
    }
  } else if (input.enabled && input.handoffTo) {
    const [owned, member] = await Promise.all([
      s.admin.from('whatsapp_lines').select('id').eq('org_id', org).eq('advisor_id', input.advisorId!).is('deleted_at', null),
      s.admin.from('line_members').select('line_id').eq('user_id', input.advisorId!),
    ]);
    check(owned.error ?? member.error);
    const ids = [...new Set([...(owned.data ?? []).map((l) => l.id), ...(member.data ?? []).map((m) => m.line_id)])];
    if (ids.length) check((await s.admin.from('line_members').upsert(ids.map((id) => ({ line_id: id, user_id: input.handoffTo! })), { onConflict: 'line_id,user_id' })).error);
  }
  const a = await s.admin.from('audit_log').insert({ org_id: org, user_id: s.userId, action: input.enabled ? 'ai_alone_on' : 'ai_alone_off', entity: 'ai', entity_id: org, meta: { advisor: input.advisorId, lines: input.lines.length, roles: input.roles, min: input.minSeconds, max: input.maxSeconds } });
  if (a.error) console.error(`[ia] No se registró la auditoría: ${a.error.message}`);
  return null;
}

/** Cuándo sale la respuesta: entre la demora mínima y la máxima desde el último mensaje del cliente, al azar. */
export function sendTime(a: AloneSettings, lastCustomerAt: number, now: number, random = Math.random) {
  const top = a.maxSeconds - PULSE >= a.minSeconds ? a.maxSeconds - PULSE : a.maxSeconds;
  const wait = a.minSeconds + random() * (top - a.minSeconds);
  return Math.max(lastCustomerAt + wait * 1000, now);
}

interface Chat { id: string; org_id: string; line_id: string; contact_id: string | null; assigned_to: string | null }
/** Lo que necesita la persona que recibe el chat. Viaja en el borrador del aviso hasta que sale. caso: de la guía; para: quien lo recibe. */
export interface Pending { motivo: string; borrador: string; consejo?: string; caso?: CaseKey; para?: string }
export const pendingOf = (guidance: Json | null): Pending | null => {
  const o = object(object(guidance ?? undefined)['traspaso'] as Json);
  if (typeof o['motivo'] !== 'string') return null;
  return { motivo: o['motivo'], borrador: typeof o['borrador'] === 'string' ? o['borrador'] : '', ...(typeof o['consejo'] === 'string' ? { consejo: o['consejo'] } : {}), ...(isCase(o['caso']) ? { caso: o['caso'] } : {}), ...(typeof o['para'] === 'string' ? { para: o['para'] } : {}) };
};

/**
 * Quién recibe el chat según la guía: el supervisor, el servicio técnico o la gerente comercial si están elegidos,
 * el asesor que el cliente pidió por su nombre, o si no, el asesor de la línea.
 */
export async function recipientFor(db: Client, a: On, lineHandoff: string, caseKey: CaseKey, chat: { id: string; org_id: string; line_id: string }) {
  const role = CASES[caseKey].to;
  if (role === 'supervisor' || role === 'tecnico' || role === 'comercial') return a.roles[role] ?? lineHandoff;
  if (role !== 'nombrado') return lineHandoff;
  const [people, said, line, members] = await Promise.all([
    db.from('profiles').select('id,full_name').eq('org_id', chat.org_id).eq('active', true),
    db.from('messages').select('body').eq('conversation_id', chat.id).eq('from_me', false).order('t', { ascending: false }).limit(3),
    db.from('whatsapp_lines').select('advisor_id').eq('id', chat.line_id).maybeSingle(),
    db.from('line_members').select('user_id').eq('line_id', chat.line_id),
  ]);
  check(people.error ?? said.error ?? line.error ?? members.error);
  // Un nombre escrito por el cliente no abre una línea: solo se le pasa a quien ya la atiende.
  const attends = new Set([line.data?.advisor_id, ...(members.data ?? []).map((m) => m.user_id)].filter((id): id is string => !!id));
  return namedAdvisor((said.data ?? []).map((m) => m.body ?? '').join(' '), people.data ?? [], attends, a.advisorId) ?? lineHandoff;
}
const ROLE_LABEL = { asesor: 'asesor de la línea', supervisor: 'supervisor', tecnico: 'servicio técnico', comercial: 'gerente comercial', nombrado: 'asesor que pidió el cliente' } as const;

/**
 * Respi decidió pasar el chat. El mensaje de espera es el que la guía da para ese caso (fuera de horario, uno que lo dice),
 * y sale con la misma demora que una respuesta: el borrador se convierte en ese mensaje y el traspaso se hace cuando sale (sendDue).
 * Sin mensaje (pregunta si es un bot, o el administrador lo dejó vacío), pasa enseguida.
 */
export async function planHandOff(db: Client, chat: Chat, a: On, lineHandoff: string, draftId: string, reason: string, sendAt: number, caseKey: CaseKey = 'sistema') {
  const [d, config, to] = await Promise.all([db.from('ai_drafts').select('body,guidance').eq('id', draftId).single(), loadConfig(db, chat.org_id), recipientFor(db, a, lineHandoff, caseKey, chat)]);
  check(d.error);
  const tip = object(d.data!.guidance ?? undefined)['siguiente_mejor_accion'];
  const pending: Pending = { motivo: reason, borrador: d.data!.body ?? '', caso: caseKey, para: to, ...(typeof tip === 'string' && tip ? { consejo: tip } : {}) };
  const notice = waitMessage(caseKey, a.message, inBusinessHours(Math.floor(sendAt / 1000), config));
  if (!notice) return handOff(db, chat, a, to, pending);
  check((await db.from('ai_drafts').update({ status: 'pending', body: notice, needs_human: false, block_reason: null, guidance: { traspaso: { ...pending } }, scheduled_send_at: new Date(sendAt).toISOString() }).eq('id', draftId).in('status', ['pending', 'blocked'])).error);
  return null;
}

/** Le pasa el chat a la persona elegida, con una nota que dice por qué, y le deja el borrador de Respi para que lo use o lo cambie. */
export async function handOff(db: Client, chat: Chat, a: On, to: string, p: Pending) {
  // Cada traspaso deja un resumen de la conversación para quien lo recibe y un seguimiento con la prioridad de la guía.
  const caseKey = p.caso ?? 'sistema'; const c = CASES[caseKey];
  const person = await db.from('profiles').select('full_name').eq('id', to).maybeSingle();
  check(person.error);
  const label = `${person.data?.full_name ?? 'Persona del equipo'} (${ROLE_LABEL[c.to]})`;
  let summary: string;
  try {
    const { readChat } = await import('./ai.server');
    const { summarize } = await import('./ai-writer.server');
    const read = await readChat(db, chat.id);
    summary = await summarize(db, chat.org_id, a.advisorId, chat.line_id, read.turns, read.customer, caseKey, p.motivo, label);
  } catch (error) {
    // Sin resumen el chat igual pasa: quedarse sin atender es peor.
    console.error(`[ia] No se pudo hacer el resumen del traspaso: ${error instanceof Error ? error.message : 'error'}`);
    summary = `Respi no pudo resolverlo solo. ${p.motivo}`.trim();
  }
  const due = new Date(Date.now() + (c.urgent ? 5 : 15) * 60_000).toISOString();
  const name = await handOverBySystem(db, chat, chat.assigned_to, to, a.advisorId, summary, { raw: summary.startsWith('TRASPASO DE RESPI'), task: { title: `${c.urgent ? 'URGENTE' : 'Traspaso'} de Respi: ${c.label}`, dueAt: due } });
  if (!p.borrador) return name;
  const latest = await db.from('messages').select('id').eq('conversation_id', chat.id).order('t', { ascending: false }).order('created_at', { ascending: false }).limit(1);
  check(latest.error);
  if (!latest.data?.[0]) return name;
  const row = { advisor_id: to, body: p.borrador, needs_human: true, block_reason: p.motivo, guidance: p.consejo ? { siguiente_mejor_accion: p.consejo } : {}, scheduled_send_at: '9999-12-31T00:00:00Z' };
  // Si el borrador de Respi sigue siendo el del último mensaje, se le entrega ese mismo.
  const same = await db.from('ai_drafts').update({ ...row, status: 'pending', resolved_at: null }).eq('conversation_id', chat.id).eq('trigger_message_id', latest.data[0].id).in('status', ['pending', 'blocked']).select('id');
  check(same.error);
  if (same.data?.length) return name;
  check((await db.from('ai_drafts').update({ status: 'stale', resolved_at: new Date().toISOString() }).eq('conversation_id', chat.id).in('status', ['pending', 'editing', 'blocked'])).error);
  const r = await db.from('ai_drafts').insert({ org_id: chat.org_id, conversation_id: chat.id, line_id: chat.line_id, advisor_id: to, trigger_message_id: latest.data[0].id, body: p.borrador, needs_human: true, block_reason: p.motivo, guidance: p.consejo ? { siguiente_mejor_accion: p.consejo } : {}, scheduled_send_at: '9999-12-31T00:00:00Z', countdown_seconds: 300 });
  if (r.error && r.error.code !== '23505') check(r.error);
  return name;
}
