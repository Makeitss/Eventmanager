// «Respi atiende solo». Solo servidor. En los chats de la cuenta de Respi responde sin esperar a nadie y,
// cuando no puede resolver algo, le pasa el chat a una persona: nunca envía lo que no tiene respaldo.
import type { Json } from '@/integrations/supabase/types';
import { ALONE_DEFAULT, aloneInput, type AloneSettings } from './ai';
import { AiError } from './ai-providers.server';
import { handOverBySystem } from './commerce.server';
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
export async function loadAlone(db: Client, org: string): Promise<(AloneSettings & { advisorId: string; handoffTo: string }) | null> {
  const a = await readAlone(db, org);
  return a.enabled && a.advisorId && a.handoffTo ? { ...a, advisorId: a.advisorId, handoffTo: a.handoffTo } : null;
}

export async function saveAlone(s: Session, org: string, input: AloneSettings) {
  if (input.enabled) {
    const people = await s.admin.from('profiles').select('id').eq('org_id', org).eq('active', true).in('id', [input.advisorId!, input.handoffTo!]);
    check(people.error);
    if ((people.data ?? []).length !== 2) throw new AiError('Las dos personas deben estar activas en el equipo.');
  }
  const r = await s.admin.from('org_settings').select('ai').eq('org_id', org).single();
  check(r.error);
  check((await s.admin.from('org_settings').update({ ai: { ...object(r.data!.ai), alone: { ...input } } }).eq('org_id', org)).error);
  if (input.enabled) {
    // Quien recibe los chats tiene que ver las líneas de Respi para poder escribir en ellas.
    const [owned, member] = await Promise.all([
      s.admin.from('whatsapp_lines').select('id').eq('org_id', org).eq('advisor_id', input.advisorId!).is('deleted_at', null),
      s.admin.from('line_members').select('line_id').eq('user_id', input.advisorId!),
    ]);
    check(owned.error ?? member.error);
    const lines = { data: [...new Set([...(owned.data ?? []).map((l) => l.id), ...(member.data ?? []).map((m) => m.line_id)])].map((id) => ({ id })) };
    if (lines.data.length) check((await s.admin.from('line_members').upsert(lines.data.map((l) => ({ line_id: l.id, user_id: input.handoffTo! })), { onConflict: 'line_id,user_id' })).error);
  }
  const a = await s.admin.from('audit_log').insert({ org_id: org, user_id: s.userId, action: input.enabled ? 'ai_alone_on' : 'ai_alone_off', entity: 'ai', entity_id: org, meta: { advisor: input.advisorId, handoff: input.handoffTo, min: input.minSeconds, max: input.maxSeconds } });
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
type On = AloneSettings & { advisorId: string; handoffTo: string };
/** Lo que necesita la persona que recibe el chat. Viaja en el borrador del aviso hasta que sale. */
export interface Pending { motivo: string; borrador: string; consejo?: string }
export const pendingOf = (guidance: Json | null): Pending | null => { const p = object(guidance ?? undefined)['traspaso']; const o = object(p as Json); return typeof o['motivo'] === 'string' ? { motivo: o['motivo'], borrador: typeof o['borrador'] === 'string' ? o['borrador'] : '', ...(typeof o['consejo'] === 'string' ? { consejo: o['consejo'] } : {}) } : null; };

/**
 * Respi decidió pasar el chat. Para que parezca una persona, el aviso al cliente sale con la misma demora que una respuesta:
 * el borrador se convierte en ese aviso y el traspaso se hace cuando sale (sendDue). Sin aviso, pasa enseguida.
 */
export async function planHandOff(db: Client, chat: Chat, a: On, draftId: string, reason: string, sendAt: number) {
  const d = await db.from('ai_drafts').select('body,guidance').eq('id', draftId).single();
  check(d.error);
  const tip = object(d.data!.guidance ?? undefined)['siguiente_mejor_accion'];
  const pending: Pending = { motivo: reason, borrador: d.data!.body ?? '', ...(typeof tip === 'string' && tip ? { consejo: tip } : {}) };
  if (!a.message) return handOff(db, chat, a, pending);
  check((await db.from('ai_drafts').update({ status: 'pending', body: a.message, needs_human: false, block_reason: null, guidance: { traspaso: { ...pending } }, scheduled_send_at: new Date(sendAt).toISOString() }).eq('id', draftId).in('status', ['pending', 'blocked'])).error);
  return null;
}

/** Le pasa el chat a la persona elegida, con una nota que dice por qué, y le deja el borrador de Respi para que lo use o lo cambie. */
export async function handOff(db: Client, chat: Chat, a: On, p: Pending) {
  const name = await handOverBySystem(db, chat, chat.assigned_to, a.handoffTo, a.advisorId, `Respi no pudo resolverlo solo. ${p.motivo}`.trim());
  if (!p.borrador) return name;
  const latest = await db.from('messages').select('id').eq('conversation_id', chat.id).order('t', { ascending: false }).order('created_at', { ascending: false }).limit(1);
  check(latest.error);
  if (!latest.data?.[0]) return name;
  const row = { advisor_id: a.handoffTo, body: p.borrador, needs_human: true, block_reason: p.motivo, guidance: p.consejo ? { siguiente_mejor_accion: p.consejo } : {}, scheduled_send_at: '9999-12-31T00:00:00Z' };
  // Si el borrador de Respi sigue siendo el del último mensaje, se le entrega ese mismo.
  const same = await db.from('ai_drafts').update({ ...row, status: 'pending', resolved_at: null }).eq('conversation_id', chat.id).eq('trigger_message_id', latest.data[0].id).in('status', ['pending', 'blocked']).select('id');
  check(same.error);
  if (same.data?.length) return name;
  check((await db.from('ai_drafts').update({ status: 'stale', resolved_at: new Date().toISOString() }).eq('conversation_id', chat.id).in('status', ['pending', 'editing', 'blocked'])).error);
  const r = await db.from('ai_drafts').insert({ org_id: chat.org_id, conversation_id: chat.id, line_id: chat.line_id, advisor_id: a.handoffTo, trigger_message_id: latest.data[0].id, body: p.borrador, needs_human: true, block_reason: p.motivo, guidance: p.consejo ? { siguiente_mejor_accion: p.consejo } : {}, scheduled_send_at: '9999-12-31T00:00:00Z', countdown_seconds: 300 });
  if (r.error && r.error.code !== '23505') check(r.error);
  return name;
}
