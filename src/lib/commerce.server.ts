// Trabajo comercial: etapas, asignación, ficha del cliente y seguimientos. Solo servidor.
// Cada operación lee primero con el cliente del usuario (`mine`): lo que la RLS no le muestra, no existe para él.
// Solo después se escribe con la clave de servicio (`admin`).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';
import type { CallInput } from './calls';
import { mayChangeStage, mayChangeTask, mayEditCall, mayReassign, teammates, type AssignInput, type ContactInput, type Person, type StageInput, type TaskInput, type TaskResult } from './commerce';
import { loadConfig, recompute } from './ingest.server';

type Client = SupabaseClient<Database>;
type Tables = Database['public']['Tables'];
export interface Session { admin: Client; mine: Client; userId: string }
/** Error con un mensaje que se puede mostrar al usuario. */
export class CommerceError extends Error {}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function actor({ mine, userId }: Session) {
  // current_org() devuelve null si la cuenta está desactivada.
  const [org, manager, admin] = await Promise.all([mine.rpc('current_org'), mine.rpc('is_manager'), mine.rpc('has_role', { _user_id: userId, _role: 'admin' })]);
  check(org.error ?? manager.error ?? admin.error);
  if (!org.data) throw new CommerceError('Tu cuenta no tiene acceso.');
  return { org: org.data, manager: manager.data === true, admin: admin.data === true };
}

/** Solo quien tiene acceso vigente a la línea puede recibir un chat o un seguimiento de ella. */
async function requireLineAccess({ admin }: Session, person: { id: string; full_name: string }, lineId: string) {
  const sees = await admin.rpc('can_see_line', { uid: person.id, target_line: lineId });
  check(sees.error);
  if (!sees.data) throw new CommerceError(`${person.full_name} no tiene acceso a la línea de este chat. Un administrador debe dárselo en Equipo primero.`);
}

async function visibleChat({ mine }: Session, id: string) {
  const r = await mine.from('conversations').select('id,org_id,line_id,contact_id,stage,stage_source,assigned_to').eq('id', id).maybeSingle();
  check(r.error);
  if (!r.data) throw new CommerceError('No tienes acceso a esta conversación.');
  return r.data;
}

async function activeMember({ admin }: Session, org: string, userId: string) {
  const r = await admin.from('profiles').select('id,full_name').eq('id', userId).eq('org_id', org).eq('active', true).maybeSingle();
  check(r.error);
  if (!r.data) throw new CommerceError('Esa persona no está activa en el equipo.');
  return r.data;
}

export async function audit({ admin, userId }: Session, org: string, action: string, entity: string, entityId: string, meta: Json) {
  const r = await admin.from('audit_log').insert({ org_id: org, user_id: userId, action, entity, entity_id: entityId, meta });
  if (r.error) console.error(`[comercial] No se registró la auditoría de ${action}: ${r.error.message}`);
}

/**
 * Nombres para asignar y traspasar. La RLS solo deja a cada asesor leer su propio perfil:
 * aquí recibe, además, solo a quienes atienden alguna de sus líneas. El equipo completo lo ven administrador y supervisor.
 */
export async function listPeople(s: Session): Promise<Person[]> {
  const { org, manager } = await actor(s);
  let known: Set<string> | null = null;
  if (!manager) {
    const lines = await s.mine.from('whatsapp_lines').select('id,advisor_id').is('deleted_at', null); // RLS: solo sus líneas.
    check(lines.error);
    const ids = (lines.data ?? []).map((l) => l.id);
    const [members, managers] = await Promise.all([
      ids.length ? s.admin.from('line_members').select('user_id').in('line_id', ids) : null,
      s.admin.from('user_roles').select('user_id').in('role', ['admin', 'supervisor']),
    ]);
    check(members?.error ?? managers.error);
    known = teammates(s.userId, lines.data ?? [], members?.data ?? [], managers.data ?? []);
  }
  const r = await s.admin.from('profiles').select('id,full_name').eq('org_id', org).eq('active', true).order('full_name');
  check(r.error);
  return (r.data ?? []).filter((p) => !known || known.has(p.id)).map((p) => ({ id: p.id, name: p.full_name }));
}

