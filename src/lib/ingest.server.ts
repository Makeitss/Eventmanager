// Recepción de WhatsApp: guarda lo que envía el puente y recalcula el análisis.
// Todo es repetible sin duplicar: el puente reintenta un evento hasta que el CRM lo confirma.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database, Json } from '@/integrations/supabase/types';
import { attends, analyze, DEFAULT_CONFIG, followUpPriority, isAuto, opportunityScore, rulesStamp, stageFromAnswers, TYPE_LABEL, type AiResult, type Config, type Msg } from './analysis/rules';
import { EXCLUDED_AT, isExcluded, readMonitor } from './monitor';
import { servedBy } from './served';

type Client = SupabaseClient<Database>;
type Tables = Database['public']['Tables'];
type ConversationUpdate = Tables['conversations']['Update'];
export interface IngestLine { id: string; org_id: string }

const MAX_ANALYZED = 1000;
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const seconds = (value: string) => Math.floor(Date.parse(value) / 1000);
const blank = (value: string | null | undefined) => value?.trim() || null;

// ---------- Contrato con el puente ----------
const name = z.string().max(300).nullish();
const message = z.object({
  id: z.string().min(1).max(200),
  t: z.number().int().min(1_000_000_000).max(9_999_999_999),
  from_me: z.boolean(),
  type: z.string().min(1).max(60),
  body: z.string().nullish(),
  duration: z.number().nullish(),
  ack: z.number().int().min(-1).max(5).nullish(),
  forwarded: z.boolean().nullish(),
});
const person = z.object({
  chat_id: z.string().min(3).max(200),
  /** Otros identificadores del mismo chat: WhatsApp puede usar el número o un código oculto (@lid). */
  wa_ids: z.array(z.string().min(3).max(200)).max(10).default([]),
  /** Con indicativo y solo dígitos. Vacío si WhatsApp oculta el número. */
  phone: z.string().regex(/^\d{7,15}$/).nullish(),
  saved_name: name,
  push_name: name,
});
export const messageEvent = person.extend({ message });
export const ackEvent = z.object({ wa_message_id: z.string().min(1).max(200), ack: z.number().int().min(-1).max(5) });
export const callEvent = person.extend({
  call_id: z.string().min(1).max(200),
  t: message.shape.t,
  from_me: z.boolean(),
  outcome: z.string().max(40),
  duration: z.number().nullish(),
  video: z.boolean().nullish(),
});
export const batchEvent = z.object({
  chats: z.array(person.extend({ unread_count: z.number().int().min(0).nullish(), archived: z.boolean().nullish(), pinned: z.boolean().nullish(), messages: z.array(message).max(500) })).max(20),
  partial: z.boolean().default(true),
});
type Person = z.infer<typeof person>;
type Message = z.infer<typeof message> & { extra?: Json };

/** El evento no se puede guardar por su contenido: reintentarlo no sirve. */
export class RejectedEvent extends Error {}
interface DbError { code?: string; message: string }
const isDuplicate = (error: DbError | null) => error?.code === '23505';
function check(error: DbError | null) {
  if (!error) return;
  // 22xxx y 23xxx son errores de los datos; el resto (conexión, permisos…) puede resolverse después.
  if (/^2[23]/.test(error.code ?? '')) throw new RejectedEvent(error.code);
  throw new Error(`DB ${error.code ?? ''} ${error.message}`);
}

// ---------- Contacto y conversación ----------
type Contact = Pick<Tables['contacts']['Row'], 'id' | 'phone' | 'wa_ids' | 'saved_name' | 'push_name' | 'custom_fields'>;
const CONTACT = 'id,phone,wa_ids,saved_name,push_name,custom_fields';
/** El equipo corrigió el nombre en la ficha: la agenda del celular ya no lo cambia. */
const nameLocked = (c: Contact) => !!c.custom_fields && typeof c.custom_fields === 'object' && !Array.isArray(c.custom_fields) && c.custom_fields['name_locked'] === true;

