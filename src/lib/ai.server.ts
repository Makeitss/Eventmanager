// IA copiloto. Solo servidor. La IA propone; una persona decide. Lo único que sale solo es un borrador cuyo contador venció (ai-autopilot.server.ts).
// La clave se guarda cifrada y nunca vuelve al navegador ni a los registros.
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { inBusinessHours, TYPE_LABEL } from './analysis/rules';
import { behaviour, DEFAULT_MODEL, MODELS, RESEARCH, type AloneSettings, type AutoSettings, type Behaviour, type ExampleInput, type KnowledgeInput, type NightSettings, type Provider, type Reply, type TrainingData, type Advice, type SignedAdvice } from './ai';
import { adviceProof } from './advice-proof.server';
import { isCase, MEDIA_CASE, waitMessage, type CaseKey } from './handoff';
import { AiError, testKey } from './ai-providers.server';
import { advise, investigate, decryptKeys, encryptKeys, findProfile, loadKeys, write, type Profile, type Turn } from './ai-writer.server';
import { listProducts, productsForAi } from './inventory.server';
import { readAlone, respiOf, saveAlone as storeAlone } from './ai-alone.server';
import { readMode, storeNight, storeNightKey, storeOff, tryNight } from './ai-night.server';
import { loadConfig } from './ingest.server';
import { hoursText, nextOpen } from './night';
import { sendMessage } from './send.server';
import type { SendResult } from './send';

export { AiError, loadKeys };
type Client = SupabaseClient<Database>;
export interface Session { admin: Client; mine: Client; userId: string }
/** Fecha de envío de un borrador que solo sale si una persona lo aprueba. */
export const NEVER = '9999-12-31T00:00:00Z';
function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

// ---------- Permisos ----------
export async function actor({ mine, userId }: Session) {
  const [org, manager, admin] = await Promise.all([mine.rpc('current_org'), mine.rpc('is_manager'), mine.rpc('has_role', { _user_id: userId, _role: 'admin' })]);
  check(org.error ?? manager.error ?? admin.error);
  if (!org.data) throw new AiError('Tu cuenta no tiene acceso.');
  return { org: org.data, manager: manager.data === true, admin: admin.data === true };
}
export async function trainer(s: Session) {
  const who = await actor(s);
  if (!who.manager) throw new AiError('Solo un administrador o supervisor puede entrenar la IA.');
  return who;
}

// ---------- Entrenamiento ----------
export async function ensureProfile(s: Session, org: string, advisorId: string | null): Promise<Profile> {
  const found = await findProfile(s.admin, org, advisorId);
  if (found) return found;
  let name = 'General';
  if (advisorId) {
    const p = await s.admin.from('profiles').select('full_name').eq('id', advisorId).eq('org_id', org).maybeSingle();
    check(p.error);
    if (!p.data) throw new AiError('Esa persona no está en el equipo.');
    name = p.data.full_name;
  }
  // El envío automático queda apagado de forma explícita: la base lo trae encendido.
  const r = await s.admin.from('ai_training_profiles').insert({ org_id: org, advisor_id: advisorId, name, provider: 'groq', model: DEFAULT_MODEL, auto_send_enabled: false }).select('*').single();
  check(r.error);
  return r.data!;
}
const toBehaviour = (p: Profile): Behaviour => ({
  enabled: p.enabled ?? true, model: p.model && p.model in MODELS ? p.model : DEFAULT_MODEL, systemPrompt: p.system_prompt, tone: p.tone ?? '', businessInfo: p.business_info ?? '',
  rulesDo: p.rules_do ?? '', rulesDont: p.rules_dont ?? '', escalation: p.escalation_rules ?? '', signature: p.signature ?? '',
});

