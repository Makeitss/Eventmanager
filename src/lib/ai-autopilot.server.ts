// Borradores al llegar un mensaje y envío al vencer el contador. Solo servidor.
// El puente da el pulso (evento ai_tick): sin puente tampoco se podría enviar, así que no hace falta otro reloj.
import { deliver, expireDrafts, draftFor, latestMessage, NEVER } from './ai.server';
import { pausedLines } from './admin.server';
import { figures } from './ai';
import { AiError } from './ai-providers.server';
import { findProfile } from './ai-writer.server';
import { inBusinessHours } from './analysis/rules';
import { loadConfig, type IngestLine } from './ingest.server';
import { canQuote } from './inventory';
import { listProducts } from './inventory.server';
import type { Session } from './ai.server';

type Client = Session['admin'];
const SETTLE = 5; // Segundos de espera por si el cliente sigue escribiendo.
const RECENT = 30 * 60; // Los chats viejos no reciben borradores al encender la IA.
const LATE = 15 * 60_000; // Un envío que se atrasó tanto ya no sale solo.
const MAX_IN_A_ROW = 3; // Después de esto debe entrar una persona: Respi no es un chat automático.
function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function tick(db: Client, line: IngestLine, now = Date.now()): Promise<{ more: boolean }> {
  if ((await pausedLines(db, line.org_id)).includes(line.id)) return { more: false }; // Respi en pausa en esta línea.
  const [settings, general] = await Promise.all([
    db.from('org_settings').select('global_auto_send_enabled,global_send_kill_switch').eq('org_id', line.org_id).maybeSingle(),
    findProfile(db, line.org_id, null),
  ]);
  check(settings.error);
  const auto = settings.data?.global_auto_send_enabled === true && !settings.data.global_send_kill_switch && general?.auto_send_enabled === true && general.enabled !== false;
  if (auto) await sendDue(db, line, now);
  if (general?.enabled === false) return { more: false };
  return draftWaiting(db, line, auto ? general!.countdown_seconds : null, general?.auto_send_business_hours_only === true, now);
}

/** Envía lo que venció. Se vuelve a comprobar todo: entre el borrador y el envío pueden pasar varios minutos. */
async function sendDue(db: Client, line: IngestLine, now: number) {
  const due = await db.from('ai_drafts').select('id,conversation_id,body,trigger_message_id,prompt_version_id,scheduled_send_at,needs_human').eq('line_id', line.id).eq('status', 'pending').lte('scheduled_send_at', new Date(now).toISOString()).order('scheduled_send_at').limit(5);
  check(due.error);
  for (const draft of due.data ?? []) {
    const hold = async () => check((await db.from('ai_drafts').update({ scheduled_send_at: NEVER }).eq('id', draft.id).eq('status', 'pending')).error);
    const [chat, recent, line_] = await Promise.all([
      db.from('conversations').select('ai_mode').eq('id', draft.conversation_id).single(),
      db.from('messages').select('from_me,source').eq('conversation_id', draft.conversation_id).order('t', { ascending: false }).limit(40),
      db.from('whatsapp_lines').select('status,send_enabled').eq('id', line.id).single(),
    ]);
    check(chat.error ?? recent.error ?? line_.error);
    if ((await latestMessage(db, draft.conversation_id)) !== draft.trigger_message_id) { await expireDrafts(db, draft.conversation_id); continue; }
    const mine = (recent.data ?? []).filter((m) => m.from_me);
    const streak = mine.findIndex((m) => m.source !== 'ai_auto_sent');
    const late = now - Date.parse(draft.scheduled_send_at) > LATE;
    if (draft.needs_human || chat.data!.ai_mode === 'off' || late || (streak === -1 ? mine.length : streak) >= MAX_IN_A_ROW) { await hold(); continue; }
    // El precio pudo cambiar en el inventario mientras corría el contador.
    const said = [...figures(draft.body)];
    if (said.length) { const prices = new Set((await listProducts(db, line.org_id)).filter(canQuote).map((p) => String(p.price))); if (said.some((f) => !prices.has(f))) { await hold(); continue; } }
    if (line_.data!.status !== 'online' || !line_.data!.send_enabled) continue; // Se intenta en el próximo pulso.
    // El contador pudo alargarse porque alguien empezó a escribir: se toma solo si sigue vencido.
    const claim = await db.from('ai_drafts').update({ status: 'auto_sent', final_body: draft.body, resolved_at: new Date(now).toISOString() }).eq('id', draft.id).eq('status', 'pending').lte('scheduled_send_at', new Date(now).toISOString()).select('id');
    check(claim.error);
    if (!claim.data?.length) continue;
    const r = await deliver(db, db, null, draft, draft.body, 'auto_sent');
    if (!r.ok) console.error(`[ia] El envío automático no salió: ${'unknown' in r && r.unknown ? 'sin confirmación' : 'rechazado'}`);
  }
}

async function draftWaiting(db: Client, line: IngestLine, countdown: number | null, businessOnly: boolean, now: number) {
  const iso = (secondsAgo: number) => new Date(now - secondsAgo * 1000).toISOString();
  const chats = await db.from('conversations').select('id').eq('line_id', line.id).eq('waiting', true).eq('last_from_me', false).neq('ai_mode', 'off').gte('last_t', iso(RECENT)).lte('last_t', iso(SETTLE)).order('last_t').limit(20);
  check(chats.error);
  const wait = countdown !== null && businessOnly && !inBusinessHours(Math.floor(now / 1000), await loadConfig(db, line.org_id)) ? null : countdown;
  let written = false;
  for (const { id } of chats.data ?? []) {
    const latest = await latestMessage(db, id);
    const seen = latest ? await db.from('ai_drafts').select('id').eq('conversation_id', id).eq('trigger_message_id', latest).limit(1) : null;
    check(seen?.error ?? null);
    if (!latest || seen!.data?.length) continue;
    if (written) return { more: true }; // Uno por pulso: el puente pide el siguiente enseguida.
    try {
      await draftFor(db, id, { userId: null, instruction: '', countdown: wait });
      written = true;
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      console.error(`[ia] Sin borrador automático: ${error.message}`);
      return { more: false }; // Se reintenta en el próximo pulso.
    }
  }
  return { more: false };
}