async function findContact(db: Client, line: IngestLine, who: Person, ids: string[]): Promise<Contact | null> {
  const base = () => db.from('contacts').select(CONTACT).eq('org_id', line.org_id).is('deleted_at', null).limit(1);
  if (who.phone) {
    const r = await base().eq('phone', who.phone);
    check(r.error);
    if (r.data?.[0]) return r.data[0];
  }
  const r = await base().overlaps('wa_ids', ids);
  check(r.error);
  const found = r.data?.[0] ?? null;
  // Mismo código oculto pero otro número: es otra persona.
  return found && who.phone && found.phone && found.phone !== who.phone ? null : found;
}

/** Completa lo que falte del contacto. Nunca reemplaza un dato por vacío. */
async function saveContact(db: Client, line: IngestLine, who: Person, ids: string[], fromCustomer: boolean): Promise<string> {
  const saved = blank(who.saved_name);
  const push = fromCustomer ? blank(who.push_name) : null; // En los mensajes propios, push_name es el del asesor.
  let contact = await findContact(db, line, who, ids);
  if (!contact) {
    const r = await db.from('contacts').insert({ org_id: line.org_id, phone: who.phone ?? null, wa_ids: ids, saved_name: saved, push_name: push }).select(CONTACT).single();
    if (!isDuplicate(r.error)) { check(r.error); return r.data!.id; }
    contact = await findContact(db, line, who, ids); // Otra línea lo creó al mismo tiempo.
    if (!contact) throw new Error('Contacto duplicado no encontrado');
  }
  const change: Tables['contacts']['Update'] = {};
  if (who.phone && !contact.phone) change.phone = who.phone;
  if (ids.some((id) => !contact.wa_ids.includes(id))) change.wa_ids = [...new Set([...contact.wa_ids, ...ids])];
  if (saved && saved !== contact.saved_name && !nameLocked(contact)) change.saved_name = saved;
  if (push && push !== contact.push_name) change.push_name = push;
  if (Object.keys(change).length) check((await db.from('contacts').update({ ...change, updated_at: new Date().toISOString() }).eq('id', contact.id)).error);
  return contact.id;
}

async function saveConversation(db: Client, line: IngestLine, who: Person, fromCustomer: boolean): Promise<string> {
  const ids = [...new Set([who.chat_id, ...who.wa_ids])];
  const contactId = await saveContact(db, line, who, ids, fromCustomer);
  const find = async () => {
    const byChat = await db.from('conversations').select('id,contact_id').eq('line_id', line.id).in('chat_id', ids).limit(1);
    check(byChat.error);
    if (byChat.data?.[0]) return byChat.data[0];
    // WhatsApp puede cambiar el identificador de un chat: la conversación no se parte en dos.
    const byContact = await db.from('conversations').select('id,contact_id').eq('line_id', line.id).eq('contact_id', contactId).limit(1);
    check(byContact.error);
    return byContact.data?.[0] ?? null;
  };
  let conversation = await find();
  if (!conversation) {
    const owner = await db.from('whatsapp_lines').select('advisor_id').eq('id', line.id).single();
    check(owner.error);
    // En una línea donde Respi atiende sola, el chat nace a su nombre: lo ve en su pestaña y no en «Mías» del asesor.
    // Con Respi apagada nace a nombre del asesor: nadie más lo va a contestar.
    const { off } = await (await import('./ai-night.server')).readMode(db, line.org_id);
    const respi = off ? null : await (await import('./ai-alone.server')).respiOf(db, line.org_id, line.id);
    const r = await db.from('conversations').insert({ org_id: line.org_id, line_id: line.id, contact_id: contactId, chat_id: who.chat_id, assigned_to: respi ?? owner.data!.advisor_id, is_new: true }).select('id,contact_id').single();
    if (!isDuplicate(r.error)) { check(r.error); return r.data!.id; }
    conversation = await find();
    if (!conversation) throw new Error('Conversación duplicada no encontrada');
  }
  // El chat nació con número oculto y ya se sabe de quién es.
  if (conversation.contact_id !== contactId) check((await db.from('conversations').update({ contact_id: contactId }).eq('id', conversation.id)).error);
  return conversation.id;
}

