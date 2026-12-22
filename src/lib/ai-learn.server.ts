// Respi aprende de las conversaciones reales. Solo servidor.
// Cada hora, como mucho, convierte en ejemplos («así responde bien este negocio») lo que hizo bien el equipo:
// las correcciones que un asesor le hizo a un borrador de Respi y lo que respondieron las personas en chats que
// terminaron en venta, visita o financiación. Los ejemplos se guardan en ai_examples del perfil que los usa, con su
// conversación de origen (borrar al cliente los borra), y se ven en Entrenamiento, donde el administrador puede quitarlos.
// Los ejemplos solo enseñan estilo y forma de vender: nunca respaldan una promesa ni un precio (no entran en backing).
import type { Json } from '@/integrations/supabase/types';
import { redact } from './ai';
import { loadAlone } from './ai-alone.server';
import { findProfile } from './ai-writer.server';
import { DENIES } from './inventory';
import { CUSTOMERS_ONLY } from './monitor';
import type { Session } from './ai.server';

type Client = Session['admin'];

const HOUR = 3600_000;
/** Lo aprendido que se conserva por perfil: los más nuevos. */
export const MAX_LEARNED = 150;
/** Por vuelta: no carga la base ni el pulso del puente. */
const CHATS = 25, PER_CHAT = 3;
/** Chats que terminaron bien: lo que hizo el equipo ahí vale la pena imitar. */
export const GOOD_STAGES = ['Venta cerrada', 'Visita agendada', 'En financiación'];
const NOTE = { edited: 'Aprendido: corrección del asesor', won: 'Aprendido: chat que terminó bien' } as const;

const check = (error: { message: string } | null) => { if (error) throw new Error(error.message); };
const object = (v: Json | undefined) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Un ejemplo solo vale si se puede imitar sin riesgo: ni muy corto ni muy largo, sin datos personales,
 * sin cuentas o números largos, sin «no hay», sin enlaces y sin el nombre del cliente.
 */
export function usable(customer: string, reply: string, name = ''): { customer: string; reply: string } | null {
  const strip = (s: string) => {
    let t = redact(s).replace(/\s+/g, ' ').trim();
    const first = name.trim().split(/\s+/)[0] ?? '';
    if (first.length >= 3 && !/\d/.test(first)) t = t.replace(new RegExp(`(?<![\\p{L}])${first.replace(/[^\p{L}]/gu, '.')}(?![\\p{L}])`, 'giu'), '').replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
    return t;
  };
  const c = strip(customer), r = strip(reply);
  if (c.length < 4 || c.length > 500 || r.length < 15 || r.length > 600) return null;
  if (/\[(?:correo|número)\]|https?:\/\/|www\.|\d{6,}/i.test(`${c} ${r}`)) return null;
  if (DENIES.test(r)) return null; // Respi nunca dice que no hay: no lo aprende.
  if (/\b(?:nequi|daviplata|bancolombia|cuenta (?:de )?(?:ahorros|corriente)|llave)\b/i.test(r)) return null; // Datos de pago: los da una persona.
  return { customer: c, reply: r };
}

interface Pair { customer: string; reply: string; conversation: string; note: string }

/** Lo que el cliente escribió justo antes de cada respuesta de una persona. */
export function pairsOf(rows: { from_me: boolean; type: string; body: string | null; sender_user_id: string | null; draft_id: string | null }[], respi: string | null, limit = PER_CHAT) {
  const out: { customer: string; reply: string }[] = [];
  let asked: string[] = [];
  for (const m of rows) {
    if (m.type !== 'chat' || !m.body?.trim()) { if (!m.from_me) asked = []; continue; }
    if (!m.from_me) { asked.push(m.body); continue; }
    // Solo lo que escribió una persona: ni Respi, ni un borrador sin tocar, ni lo enviado desde el teléfono sin saber quién.
    if (asked.length && m.sender_user_id && m.sender_user_id !== respi && !m.draft_id) out.push({ customer: asked.slice(-3).join('\n'), reply: m.body });
    asked = [];
  }
  return out.slice(-limit);
}