export async function loadTraining(s: Session): Promise<TrainingData> {
  const { org, admin } = await trainer(s);
  const [people, profiles, knowledge, examples, settings, alone, lines, mode, config] = await Promise.all([
    s.admin.from('profiles').select('id,full_name,active').eq('org_id', org).order('full_name'),
    s.admin.from('ai_training_profiles').select('*').eq('org_id', org).order('created_at'),
    s.admin.from('ai_knowledge_items').select('id,profile_id,kind,title,content,enabled').eq('org_id', org).neq('kind', 'inventory').order('title').limit(500),
    s.admin.from('ai_examples').select('id,profile_id,customer_message,ideal_reply,notes').eq('org_id', org).order('created_at', { ascending: false }).limit(500),
    s.admin.from('org_settings').select('global_auto_send_enabled').eq('org_id', org).single(),
    readAlone(s.admin, org),
    s.admin.from('whatsapp_lines').select('id,display_name,phone,advisor_id,line_members(user_id)').eq('org_id', org).is('deleted_at', null).order('display_name'),
    readMode(s.admin, org), loadConfig(s.admin, org),
  ]);
  check(people.error ?? profiles.error ?? knowledge.error ?? examples.error ?? settings.error ?? lines.error);
  const rows = profiles.data ?? [];
  const versions = rows.length ? await s.admin.from('ai_prompt_versions').select('id,profile_id,version,snapshot,created_by,created_at').in('profile_id', rows.map((p) => p.id)).order('version', { ascending: false }).limit(100) : { data: [], error: null };
  check(versions.error);
  const keys = await Promise.all(rows.map((p) => decryptKeys(p.api_key_secret_ref).catch(() => ({} as Awaited<ReturnType<typeof decryptKeys>>))));
  const general = rows.find((p) => p.advisor_id === null && p.line_id === null);
  const night = general ? keys[rows.indexOf(general)]!.night : undefined; const seconds = Math.floor(Date.now() / 1000);
  // Qué líneas tienen su propia clave de Groq para Respi. Nunca se devuelve la clave.
  const respiAt = rows.findIndex((p) => !!alone.advisorId && p.advisor_id === alone.advisorId);
  const lineKeys = respiAt >= 0 ? Object.keys(keys[respiAt]!.lines ?? {}) : [];
  const owner = new Map(rows.map((p) => [p.id, p.advisor_id]));
  const advisorOf = (profileId: string | null) => (profileId ? owner.get(profileId) ?? null : null);
  return {
    canSetKey: admin, serverKeys: { groq: !!process.env['GROQ_API_KEY'], nvidia: !!process.env['NVIDIA_API_KEY'] },
    alone, off: mode.off, night: { ...mode.night, hasKey: !!night?.groq || !!night?.nvidia, closedNow: !inBusinessHours(seconds, config), opens: nextOpen(seconds, config)?.when ?? '', hours: hoursText(config) },
    lines: (lines.data ?? []).map((l) => ({ id: l.id, name: (l.display_name ?? l.phone ?? 'Línea').split(' · ')[0]!, owner: l.advisor_id, members: (l.line_members ?? []).map((m) => m.user_id), hasKey: lineKeys.includes(l.id) })),
    auto: { enabled: settings.data!.global_auto_send_enabled && general?.auto_send_enabled === true, minutes: Math.max(1, Math.round((general?.countdown_seconds ?? 300) / 60)), businessOnly: general?.auto_send_business_hours_only === true },
    people: (people.data ?? []).filter((p) => p.active).map((p) => ({ id: p.id, name: p.full_name })),
    profiles: rows.map((p, i) => ({ ...toBehaviour(p), id: p.id, advisorId: p.advisor_id, keys: { groq: !!keys[i]!.groq, nvidia: !!keys[i]!.nvidia } })),
    knowledge: (knowledge.data ?? []).map((k) => ({ id: k.id, advisorId: advisorOf(k.profile_id), kind: (['faq', 'policy'] as const).find((x) => x === k.kind) ?? 'snippet', title: k.title ?? '', content: k.content, enabled: k.enabled ?? true })),
    examples: (examples.data ?? []).map((e) => ({ id: e.id, advisorId: advisorOf(e.profile_id), customer: e.customer_message, reply: e.ideal_reply, learned: e.notes?.startsWith('Aprendido:') ? e.notes.slice(11).trim() : null })),
    versions: (versions.data ?? []).flatMap((v) => {
      const snapshot = behaviour.safeParse(v.snapshot);
      return snapshot.success ? [{ id: v.id, advisorId: advisorOf(v.profile_id), version: v.version, at: v.created_at, by: people.data?.find((p) => p.id === v.created_by)?.full_name ?? '', behaviour: snapshot.data }] : [];
    }),
  };
}