// ---------- Etapas ----------
export async function setStage(s: Session, input: StageInput) {
  const { org, manager } = await actor(s);
  const chat = await visibleChat(s, input.conversationId);
  const who = { id: s.userId, manager };
  // Ver el chat no basta: la etapa la mueve quien lo atiende, quien toma uno libre o de Respi, o un administrador o supervisor.
  if (!mayChangeStage(chat.assigned_to, who) && !mayChangeStage(chat.assigned_to, who, await (await import('./ai-alone.server')).respiOf(s.admin, org, chat.line_id))) throw new CommerceError('Este chat lo atiende otra persona. Solo ella, un administrador o un supervisor puede cambiar su etapa.');
  const config = await loadConfig(s.admin, chat.org_id);
  if (input.stage === null) {
    check((await s.admin.from('conversations').update({ stage_source: 'reglas' }).eq('id', chat.id)).error);
    await recompute(s.admin, chat.id, config, {}, undefined, s.userId); // Calcula la etapa y la deja en el historial.
    return null;
  }
  if (chat.stage === input.stage && chat.stage_source === 'manual') return null;
  const evidence = input.reason || 'Cambiada a mano';
  check((await s.admin.from('conversations').update({ stage: input.stage, stage_source: 'manual', stage_evidence: evidence }).eq('id', chat.id)).error);
  check((await s.admin.from('stage_history').insert({ conversation_id: chat.id, from_stage: chat.stage, to_stage: input.stage, source: 'manual', evidence: input.reason || null, by_user: s.userId })).error);
  await recompute(s.admin, chat.id, config); // Puntaje, prioridad y "fría" dependen de la etapa.
  return null;
}

// ---------- Llamadas ----------
/** Se guardan como mensajes de tipo call_log, igual que las que llegan por WhatsApp: cuentan en el análisis del chat. */
export async function saveCall(s: Session, input: CallInput) {
  const chat = await visibleChat(s, input.conversationId);
  if (Date.parse(input.startedAt) > Date.now() + 60_000) throw new CommerceError('La llamada no puede ser en el futuro.');
  const duration = input.outcome === 'answered' ? input.seconds : 0;
  const detail = { outcome: input.outcome, duration, notes: input.notes, by: s.userId };
  if (input.messageId) {
    const old = await s.mine.from('messages').select('id,extra,sender_user_id').eq('id', input.messageId).eq('conversation_id', chat.id).eq('type', 'call_log').maybeSingle();
    check(old.error);
    if (!old.data) throw new CommerceError('Esa llamada ya no está disponible.');
    const before = old.data.extra && typeof old.data.extra === 'object' && !Array.isArray(old.data.extra) ? old.data.extra : {};
    const by = before['by'];
    if (!mayEditCall(typeof by === 'string' ? by : old.data.sender_user_id, { id: s.userId, admin: (await actor(s)).admin })) throw new CommerceError('Solo quien registró esta llamada o un administrador puede cambiarla.');
    check((await s.admin.from('messages').update({ duration, extra: { ...before, ...detail } }).eq('id', old.data.id)).error);
  } else {
    const r = await s.admin.from('messages').insert({ org_id: chat.org_id, line_id: chat.line_id, conversation_id: chat.id, client_msg_id: input.id, sender_user_id: s.userId, t: input.startedAt, from_me: input.direction === 'out', type: 'call_log', duration, extra: { ...detail, video: false, manual: true }, source: 'crm_manual' });
    if (r.error?.code === '23505') return null; // La misma llamada, enviada dos veces.
    check(r.error);
  }
  await recompute(s.admin, chat.id, await loadConfig(s.admin, chat.org_id));
  await (await import('./ai.server')).expireDrafts(s.admin, chat.id);
  await audit(s, chat.org_id, 'call_saved', 'conversations', chat.id, { outcome: input.outcome, direction: input.direction });
  return null;
}

