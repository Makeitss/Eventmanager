// Envío manual. Garantía: un mensaje se entrega al puente una sola vez.
// 1) client_msg_id es único en la base: repetir la petición no crea otro envío.
// 2) El identificador de WhatsApp se calcula antes de enviar, así que el aviso que devuelve el puente
//    (message_upsert / message_ack) encuentra este mismo mensaje aunque la respuesta se haya perdido.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { bridgeFetch, bridgeLineId, BridgeError } from './bridge.server';
import { loadConfig, recompute } from './ingest.server';
import { canSend, type SendInput, type SendResult } from './send';

type Client = SupabaseClient<Database>;
const refuse = (error: string): SendResult => ({ ok: false, error });

export async function whatsappId(clientId: string) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clientId)));
  return '3EB0' + Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase().slice(0, 18);
}

const BRIDGE_REASON: Record<number, string> = {
  400: 'El puente no aceptó el mensaje.',
  401: 'La clave del puente no coincide. Avisa al administrador.',
  403: 'La clave del puente no coincide. Avisa al administrador.',
  404: 'El puente no reconoce esta línea. Avisa al administrador.',
  409: 'La línea no está conectada a WhatsApp.',
  423: 'Hay demasiados mensajes en fila en esta línea. Intenta en un momento.',
  429: 'El puente alcanzó su tope de envíos por hora. Intenta más tarde.',
};

export async function sendMessage(admin: Client, supabase: Client, userId: string | null, input: SendInput, draftId: string | null = null): Promise<SendResult> {
  // Sin persona: lo envía el contador de Respi.
  const source = !userId ? 'ai_auto_sent' as const : draftId ? 'ai_draft_sent' as const : 'crm_manual' as const;
  // Con el cliente del usuario: si la RLS no le deja ver el chat, para él no existe.
  const chat = await supabase.from('conversations').select('id,org_id,line_id,chat_id,contact_id').eq('id', input.conversationId).maybeSingle();
  if (chat.error) throw new Error(chat.error.message);
  if (!chat.data) return refuse('No tienes acceso a esta conversación.');
  if (userId && !(await mayWrite(supabase, userId))) return refuse('Tu rol es de solo lectura: no puedes enviar mensajes.');
  const { org_id, line_id, chat_id, contact_id } = chat.data;
  if (!/^\d+@(s\.whatsapp\.net|lid|c\.us)$/.test(chat_id)) return refuse('Este chat es un ejemplo: no tiene un WhatsApp real.');

  const [org, line, contact, recent] = await Promise.all([
    admin.from('org_settings').select('global_send_kill_switch').eq('org_id', org_id).single(),
    admin.from('whatsapp_lines').select('display_name,bridge_session_id,status,send_enabled,send_rate_per_hour').eq('id', line_id).single(),
    admin.from('contacts').select('do_not_contact,consent_status,deleted_at').eq('id', contact_id).single(),
    admin.from('outbound_queue').select('id', { count: 'exact', head: true }).eq('line_id', line_id).gte('created_at', new Date(Date.now() - 3_600_000).toISOString()).not('status', 'in', '(failed,cancelled)'),
  ]);
  const failure = org.error ?? line.error ?? contact.error ?? recent.error;
  if (failure) throw new Error(failure.message);
  if (org.data!.global_send_kill_switch) return refuse('El administrador pausó todos los envíos.');
  if (!line.data!.send_enabled) return refuse('Los envíos de esta línea están desactivados.');
  if (line.data!.status !== 'online') return refuse(BRIDGE_REASON[409]!);
  if (contact.data!.do_not_contact || contact.data!.consent_status === 'revoked' || contact.data!.deleted_at) return refuse('Este cliente pidió no ser contactado.');
  if ((recent.count ?? 0) >= line.data!.send_rate_per_hour) return refuse(`Esta línea llegó a su límite de ${line.data!.send_rate_per_hour} mensajes por hora.`);

  const queued = await admin.from('outbound_queue').insert({ org_id, line_id, conversation_id: input.conversationId, body: input.text, source, requested_by: userId, client_msg_id: input.clientId, status: 'sending', attempts: 1 });
  if (queued.error?.code === '23505') return { ok: true }; // Petición repetida: el primer intento ya está en curso o terminó.
  if (queued.error) throw new Error(queued.error.message);

  const waId = await whatsappId(input.clientId);
  const finish = async (status: 'sent' | 'failed', ack: number, reason: string | null) => {
    // Si WhatsApp ya confirmó algo mejor (entregado, leído), no se retrocede.
    const [q, m] = await Promise.all([
      admin.from('outbound_queue').update({ status, last_error: reason, ...(status === 'sent' ? { sent_at: new Date().toISOString() } : {}) }).eq('client_msg_id', input.clientId).eq('status', 'sending'),
      admin.from('messages').update({ ack }).eq('client_msg_id', input.clientId).eq('ack', 0),
    ]);
    if (q.error ?? m.error) console.error(`[envío] No se guardó el estado ${status}: ${(q.error ?? m.error)!.message}`);
    await recompute(admin, input.conversationId, await loadConfig(admin, org_id));
  };
  const saved = await admin.from('messages').insert({ org_id, line_id, conversation_id: input.conversationId, wa_message_id: waId, client_msg_id: input.clientId, sender_user_id: userId, t: new Date().toISOString(), from_me: true, type: 'chat', body: input.text, ack: 0, source, draft_id: draftId });
  if (saved.error) {
    await admin.from('outbound_queue').update({ status: 'failed', last_error: 'No se pudo guardar' }).eq('client_msg_id', input.clientId);
    throw new Error(saved.error.message);
  }

  // Responder a mano deja viejo cualquier borrador pendiente del chat.
  await (await import('./ai.server')).expireDrafts(admin, input.conversationId);

  try {
    // Lo que escribe una persona sale de inmediato; solo el envío automático simula "escribiendo…".
    await bridgeFetch(`/lines/${bridgeLineId(line.data!)}/send`, 'POST', { to: chat_id, text: input.text, client_msg_id: input.clientId, wa_message_id: waId, typing: source === 'ai_auto_sent' }, 60_000);
  } catch (error) {
    const reason = error instanceof BridgeError ? (error.status === 0 ? 'El puente no está configurado.' : BRIDGE_REASON[error.status]) : undefined;
    if (reason) { await finish('failed', -1, reason); return refuse(reason); }
    // Sin respuesta clara: queda "enviando" hasta que WhatsApp lo confirme o el puente demuestre que no salió.
    console.error(`[envío] Sin confirmación del puente: ${error instanceof Error ? error.message : 'error'}`);
    const status = error instanceof BridgeError ? error.status : 0;
    const why = status === 504 ? 'WhatsApp no respondió a tiempo.' : status === 502 || status === 503 ? 'El servidor del puente no está respondiendo.' : status >= 500 ? 'WhatsApp no aceptó el envío.' : 'El puente no confirmó el envío.';
    return { ok: false, unknown: true, error: `${why} No lo repitas todavía: si salió, aparecerá como enviado; si no, en 2 minutos se marca «No enviado».` };
  }
  await finish('sent', 1, null);
  return { ok: true };
}