export async function saveProfile(s: Session, advisorId: string | null, input: Behaviour) {
  const { org } = await trainer(s);
  const profile = await ensureProfile(s, org, advisorId);
  const r = await s.admin.from('ai_training_profiles').update({
    enabled: input.enabled, provider: 'groq', model: input.model, system_prompt: input.systemPrompt, tone: input.tone || null, business_info: input.businessInfo || null, rules_do: input.rulesDo || null, rules_dont: input.rulesDont || null,
    escalation_rules: input.escalation || null, signature: input.signature || null, updated_at: new Date().toISOString(),
  }).eq('id', profile.id);
  check(r.error);
  const last = await s.admin.from('ai_prompt_versions').select('version').eq('profile_id', profile.id).order('version', { ascending: false }).limit(1);
  check(last.error);
  check((await s.admin.from('ai_prompt_versions').insert({ profile_id: profile.id, version: (last.data?.[0]?.version ?? 0) + 1, snapshot: { ...input }, created_by: s.userId })).error);
  return null;
}

export async function saveKey(s: Session, advisorId: string | null, provider: Provider, key: string | null) {
  const { org, admin } = await trainer(s);
  if (!admin) throw new AiError('Solo un administrador puede cambiar la clave.');
  if (key) await testKey(provider, key); // Solo se guarda si funciona.
  const profile = await ensureProfile(s, org, advisorId);
  const keys = await decryptKeys(profile.api_key_secret_ref).catch(() => ({} as Awaited<ReturnType<typeof decryptKeys>>));
  if (key) keys[provider] = key; else delete keys[provider];
  check((await s.admin.from('ai_training_profiles').update({ api_key_secret_ref: Object.keys(keys).length ? await encryptKeys(keys) : null, updated_at: new Date().toISOString() }).eq('id', profile.id)).error);
  await audit(s, org, key ? 'ai_key_saved' : 'ai_key_removed', profile.id, { provider });
  return null;
}
/** Clave de Groq de una línea de Respi. Se guarda cifrada en el perfil de la cuenta de Respi y solo se usa cuando atiende sola. */
export async function saveLineKey(s: Session, lineId: string, key: string | null) {
  const { org, admin } = await trainer(s);
  if (!admin) throw new AiError('Solo un administrador puede cambiar la clave.');
  const alone = await readAlone(s.admin, org);
  if (!alone.advisorId) throw new AiError('Primero elige la cuenta de Respi.');
  const line = await s.admin.from('whatsapp_lines').select('id').eq('id', lineId).eq('org_id', org).is('deleted_at', null).maybeSingle();
  check(line.error);
  if (!line.data) throw new AiError('La línea ya no existe.');
  if (key) await testKey('groq', key); // Solo se guarda si funciona.
  const profile = await ensureProfile(s, org, alone.advisorId);
  const keys = await decryptKeys(profile.api_key_secret_ref).catch(() => ({} as Awaited<ReturnType<typeof decryptKeys>>));
  const lines = { ...(keys.lines ?? {}) };
  if (key) lines[lineId] = key; else delete lines[lineId];
  const { lines: _old, ...rest } = keys; const next = Object.keys(lines).length ? { ...rest, lines } : rest;
  check((await s.admin.from('ai_training_profiles').update({ api_key_secret_ref: Object.keys(next).length ? await encryptKeys(next) : null, updated_at: new Date().toISOString() }).eq('id', profile.id)).error);
  await audit(s, org, key ? 'ai_line_key_saved' : 'ai_line_key_removed', profile.id, { line: lineId });
  return null;
}
async function audit(s: Session, org: string, action: string, id: string, meta: Record<string, string | number | boolean>) {
  const r = await s.admin.from('audit_log').insert({ org_id: org, user_id: s.userId, action, entity: 'ai', entity_id: id, meta });
  if (r.error) console.error(`[ia] No se registró la auditoría: ${r.error.message}`);
}

/** Enciende o apaga el envío al vencer el contador. Vale para todo el equipo. */
export async function saveAuto(s: Session, auto: AutoSettings) {
  const { org, admin } = await trainer(s);
  if (!admin) throw new AiError('Solo un administrador puede cambiar el envío automático.');
  const profile = await ensureProfile(s, org, null);
  check((await s.admin.from('ai_training_profiles').update({ auto_send_enabled: auto.enabled, countdown_seconds: auto.minutes * 60, auto_send_business_hours_only: auto.businessOnly }).eq('id', profile.id)).error);
  check((await s.admin.from('org_settings').update({ global_auto_send_enabled: auto.enabled }).eq('org_id', org)).error);
  // Al apagarlo, lo que estaba contando se detiene y no revive si se vuelve a encender.
  if (!auto.enabled) check((await s.admin.from('ai_drafts').update({ scheduled_send_at: NEVER }).eq('org_id', org).eq('status', 'pending')).error);
  await audit(s, org, 'ai_auto_send', org, { ...auto });
  return null;
}