// ---------- Asignar y traspasar ----------
export async function assign(s: Session, input: AssignInput) {
  const { org, manager } = await actor(s);
  const chat = await visibleChat(s, input.conversationId);
  if (chat.assigned_to === input.userId) return null;
  if (!input.userId && !manager) throw new CommerceError('Solo un administrador o supervisor puede dejar un chat sin asignar.');
  const who = { id: s.userId, manager };
  // El chat de otra persona no se le quita; el que atiende Respi sí se puede tomar.
  if (!mayReassign(chat.assigned_to, who) && !mayReassign(chat.assigned_to, who, await (await import('./ai-alone.server')).respiOf(s.admin, org, chat.line_id))) throw new CommerceError('Este chat lo atiende otra persona. Solo ella, un administrador o un supervisor puede traspasarlo.');
  const to = input.userId ? await activeMember(s, org, input.userId) : null;
  if (to) await requireLineAccess(s, to, chat.line_id);
  const r = await s.admin.from('conversations').update({ assigned_to: input.userId }).eq('id', chat.id);
  check(r.error);
  // Los seguimientos pendientes de quien lo atendía pasan con el chat.
  if (to && chat.assigned_to) check((await s.admin.from('tasks').update({ assigned_to: to.id }).eq('conversation_id', chat.id).eq('assigned_to', chat.assigned_to).eq('done', false)).error);
  // Queda como nota del chat: así también lo ve quien lo recibe.
  const body = `${to ? `Chat asignado a ${to.full_name}` : 'Chat sin asignar'}${input.note ? `: ${input.note}` : ''}`;
  check((await s.admin.from('notes').insert({ conversation_id: chat.id, contact_id: chat.contact_id, author_id: s.userId, body })).error);
  await audit(s, org, 'chat_assigned', 'conversations', chat.id, { from: chat.assigned_to, to: input.userId });
  return null;
}

/**
 * Traspaso hecho por el sistema, sin una persona que lo pida: «Respi atiende solo» le pasa el chat a alguien del equipo.
 * Quien lo recibe debe ver la línea, si no, no podría escribir: se le agrega a ella.
 */
/** raw: la nota va tal cual (el resumen del traspaso). task: un seguimiento para quien recibe el chat, con la prioridad del traspaso. */
export async function handOverBySystem(db: Client, chat: { id: string; org_id: string; line_id: string; contact_id: string | null }, from: string | null, to: string, author: string, note: string, extra: { raw?: boolean; task?: { title: string; dueAt: string } } = {}) {
  const person = await db.from('profiles').select('id,full_name').eq('id', to).eq('org_id', chat.org_id).eq('active', true).maybeSingle();
  check(person.error);
  if (!person.data) throw new CommerceError('La persona que recibe los chats ya no está activa en el equipo.');
  check((await db.from('conversations').update({ assigned_to: to }).eq('id', chat.id)).error);
  check((await db.from('line_members').upsert({ line_id: chat.line_id, user_id: to }, { onConflict: 'line_id,user_id' })).error);
  if (from) check((await db.from('tasks').update({ assigned_to: to }).eq('conversation_id', chat.id).eq('assigned_to', from).eq('done', false)).error);
  check((await db.from('notes').insert({ conversation_id: chat.id, contact_id: chat.contact_id, author_id: author, body: extra.raw ? note : `Chat asignado a ${person.data.full_name}: ${note}` })).error);
  if (extra.task) check((await db.from('tasks').insert({ org_id: chat.org_id, assigned_to: to, conversation_id: chat.id, contact_id: chat.contact_id, title: extra.task.title.slice(0, 200), due_at: extra.task.dueAt })).error);
  const r = await db.from('audit_log').insert({ org_id: chat.org_id, user_id: author, action: 'chat_handed_off', entity: 'conversations', entity_id: chat.id, meta: { from, to } });
  if (r.error) console.error(`[comercial] No se registró la auditoría: ${r.error.message}`);
  return person.data.full_name;
}

/** Respi atiende sola un chat de su línea: queda a su nombre, así sale en la pestaña Respi y no en «Mías» del asesor. Solo si nadie lo tomó. */
export async function takeForRespi(db: Client, chatId: string, respi: string, from: string | null) {
  const q = db.from('conversations').update({ assigned_to: respi }).eq('id', chatId);
  check((await (from ? q.eq('assigned_to', from) : q.is('assigned_to', null))).error);
}