// ---------- Mensajes ----------
async function saveMessages(db: Client, line: IngestLine, conversationId: string, messages: Message[], source: 'wa_realtime' | 'wa_sync', config: Required<Config>) {
  const unique = [...new Map(messages.map((m) => [m.id, m])).values()];
  if (!unique.length) return;
  type Stored = Pick<Tables['messages']['Row'], 'id' | 'wa_message_id' | 'type' | 'body' | 'ack'>;
  const known = new Map<string, Stored>();
  const lookup = async (ids: string[]) => {
    for (let i = 0; i < ids.length; i += 80) {
      const r = await db.from('messages').select('id,wa_message_id,type,body,ack').eq('line_id', line.id).in('wa_message_id', ids.slice(i, i + 80));
      check(r.error);
      for (const row of r.data ?? []) if (row.wa_message_id) known.set(row.wa_message_id, row);
    }
  };
  const toRow = (m: Message): Tables['messages']['Insert'] => {
    const body = blank(m.body)?.slice(0, 3000) ?? null;
    return {
      org_id: line.org_id, line_id: line.id, conversation_id: conversationId, wa_message_id: m.id, t: iso(m.t), from_me: m.from_me, type: m.type, body,
      duration: m.duration ?? null, ack: m.ack ?? null, forwarded: m.forwarded ?? false, extra: m.extra ?? null, source,
      is_auto: isAuto({ t: m.t, from_me: m.from_me, type: m.type, body }, config.auto_reply_patterns),
    };
  };
  await lookup(unique.map((m) => m.id));
  const fresh = unique.filter((m) => !known.has(m.id));
  if (fresh.length) {
    const r = await db.from('messages').insert(fresh.map(toRow));
    if (isDuplicate(r.error)) {
      // Alguno llegó a la vez por otro lado: se insertan de a uno y el repetido se actualiza abajo.
      for (const m of fresh) { const one = await db.from('messages').insert(toRow(m)); if (!isDuplicate(one.error)) check(one.error); }
      await lookup(fresh.map((m) => m.id));
    } else check(r.error);
  }
  for (const m of unique) {
    const old = known.get(m.id);
    if (!old) continue;
    const row = toRow(m);
    const change: Tables['messages']['Update'] = {};
    if (row.body && row.body !== old.body) change.body = row.body;
    if (old.type === 'ciphertext' && m.type !== 'ciphertext') { change.type = m.type; change.duration = row.duration ?? null; } // Se pudo descifrar después.
    if (m.ack != null && m.ack > (old.ack ?? -1)) change.ack = m.ack;
    if (Object.keys(change).length) check((await db.from('messages').update(change).eq('id', old.id)).error);
  }
}

// ---------- Análisis ----------
export async function loadConfig(db: Client, orgId: string): Promise<Required<Config>> {
  const r = await db.from('org_settings').select('business_hours,sla_minutes,cold_after_hours,no_reply_hours,auto_reply_patterns,followup_patterns,ai').eq('org_id', orgId).maybeSingle();
  check(r.error);
  if (!r.data) return { ...DEFAULT_CONFIG, ads: readMonitor(null).ads };
  const { ai, ...rules } = r.data; const { ads, excluded } = readMonitor(ai);
  const hours = z.object({ start: z.string().regex(/^\d\d:\d\d$/), end: z.string().regex(/^\d\d:\d\d$/), days: z.array(z.number()) }).safeParse(r.data.business_hours);
  return { ...rules, ads, excluded, business_hours: hours.success ? hours.data : DEFAULT_CONFIG.business_hours };
}