/** El botón de Respi. Apagada, los mensajes llegan igual y el equipo puede pedir borradores, pero nada sale solo: ni de día ni de noche. */
export async function savePower(s: Session, on: boolean) {
  const { org, admin } = await trainer(s);
  if (!admin) throw new AiError('Solo un administrador puede encender o apagar a Respi.');
  await storeOff(s.admin, org, !on);
  await audit(s, org, on ? 'ai_on' : 'ai_off', org, {});
  return null;
}
export async function saveNight(s: Session, input: NightSettings) {
  const { org, admin } = await trainer(s);
  if (!admin) throw new AiError('Solo un administrador puede cambiar el modo noche.');
  await storeNight(s.admin, org, input);
  await audit(s, org, input.enabled ? 'ai_night_on' : 'ai_night_off', org, { lines: input.lines.length });
  return null;
}
export async function saveNightKey(s: Session, key: string | null) {
  const { org, admin } = await trainer(s);
  if (!admin) throw new AiError('Solo un administrador puede cambiar la clave.');
  const profile = await ensureProfile(s, org, null);
  await storeNightKey(s.admin, profile, key);
  await audit(s, org, key ? 'ai_key_saved' : 'ai_key_removed', profile.id, { provider: 'noche' });
  return null;
}
/** Enciende o apaga «Respi atiende solo». */
export async function saveAlone(s: Session, input: AloneSettings) {
  const { org, admin } = await trainer(s);
  if (!admin) throw new AiError('Solo un administrador puede cambiar esto.');
  await storeAlone(s, org, input);
  // Al apagarlo, lo que ya contaba en los chats de Respi deja de salir solo.
  if (!input.enabled && input.advisorId) check((await s.admin.from('ai_drafts').update({ scheduled_send_at: NEVER }).eq('org_id', org).eq('advisor_id', input.advisorId).eq('status', 'pending')).error);
  return null;
}

export async function saveKnowledge(s: Session, input: KnowledgeInput) {
  const { org } = await trainer(s);
  const row = { kind: input.kind, title: input.title, content: input.content, enabled: input.enabled, updated_at: new Date().toISOString() };
  const r = input.id ? await s.admin.from('ai_knowledge_items').update(row).eq('id', input.id).eq('org_id', org)
    : await s.admin.from('ai_knowledge_items').insert({ ...row, org_id: org, profile_id: (await ensureProfile(s, org, input.advisorId)).id });
  check(r.error);
  return null;
}
export async function saveExample(s: Session, input: ExampleInput) {
  const { org } = await trainer(s);
  const row = { customer_message: input.customer, ideal_reply: input.reply };
  const r = input.id ? await s.admin.from('ai_examples').update(row).eq('id', input.id).eq('org_id', org)
    : await s.admin.from('ai_examples').insert({ ...row, org_id: org, profile_id: (await ensureProfile(s, org, input.advisorId)).id });
  check(r.error);
  return null;
}
export async function removeItem(s: Session, table: 'ai_knowledge_items' | 'ai_examples', id: string) {
  const { org } = await trainer(s);
  check((await s.admin.from(table).delete().eq('id', id).eq('org_id', org)).error);
  return null;
}