/** Aprende de lo nuevo. Devuelve cuántos ejemplos guardó. Nunca falla hacia afuera: aprender no puede frenar a Respi. */
export async function learn(db: Client, org: string, now = Date.now()): Promise<number> {
  try {
    const settings = await db.from('org_settings').select('ai').eq('org_id', org).maybeSingle();
    check(settings.error);
    const ai = object(settings.data?.ai as Json);
    const last = typeof ai['learned_at'] === 'string' ? Date.parse(ai['learned_at']) : 0;
    if (now - last < HOUR) return 0;
    // Primero se marca la hora: si otra vuelta llega a la vez, no repite el trabajo.
    check((await db.from('org_settings').update({ ai: { ...ai, learned_at: new Date(now).toISOString() } }).eq('org_id', org)).error);
    const since = new Date(Math.max(last, now - 14 * 24 * HOUR)).toISOString();

    // Aprende el perfil que atiende: la cuenta de Respi si atiende sola, si no el General.
    const alone = await loadAlone(db, org);
    const profile = await findProfile(db, org, alone?.advisorId ?? null) ?? await findProfile(db, org, null);
    if (!profile) return 0;
    const respi = alone?.advisorId ?? null;

    const pairs: Pair[] = [];
    // 1. Correcciones: el asesor cambió lo que propuso Respi antes de enviarlo.
    const edited = await db.from('ai_feedback').select('final,original,ai_drafts!inner(org_id,conversation_id,trigger_message_id)').eq('ai_drafts.org_id', org).eq('outcome', 'edited').gte('created_at', since).order('created_at', { ascending: false }).limit(40);
    check(edited.error);
    const triggers = (edited.data ?? []).map((f) => f.ai_drafts?.trigger_message_id).filter((x): x is string => !!x);
    const asked = triggers.length ? await db.from('messages').select('id,body,org_id').in('id', triggers).eq('org_id', org) : { data: [], error: null };
    check(asked.error);
    for (const f of edited.data ?? []) {
      const m = (asked.data ?? []).find((x) => x.id === f.ai_drafts?.trigger_message_id);
      if (!m?.body || !f.final || plain(f.final) === plain(f.original ?? '')) continue;
      pairs.push({ customer: m.body, reply: f.final, conversation: f.ai_drafts!.conversation_id, note: NOTE.edited });
    }
    // 2. Chats que terminaron bien: lo que respondió la persona del equipo.
    const won = await db.from('conversations').select('id').eq('org_id', org).or(CUSTOMERS_ONLY).in('stage', GOOD_STAGES).gte('updated_at', since).order('updated_at', { ascending: false }).limit(CHATS);
    check(won.error);
    for (const chat of won.data ?? []) {
      const rows = await db.from('messages').select('from_me,type,body,sender_user_id,draft_id').eq('conversation_id', chat.id).order('t').limit(80);
      check(rows.error);
      for (const p of pairsOf(rows.data ?? [], respi)) pairs.push({ ...p, conversation: chat.id, note: NOTE.won });
    }
    if (!pairs.length) return 0;

    const names = await db.from('conversations').select('id,contacts(display_name)').in('id', [...new Set(pairs.map((p) => p.conversation))]);
    check(names.error);
    const known = await db.from('ai_examples').select('customer_message,ideal_reply').eq('profile_id', profile.id).limit(1000);
    check(known.error);
    const seen = new Set((known.data ?? []).map((e) => plain(e.ideal_reply)));
    const rows = pairs.flatMap((p) => {
      const name = names.data?.find((c) => c.id === p.conversation)?.contacts?.display_name ?? '';
      const ok = usable(p.customer, p.reply, name);
      if (!ok || seen.has(plain(ok.reply))) return [];
      seen.add(plain(ok.reply));
      return [{ org_id: org, profile_id: profile.id, customer_message: ok.customer, ideal_reply: ok.reply, notes: p.note, source_conversation_id: p.conversation }];
    });
    if (rows.length) check((await db.from('ai_examples').insert(rows)).error);

    // Solo se guardan los más nuevos de lo aprendido; lo que escribió el administrador nunca se toca.
    const learned = await db.from('ai_examples').select('id').eq('profile_id', profile.id).like('notes', 'Aprendido:%').order('created_at', { ascending: false }).range(MAX_LEARNED, MAX_LEARNED + 199);
    check(learned.error);
    if (learned.data?.length) check((await db.from('ai_examples').delete().in('id', learned.data.map((x) => x.id))).error);
    return rows.length;
  } catch (error) {
    console.error(`[ia] No se pudo aprender de las conversaciones: ${error instanceof Error ? error.message : 'error'}`);
    return 0;
  }
}