export async function recompute(db: Client, conversationId: string, config: Required<Config>, extra: ConversationUpdate = {}, now = Math.floor(Date.now() / 1000), byUser: string | null = null) {
  const [stored, current] = await Promise.all([
    db.from('messages').select('t,from_me,type,body,duration,extra,ack,source,sender_user_id').eq('conversation_id', conversationId).order('t', { ascending: false }).limit(MAX_ANALYZED),
    db.from('conversations').select('stage,stage_source,stage_evidence,contact_id,temperature,first_t,ai_summary,ai_summary_t').eq('id', conversationId).single(),
  ]);
  check(stored.error ?? current.error);
  // Un mensaje que no se pudo enviar no le respondió nada al cliente.
  const rows = (stored.data ?? []).filter((m) => !(m.from_me && m.ack === -1));
  if (!rows.length) return;
  const messages = rows.map((m) => ({ ...m, t: seconds(m.t), extra: m.extra as NonNullable<Msg['extra']> | null }));
  const a = analyze(messages, {}, config, now);
  const before = current.data!;
  // Una etapa puesta a mano (por ejemplo, "Venta cerrada") manda sobre las reglas.
  const manual = before.stage_source === 'manual';
  // Lo que leyó la IA vale mientras no haya mensajes nuevos. Una venta con prueba escrita manda sobre ella.
  const seen = before.ai_summary && before.ai_summary_t && seconds(before.ai_summary_t) >= a.last_t ? before.ai_summary as AiResult : null;
  const read = seen && a.stage !== 'Venta cerrada' ? { stage: stageFromAnswers(seen, a.prices.length > 0), evidence: seen.evidencia || a.stage_evidence, source: 'IA' } : { stage: a.stage, evidence: a.stage_evidence, source: 'reglas' };
  const stage = manual ? before.stage : read.stage;
  if (seen?.mayorista) a.wholesale = true;
  if (seen?.tema && seen.tema !== 'Sin producto identificado') a.main_topic = seen.tema;
  const scored = a.n_in > 0 && stage !== 'Solo mensaje automatizado' ? opportunityScore({ ...a, stage }, seen ?? {}) : null;
  // `rows` viene del más nuevo al más antiguo: sin leer = lo que escribió el cliente desde la última respuesta.
  const lastReply = messages.findIndex(attends);
  const newest = rows[0]!;
  const label = newest.body ?? TYPE_LABEL[newest.type] ?? '[adjunto]';
  const r = await db.from('conversations').update({
    first_t: before.first_t && a.first_t && seconds(before.first_t) < a.first_t ? before.first_t : a.first_t ? iso(a.first_t) : null,
    last_t: iso(a.last_t), last_from_me: a.last_from_me, last_message_preview: label.slice(0, 200), unread_count: (lastReply === -1 ? rows : rows.slice(0, lastReply)).filter((m) => !m.from_me).length,
    main_topic: a.main_topic, products: a.products, models: a.models, payments: a.payments, cities: a.cities, prices: a.prices, wholesale: a.wholesale, auto_summary: a.auto_summary,
    waiting: a.waiting, waiting_since: a.waiting_since ? iso(a.waiting_since) : null, waiting_sec: a.waiting_sec, waiting_raw_sec: a.waiting_raw_sec, closed_reason: a.closed_reason,
    cold: a.cold && stage !== 'Venta cerrada', opportunity_score: scored?.score ?? null, opportunity_level: scored?.level ?? null, follow_up_priority: followUpPriority({ waiting: a.waiting, stage }, before.temperature ?? undefined),
    metrics: {
      n_in: a.n_in, n_out: a.n_out, n_out_auto: a.n_out_auto, n_audio: a.n_audio, n_media: a.n_media, n_calls: a.n_calls, n_calls_in: a.n_calls_in, n_calls_out: a.n_calls_out, n_calls_missed_in: a.n_calls_missed_in, call_secs: a.call_secs,
      first_response_sec: a.first_response_sec, avg_response_sec: a.avg_response_sec, median_response_sec: a.median_response_sec, max_response_sec: a.max_response_sec, n_responses: a.n_responses, sla_breaches: a.sla_breaches,
      avg_customer_response_sec: a.avg_customer_response_sec, duration_sec: a.duration_sec, served: servedBy(messages).map((s) => ({ ...s })), ad: a.ad, rules: rulesStamp(config.ads),
    },
    updated_at: new Date().toISOString(), ...extra,
  }).eq('id', conversationId);
  check(r.error);
  const evidence = read.evidence || null;
  if (!manual && (stage !== before.stage || evidence !== before.stage_evidence || before.stage_source !== read.source)) {
    // Si alguien movió la etapa a mano mientras se calculaba, su decisión gana.
    const moved = await db.from('conversations').update({ stage, stage_source: read.source, stage_evidence: evidence }).eq('id', conversationId).neq('stage_source', 'manual').select('id');
    check(moved.error);
    // El primer análisis de un chat no es un cambio de etapa.
    if (moved.data?.length && stage !== before.stage && before.first_t) {
      const h = await db.from('stage_history').insert({ conversation_id: conversationId, from_stage: before.stage, to_stage: stage, source: read.source, evidence, by_user: byUser });
      if (h.error) console.error(`[etapas] No se guardó el historial: ${h.error.message}`); // Nunca frena la recepción de mensajes.
    }
  }
  // Solo completa datos del cliente que nadie ha llenado.
  if (a.detected_name) check((await db.from('contacts').update({ detected_name: a.detected_name }).eq('id', before.contact_id).is('detected_name', null)).error);
  if (a.cities.length) check((await db.from('contacts').update({ cities: a.cities }).eq('id', before.contact_id).filter('cities', 'eq', '{}')).error);
}