// ---------- Probador ----------
/** Probador: no toca clientes ni guarda nada. */
export async function tryReply(s: Session, advisorId: string | null, turns: Turn[], night = false): Promise<Reply> {
  const { org } = await trainer(s);
  if (night) {
    const r = await tryNight(s.admin, org, turns);
    return { reply: r.reply, silent: false, needsHuman: false, reason: '', nextStep: r.need ? `al abrir, atiende esto: ${r.need}` : '', missing: [], sources: r.sources, byCode: r.byAi ? 'modo noche' : 'modo noche, sin gastar la IA' };
  }
  // En la cuenta de Respi se prueba como atiende sola: dice a quién pasaría el chat.
  const alone = await readAlone(s.admin, org);
  const solo = !!advisorId && alone.advisorId === advisorId;
  const result = (await write(s.admin, org, advisorId, turns, null, '', await productsForAi(s.admin, org), solo)).result;
  if (!solo || !result.needsHuman) return result;
  // Con líneas elegidas, cada una tiene su asesor: el probador no está en ninguna línea.
  const one = alone.lines.length ? null : alone.handoffTo;
  const to = one ? await s.admin.from('profiles').select('full_name').eq('id', one).maybeSingle() : null;
  const notice = isCase(result.caseKey) ? waitMessage(result.caseKey, alone.message, true) : alone.message.trim() || null;
  return { ...result, handoff: to?.data?.full_name ?? 'el asesor de la línea', notice };
}

// ---------- Borradores ----------
export async function latestMessage(db: Client, conversationId: string) {
  const r = await db.from('messages').select('id').eq('conversation_id', conversationId).order('t', { ascending: false }).order('created_at', { ascending: false }).limit(1);
  check(r.error);
  return r.data?.[0]?.id ?? null;
}

/** Lo que Respi no puede leer ni escuchar: según la guía, lo atiende una persona. */
const UNREADABLE = new Set(['ptt', 'audio', 'image', 'video', 'document', 'call_log', 'album']);

export async function readChat(db: Client, conversationId: string) {
  const c = await db.from('conversations').select('id,org_id,line_id,assigned_to,stage,models,products,contacts(display_name,phone,cities,do_not_contact),whatsapp_lines(advisor_id)').eq('id', conversationId).single();
  check(c.error);
  const chat = c.data!;
  const m = await db.from('messages').select('id,from_me,type,body,ack').eq('conversation_id', conversationId).order('t', { ascending: false }).order('created_at', { ascending: false }).limit(40);
  check(m.error);
  const rows = m.data ?? [];
  const turns: Turn[] = rows.filter((x) => !(x.from_me && x.ack === -1)).reverse().map((x) => ({ out: x.from_me, body: x.body || (TYPE_LABEL[x.type] ?? '[adjunto]') }));
  if (!turns.length) throw new AiError('Este chat todavía no tiene mensajes.');
  const name = chat.contacts?.display_name ?? '';
  const customer = {
    name: /\d{5}/.test(name) ? '' : name.split(/\s+/)[0] ?? '', city: chat.contacts?.cities?.[0] ?? '', stage: chat.stage, interest: (chat.models?.length ? chat.models : chat.products ?? []).join(', '),
  };
  const advisor = chat.assigned_to ?? chat.whatsapp_lines?.advisor_id ?? null;
  return { chat, rows, turns, advisor, customer };
}

/** caseKey: el caso de la guía de traspasos, cuando Respi atiende sola y hace falta una persona. */
export interface Drafted { id: string; needsHuman: boolean; reason: string; blocked: boolean; doNotContact: boolean; caseKey?: CaseKey }
/**
 * Redacta y guarda el borrador de un chat. `countdown`: segundos para enviarse solo, o null si espera a una persona.
 * `sendAt` (ms) manda sobre `countdown`. `alone`: Respi atiende el chat sin un asesor detrás.
 * Devuelve null si no guardó nada (llegó otro mensaje u otra persona pidió el borrador).
 */