/** Ver un chat no basta para escribirle al cliente: el supervisor solo lee. Escribe quien atiende la línea o el administrador. */
async function mayWrite(supabase: Client, userId: string) {
  const [manager, admin] = await Promise.all([supabase.rpc('is_manager'), supabase.rpc('has_role', { _user_id: userId, _role: 'admin' })]);
  const failure = manager.error ?? admin.error;
  if (failure) throw new Error(failure.message);
  return canSend({ manager: manager.data === true, admin: admin.data === true });
}

async function requireRole(supabase: Client, adminOnly: boolean, userId: string) {
  const [org, role] = await Promise.all([supabase.rpc('current_org'), adminOnly ? supabase.rpc('has_role', { _user_id: userId, _role: 'admin' }) : supabase.rpc('is_manager')]);
  return !org.error && !role.error && role.data === true ? org.data : null;
}

async function audit(admin: Client, org: string, userId: string, action: string, entityId: string, meta: Record<string, string | number | boolean>) {
  const r = await admin.from('audit_log').insert({ org_id: org, user_id: userId, action, entity: 'sending', entity_id: entityId, meta });
  if (r.error) console.error(`[envío] No se registró la auditoría: ${r.error.message}`);
}

export async function setGlobalSending(admin: Client, supabase: Client, userId: string, enabled: boolean): Promise<SendResult> {
  const org = await requireRole(supabase, true, userId);
  if (!org) return refuse('Solo un administrador puede cambiar esto.');
  const r = await admin.from('org_settings').update({ global_send_kill_switch: !enabled }).eq('org_id', org);
  if (r.error) throw new Error(r.error.message);
  await audit(admin, org, userId, 'sending_global', org, { enabled });
  return { ok: true };
}

export async function setLineSending(admin: Client, supabase: Client, userId: string, lineId: string, enabled: boolean, perHour: number): Promise<SendResult> {
  const org = await requireRole(supabase, false, userId);
  if (!org) return refuse('Solo un administrador o supervisor puede cambiar esto.');
  const r = await admin.from('whatsapp_lines').update({ send_enabled: enabled, send_rate_per_hour: perHour }).eq('id', lineId).eq('org_id', org).select('id');
  if (r.error) throw new Error(r.error.message);
  if (!r.data.length) return refuse('La línea no existe.');
  await audit(admin, org, userId, 'sending_line', lineId, { enabled, perHour });
  return { ok: true };
}