// ---------- Eventos ----------
/** La línea cerró sesión o se eliminó: sus chats salen de la Bandeja. Nunca se borran: siguen en Clientes. */
export async function hideLineChats(db: Client, lineId: string) {
  check((await db.from('conversations').update({ hidden_at: new Date().toISOString() }).eq('line_id', lineId).is('hidden_at', null)).error);
}
/** Un mensaje posterior al cierre de sesión devuelve el chat a la Bandeja; el historial anterior no. */
async function showAgain(db: Client, conversationId: string, t: number) {
  check((await db.from('conversations').update({ hidden_at: null }).eq('id', conversationId).lt('hidden_at', iso(t))).error);
}

/** Un número o usuario interno (Configuración → Monitoreo) no es un cliente: su chat se guarda, pero no se ve ni cuenta. */
async function hideInternal(db: Client, conversationId: string, config: Required<Config>) {
  if (!config.excluded.length) return;
  const r = await db.from('conversations').select('contact_id,contacts(phone,saved_name,push_name,custom_fields)').eq('id', conversationId).single();
  check(r.error);
  const who = r.data!.contacts;
  if (!who || !isExcluded(who, config.excluded)) return;
  check((await db.from('conversations').update({ hidden_at: EXCLUDED_AT }).eq('id', conversationId)).error);
  const fields = who.custom_fields && typeof who.custom_fields === 'object' && !Array.isArray(who.custom_fields) ? who.custom_fields : {};
  if (fields['internal'] !== true) check((await db.from('contacts').update({ custom_fields: { ...fields, internal: true } }).eq('id', r.data!.contact_id)).error);
}

export async function ingestMessage(db: Client, line: IngestLine, event: z.infer<typeof messageEvent>) {
  const config = await loadConfig(db, line.org_id);
  const conversation = await saveConversation(db, line, event, !event.message.from_me);
  await saveMessages(db, line, conversation, [event.message], 'wa_realtime', config);
  await recompute(db, conversation, config);
  await showAgain(db, conversation, event.message.t);
  await hideInternal(db, conversation, config);
  if (event.message.from_me) await syncOutbound(db, line, event.message.id);
  await (await import('./ai.server')).expireDrafts(db, conversation);
}

export async function ingestCall(db: Client, line: IngestLine, event: z.infer<typeof callEvent>) {
  const config = await loadConfig(db, line.org_id);
  const conversation = await saveConversation(db, line, event, !event.from_me);
  const extra = { outcome: event.outcome, duration: event.duration ?? null, video: event.video ?? false };
  await saveMessages(db, line, conversation, [{ id: `call:${event.call_id}`, t: event.t, from_me: event.from_me, type: 'call_log', duration: event.duration, extra }], 'wa_realtime', config);
  await recompute(db, conversation, config);
  await showAgain(db, conversation, event.t);
  await hideInternal(db, conversation, config);
}

const SENT_STATUS = { 1: 'sent', 2: 'delivered', 3: 'read', 4: 'read' } as const;
/** Lleva el estado de WhatsApp a la cola de envíos, si el mensaje salió del CRM. */
async function syncOutbound(db: Client, line: IngestLine, waMessageId: string) {
  const m = await db.from('messages').select('conversation_id,client_msg_id,ack').eq('line_id', line.id).eq('wa_message_id', waMessageId).not('client_msg_id', 'is', null).maybeSingle();
  check(m.error);
  if (!m.data?.client_msg_id) return;
  const ack = m.data.ack ?? 0;
  const status = ack === -1 ? 'failed' : SENT_STATUS[ack as keyof typeof SENT_STATUS];
  if (!status) return;
  const r = await db.from('outbound_queue').update({ status, last_error: ack === -1 ? 'WhatsApp no aceptó el mensaje' : null }).eq('client_msg_id', m.data.client_msg_id).neq('status', status).select('status');
  check(r.error);
  if (ack === -1 && r.data?.length) await recompute(db, m.data.conversation_id, await loadConfig(db, line.org_id));
}