/** deadline: hora (ms) en que tiene que estar listo el borrador automático; el pulso del puente no espera más. */
export async function draftFor(db: Client, conversationId: string, o: { userId: string | null; instruction: string; countdown: number | null; sendAt?: number; alone?: boolean; respi?: string; deadline?: number }): Promise<Drafted | null> {
  const read = await readChat(db, conversationId);
  const { chat, rows, turns, customer } = read;
  // Sola, Respi escribe con su propio entrenamiento, no con el de quien tenga asignado el chat.
  const advisor = o.alone && o.respi ? o.respi : read.advisor;
  // Si lo último es una foto o un audio sin texto, Respi no puede saber qué dice.
  const unread = rows.slice(0, Math.max(0, rows.findIndex((x) => x.from_me) === -1 ? rows.length : rows.findIndex((x) => x.from_me)));
  // Un sticker, un mensaje eliminado o un saludo automático no necesitan a nadie: Respi sigue con el texto.
  const media = unread.find((x) => !x.body && UNREADABLE.has(x.type));
  const base = { org_id: chat.org_id, conversation_id: conversationId, line_id: chat.line_id, advisor_id: advisor, trigger_message_id: rows[0]!.id, countdown_seconds: o.countdown ?? 300 };
  const blocked = async (reason: string, guidance: object = {}, doNotContact = false, caseKey?: CaseKey): Promise<Drafted> => {
    check((await db.from('ai_drafts').update({ status: 'stale', resolved_at: new Date().toISOString() }).eq('conversation_id', conversationId).in('status', ['pending', 'editing', 'blocked'])).error);
    const r = await db.from('ai_drafts').insert({ ...base, body: '', status: 'blocked', needs_human: true, block_reason: reason, guidance: { ...guidance }, scheduled_send_at: NEVER }).select('id').single();
    check(r.error);
    return { id: r.data!.id, needsHuman: true, reason, blocked: true, doNotContact, ...(caseKey ? { caseKey } : {}) };
  };
  if (chat.contacts?.do_not_contact) { if (o.userId) throw new AiError('Este cliente pidió no ser contactado.'); return blocked('Este cliente pidió no ser contactado.', {}, true); }
  // Una nota de voz, una llamada o un archivo: según la guía, lo atiende una persona.
  if (media) return blocked(`El cliente envió algo que Respi no puede leer (${(TYPE_LABEL[media.type] ?? 'adjunto').replace(/[[\]]/g, '')}).`, { siguiente_mejor_accion: media.type === 'call_log' ? 'Devuélvele la llamada.' : 'Ábrelo en el WhatsApp de la línea. Si me cuentas qué dice con «Pedir consejo», te ayudo a responderle.' }, false, MEDIA_CASE[media.type] ?? 'archivos');
  // Sola, cada línea puede tener su propia clave de Groq: así las consultas se reparten.
  const { result, ...w } = await write(db, chat.org_id, advisor, turns, customer, o.instruction, await productsForAi(db, chat.org_id), o.alone === true, chat.line_id, o.deadline);
  if ((await latestMessage(db, conversationId)) !== rows[0]!.id) { if (o.userId) throw new AiError('Llegó un mensaje nuevo mientras se redactaba. Pide el borrador otra vez.'); return null; }
  const guidance = { siguiente_mejor_accion: result.nextStep, datos_que_faltan: result.missing };
  if (result.silent) return blocked(result.reason, guidance);
  // Solo puede haber un borrador vivo por chat. Uno automático nunca reemplaza al que ya está viendo una persona.
  if (o.userId) check((await db.from('ai_drafts').update({ status: 'discarded', block_reason: 'Reemplazado por otro borrador', resolved_by: o.userId, resolved_at: new Date().toISOString() }).eq('conversation_id', conversationId).in('status', ['pending', 'editing', 'blocked'])).error);
  const r = await db.from('ai_drafts').insert({
    ...base, body: result.reply, needs_human: result.needsHuman, block_reason: result.reason || null, guidance, model: w.model, prompt_version_id: w.versionId, tokens_in: w.tokensIn, tokens_out: w.tokensOut, latency_ms: w.latency,
    scheduled_send_at: result.needsHuman ? NEVER : o.sendAt !== undefined ? new Date(o.sendAt).toISOString() : o.countdown === null ? NEVER : new Date(Date.now() + o.countdown * 1000).toISOString(),
  }).select('id').single();
  if (r.error?.code === '23505') { if (o.userId) throw new AiError('Otra persona acaba de pedir un borrador para este chat.'); return null; }
  check(r.error);
  return { id: r.data!.id, needsHuman: result.needsHuman, reason: result.reason, blocked: false, doNotContact: false, ...(isCase(result.caseKey) ? { caseKey: result.caseKey } : {}) };
}

async function visibleChat(s: Session, conversationId: string) {
  await actor(s);
  const c = await s.mine.from('conversations').select('id').eq('id', conversationId).maybeSingle();
  check(c.error);
  if (!c.data) throw new AiError('No tienes acceso a esta conversación.');
}
/**
 * Pedir, cambiar, enviar o descartar un borrador es atender el chat: lo hace quien lo tiene asignado, cualquiera con acceso
 * a la línea si no tiene dueño o lo atiende Respi, o un administrador. Un supervisor solo lee. Así nadie usa el borrador de otro.
 */