// ---------- Ficha del cliente ----------
export async function updateContact(s: Session, input: ContactInput) {
  const { org, manager } = await actor(s);
  const found = await s.mine.from('contacts').select('id,custom_fields,do_not_contact').eq('id', input.contactId).is('deleted_at', null).maybeSingle();
  check(found.error);
  if (!found.data) throw new CommerceError('No tienes acceso a este cliente.');
  if (input.doNotContact === false && found.data.do_not_contact && !manager) throw new CommerceError('Solo un administrador o supervisor puede volver a permitir el contacto.');
  const change: Tables['contacts']['Update'] = {};
  if (input.name !== undefined) {
    const fields = found.data.custom_fields;
    change.saved_name = input.name;
    // Desde aquí la agenda del celular ya no cambia este nombre.
    change.custom_fields = { ...(fields && typeof fields === 'object' && !Array.isArray(fields) ? fields : {}), name_locked: true };
  }
  if (input.email !== undefined) change.email = input.email || null;
  if (input.cities !== undefined) change.cities = input.cities;
  if (input.tags !== undefined) change.tags = input.tags;
  if (input.wholesale !== undefined) change.wholesale = input.wholesale;
  if (input.doNotContact !== undefined) change.do_not_contact = input.doNotContact;
  const changed = Object.keys(change).filter((k) => k !== 'custom_fields');
  if (!changed.length) return null;
  check((await s.admin.from('contacts').update({ ...change, updated_at: new Date().toISOString() }).eq('id', input.contactId)).error);
  await audit(s, org, 'contact_updated', 'contacts', input.contactId, { fields: changed }); // Qué campos, nunca sus valores.
  return null;
}

// ---------- Seguimientos ----------
export async function saveTask(s: Session, input: TaskInput) {
  const { org, manager } = await actor(s);
  if (!manager && input.assignedTo !== s.userId) throw new CommerceError('Solo puedes crear seguimientos para ti.');
  const person = await activeMember(s, org, input.assignedTo);
  const chat = input.conversationId ? await visibleChat(s, input.conversationId) : null;
  if (chat) await requireLineAccess(s, person, chat.line_id);
  const row = { title: input.title, due_at: input.dueAt, assigned_to: person.id };
  if (input.id) {
    await ownTask(s, input.id);
    check((await s.admin.from('tasks').update(row).eq('id', input.id)).error);
  } else check((await s.admin.from('tasks').insert({ ...row, org_id: org, conversation_id: chat?.id ?? null, contact_id: chat?.contact_id ?? null })).error);
  return null;
}

/** El seguimiento es de quien lo tiene a cargo: solo esa persona o un administrador lo cambia, completa o borra. */
async function ownTask(s: Session, id: string) {
  const { admin } = await actor(s);
  const r = await s.mine.from('tasks').select('id,assigned_to,conversation_id').eq('id', id).maybeSingle(); // RLS: los propios, o todos si es administrador o supervisor.
  check(r.error);
  if (!r.data) throw new CommerceError('No tienes acceso a este seguimiento.');
  // Tenerlo asignado no alcanza: sin acceso vigente a la línea del chat, el seguimiento ya no es suyo para cambiarlo.
  if (r.data.conversation_id && !admin) await visibleChat(s, r.data.conversation_id).catch(() => { throw new CommerceError('Ya no tienes acceso a la línea de este seguimiento.'); });
  if (!mayChangeTask(r.data.assigned_to, { id: s.userId, admin })) throw new CommerceError('Solo quien tiene este seguimiento o un administrador puede cambiarlo.');
}

export async function finishTask(s: Session, input: TaskResult) {
  await ownTask(s, input.id);
  const today = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10); // Fecha en Colombia.
  const r = await s.admin.from('tasks').update(input.done ? { done: true, contacted: input.contacted, contacted_at: input.contacted ? today : null, result_notes: input.notes || null } : { done: false }).eq('id', input.id);
  check(r.error);
  return null;
}

export async function removeTask(s: Session, id: string) {
  await ownTask(s, id);
  check((await s.admin.from('tasks').delete().eq('id', id)).error);
  return null;
}