/**
 * Envíos que quedaron sin confirmar. Si el puente ya entregó todos sus avisos y pasaron dos minutos,
 * WhatsApp nunca recibió el mensaje: se marca como no enviado para que el asesor decida. Nunca se reenvía solo.
 */
export async function settleUnconfirmed(db: Client, line: IngestLine, now = Date.now()) {
  const old = await db.from('outbound_queue').select('client_msg_id,conversation_id').eq('line_id', line.id).eq('status', 'sending').lt('created_at', new Date(now - 120_000).toISOString()).limit(20);
  check(old.error);
  for (const item of old.data ?? []) {
    const m = await db.from('messages').update({ ack: -1 }).eq('client_msg_id', item.client_msg_id).eq('ack', 0).select('id');
    check(m.error);
    if (!m.data?.length) continue;
    check((await db.from('outbound_queue').update({ status: 'failed', last_error: 'WhatsApp no confirmó el envío' }).eq('client_msg_id', item.client_msg_id).eq('status', 'sending')).error);
    await recompute(db, item.conversation_id, await loadConfig(db, line.org_id));
  }
}

/** WhatsApp puede avisar "entregado" después de "leído": el estado nunca retrocede. */
export async function ingestAck(db: Client, line: IngestLine, event: z.infer<typeof ackEvent>) {
  const r = await db.from('messages').update({ ack: event.ack }).eq('line_id', line.id).eq('wa_message_id', event.wa_message_id).or(event.ack === -1 ? 'ack.is.null,ack.lt.2' : `ack.is.null,ack.lt.${event.ack}`);
  check(r.error);
  await syncOutbound(db, line, event.wa_message_id);
}

export async function ingestBatch(db: Client, line: IngestLine, event: z.infer<typeof batchEvent>) {
  const config = await loadConfig(db, line.org_id);
  for (const chat of event.chats) {
    if (!chat.messages.length) continue;
    const conversation = await saveConversation(db, line, chat, true);
    await saveMessages(db, line, conversation, chat.messages, 'wa_sync', config);
    await recompute(db, conversation, config, {
      is_new: false, // Es historial, no un cliente nuevo.
      ...(chat.unread_count != null ? { unread_count: chat.unread_count } : {}),
      ...(chat.archived != null ? { archived: chat.archived } : {}),
      ...(chat.pinned != null ? { pinned: chat.pinned } : {}),
    });
    await hideInternal(db, conversation, config);
  }
  if (!event.partial) check((await db.from('whatsapp_lines').update({ last_sync_at: new Date().toISOString() }).eq('id', line.id)).error);
}

/** "Sin respuesta" y "fría" dependen del reloj: cada latido del puente revisa unas cuantas conversaciones. */
export async function refreshStale(db: Client, line: IngestLine, now = Math.floor(Date.now() / 1000)) {
  const config = await loadConfig(db, line.org_id);
  const base = () => db.from('conversations').select('id').eq('line_id', line.id).eq('last_from_me', true).order('last_t', { ascending: false }).limit(10);
  const stamp = rulesStamp(config.ads);
  const [silent, cold, old] = await Promise.all([
    base().eq('stage', 'En conversación').eq('stage_source', 'reglas').lt('last_t', iso(now - config.no_reply_hours * 3600)),
    base().eq('cold', false).neq('stage', 'Venta cerrada').lt('last_t', iso(now - config.cold_after_hours * 3600 - 1)),
    // Analizados con reglas o anuncios anteriores: se ponen al día solos, unos cuantos por latido.
    db.from('conversations').select('id').eq('line_id', line.id).not('last_t', 'is', null).or(`metrics->>rules.is.null,metrics->>rules.neq.${stamp}`).order('last_t', { ascending: false }).limit(10),
  ]);
  check(silent.error ?? cold.error ?? old.error);
  for (const id of new Set([...(silent.data ?? []), ...(cold.data ?? []), ...(old.data ?? [])].map((c) => c.id))) await recompute(db, id, config, {}, now);
}