async function mayHandle(s: Session, conversationId: string) {
  const c = await s.mine.from('conversations').select('id,org_id,line_id,assigned_to').eq('id', conversationId).maybeSingle();
  check(c.error);
  if (!c.data) throw new AiError('No tienes acceso a esta conversación.');
  const [manager, admin] = await Promise.all([s.mine.rpc('is_manager'), s.mine.rpc('has_role', { _user_id: s.userId, _role: 'admin' })]);
  check(manager.error ?? admin.error);
  if (admin.data === true) return;
  if (manager.data === true) throw new AiError('Tu rol es de solo lectura: no puedes responder en los chats.');
  const owner = c.data.assigned_to;
  if (!owner || owner === s.userId) return;
  if (owner === (await respiOf(s.admin, c.data.org_id, c.data.line_id))) return;
  throw new AiError('Este chat lo atiende otra persona: solo ella o un administrador puede usar su borrador.');
}
export async function suggest(s: Session, conversationId: string, instruction: string) {
  await actor(s);
  await mayHandle(s, conversationId);
  await draftFor(s.admin, conversationId, { userId: s.userId, instruction, countdown: null });
  return null;
}
/** Consejo para el asesor sobre este chat. No guarda ni envía nada. */
export async function advice(s: Session, conversationId: string, question: string, before: SignedAdvice[], web = false): Promise<SignedAdvice> {
  await visibleChat(s, conversationId);
  const { chat, turns, advisor, customer } = await readChat(s.admin, conversationId);
  // Lo que vuelve del navegador no es de fiar: solo cuenta como dato investigado lo que firmó este servidor.
  const trusted = await Promise.all(before.map(async ({ proof, ...b }): Promise<Advice> => (b.sources.length && proof === (await adviceProof(conversationId, b)) ? b : { ...b, sources: [] })));
  const answer = await (web || RESEARCH.test(question) ? investigate : advise)(s.admin, chat.org_id, advisor, turns, customer, question, trusted, await listProducts(s.admin, chat.org_id));
  return { ...answer, proof: answer.sources.length ? await adviceProof(conversationId, answer) : '' };
}
/** Pausa o reactiva a Respi en un chat. */
export async function setChatAi(s: Session, conversationId: string, on: boolean) {
  await actor(s);
  await mayHandle(s, conversationId);
  check((await s.admin.from('conversations').update({ ai_mode: on ? 'copilot' : 'off' }).eq('id', conversationId)).error);
  if (!on) check((await s.admin.from('ai_drafts').update({ scheduled_send_at: NEVER }).eq('conversation_id', conversationId).eq('status', 'pending')).error);
  return null;
}
const HOLD_MS = 120_000;
/** Alguien está escribiendo: el contador no vence en los próximos dos minutos. */
export async function holdDraft(s: Session, draftId: string) {
  const draft = await handledDraft(s, draftId);
  const until = new Date(Date.now() + HOLD_MS).toISOString();
  check((await s.admin.from('ai_drafts').update({ scheduled_send_at: until }).eq('id', draft.id).eq('status', 'pending').lt('scheduled_send_at', until)).error);
  return null;
}
export async function stopCountdown(s: Session, draftId: string) {
  const draft = await handledDraft(s, draftId);
  check((await s.admin.from('ai_drafts').update({ scheduled_send_at: NEVER }).eq('id', draft.id).eq('status', 'pending')).error);
  return null;
}

async function liveDraft(s: Session, draftId: string) {
  await actor(s);
  const r = await s.mine.from('ai_drafts').select('id,conversation_id,status,body,trigger_message_id,prompt_version_id').eq('id', draftId).maybeSingle();
  check(r.error);
  if (!r.data) throw new AiError('No tienes acceso a este borrador.');
  if (r.data.status !== 'pending') throw new AiError('Este borrador ya fue enviado, descartado o reemplazado.');
  return r.data;
}
/** Un borrador que se va a enviar, descartar, retrasar o detener: además, quien lo usa debe atender el chat. */
async function handledDraft(s: Session, draftId: string) {
  const draft = await liveDraft(s, draftId);
  await mayHandle(s, draft.conversation_id);
  return draft;
}
interface DraftRow { id: string; conversation_id: string; body: string; prompt_version_id: string | null }
async function feedback(db: Client, draft: DraftRow, outcome: string, final: string | null, reason: string | null) {
  const v = draft.prompt_version_id ? await db.from('ai_prompt_versions').select('profile_id').eq('id', draft.prompt_version_id).maybeSingle() : null;
  const r = await db.from('ai_feedback').insert({ draft_id: draft.id, profile_id: v?.data?.profile_id ?? null, outcome, original: draft.body, final, reason });
  if (r.error) console.error(`[ia] No se guardó el aprendizaje: ${r.error.message}`);
}

export async function sendDraft(s: Session, draftId: string, text: string): Promise<SendResult> {
  const draft = await handledDraft(s, draftId);
  if ((await latestMessage(s.admin, draft.conversation_id)) !== draft.trigger_message_id) {
    await expireDrafts(s.admin, draft.conversation_id);
    throw new AiError('La conversación cambió después de este borrador. Pide uno nuevo.');
  }
  const edited = text !== draft.body;
  const status = edited ? 'sent_edited' as const : 'sent' as const;
  // Quien cambie el estado primero es el único que envía.
  const claim = await s.admin.from('ai_drafts').update({ status, final_body: text, resolved_by: s.userId, resolved_at: new Date().toISOString() }).eq('id', draft.id).eq('status', 'pending').select('id');
  check(claim.error);
  if (!claim.data?.length) throw new AiError('Este borrador ya fue enviado, descartado o reemplazado.');
  return deliver(s.admin, s.mine, s.userId, draft, text, status);
}
/** Envía un borrador que ya fue tomado (su estado ya cambió). El id del borrador es el del envío: no puede salir dos veces. */
export async function deliver(db: Client, reader: Client, userId: string | null, draft: DraftRow, text: string, status: 'sent' | 'sent_edited' | 'auto_sent'): Promise<SendResult> {
  let result: SendResult | null = null;
  try {
    result = await sendMessage(db, reader, userId, { conversationId: draft.conversation_id, clientId: draft.id, text }, draft.id);
    return result;
  } finally {
    if (result?.ok) await feedback(db, draft, status === 'sent' ? 'accepted' : status === 'sent_edited' ? 'edited' : 'auto_sent', text, null);
    else if (!(result && 'unknown' in result && result.unknown)) {
      const queued = await db.from('outbound_queue').select('id').eq('client_msg_id', draft.id).maybeSingle();
      // Si nunca entró a la cola (envíos apagados, límite…), el borrador vuelve a quedar disponible.
      if (!queued.error) await db.from('ai_drafts').update(queued.data ? { status: 'failed' } : { status: 'pending', final_body: null, resolved_by: null, resolved_at: null }).eq('id', draft.id).eq('status', status);
    }
  }
}

export async function discardDraft(s: Session, draftId: string, reason: string) {
  await actor(s);
  // El aviso de «Respi no contesta» también se puede quitar: no tiene texto que aprender.
  const notice = await s.mine.from('ai_drafts').select('id,conversation_id').eq('id', draftId).eq('status', 'blocked').maybeSingle();
  check(notice.error);
  if (notice.data) await mayHandle(s, notice.data.conversation_id);
  if (notice.data) { check((await s.admin.from('ai_drafts').update({ status: 'discarded', resolved_by: s.userId, resolved_at: new Date().toISOString() }).eq('id', draftId).eq('status', 'blocked')).error); return null; }
  const draft = await handledDraft(s, draftId);
  const r = await s.admin.from('ai_drafts').update({ status: 'discarded', resolved_by: s.userId, resolved_at: new Date().toISOString() }).eq('id', draft.id).eq('status', 'pending').select('id');
  check(r.error);
  if (r.data?.length) await feedback(s.admin, draft, 'discarded', null, reason || null);
  return null;
}

/** Un mensaje nuevo, del cliente o del asesor, deja viejo el borrador. Nunca frena la recepción ni el envío. */
export async function expireDrafts(db: Client, conversationId: string) {
  try {
    const latest = await latestMessage(db, conversationId);
    if (latest) check((await db.from('ai_drafts').update({ status: 'stale', resolved_at: new Date().toISOString() }).eq('conversation_id', conversationId).in('status', ['pending', 'editing', 'blocked']).neq('trigger_message_id', latest)).error);
  } catch (error) {
    console.error(`[ia] No se pudo vencer el borrador: ${error instanceof Error ? error.message : 'error'}`);
  }
}
