// Borradores al llegar un mensaje y envío al vencer el contador. Solo servidor.
// El puente da el pulso (evento ai_tick): sin puente tampoco se podría enviar, así que no hace falta otro reloj.
import { deliver, expireDrafts, draftFor, latestMessage, NEVER } from './ai.server';
import { pausedLines } from './admin.server';
import { figures } from './ai';
import { AiError } from './ai-providers.server';
import { findProfile } from './ai-writer.server';
import { handOff, handoffFor, loadAlone, pendingOf, planHandOff, sendTime } from './ai-alone.server';
import { takeForRespi } from './commerce.server';
import { learn } from './ai-learn.server';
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
/** Borrador atrasado que se vuelve a redactar. */
const REDRAFT = 'Atrasado: se redacta de nuevo';
const MAX_ALONE = 30; // Sola, Respi conversa; tantas respuestas seguidas sin una persona suelen ser otro bot o un error.
type Alone = NonNullable<Awaited<ReturnType<typeof loadAlone>>>;
function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function tick(db: Client, line: IngestLine, now = Date.now()): Promise<{ more: boolean }> {
  if ((await pausedLines(db, line.org_id)).includes(line.id)) return { more: false }; // Respi en pausa en esta línea.
  const [settings, general, alone, owner] = await Promise.all([
    db.from('org_settings').select('global_auto_send_enabled,global_send_kill_switch').eq('org_id', line.org_id).maybeSingle(),
    findProfile(db, line.org_id, null),
    loadAlone(db, line.org_id),
    db.from('whatsapp_lines').select('advisor_id,line_members(user_id)').eq('id', line.id).single(),
  ]);
  check(settings.error ?? owner.error);
  const usable = !settings.data?.global_send_kill_switch && general?.enabled !== false;
  const auto = usable && settings.data?.global_auto_send_enabled === true && general?.auto_send_enabled === true;
  // «Respi atiende solo» no depende del contador general: vale para los chats de la cuenta de Respi.
  const solo = usable ? alone : null;
  // A quién pasa Respi los chats de esta línea; null si Respi no atiende en ella.
  const handoffTo = solo ? handoffFor(solo, { id: line.id, advisor_id: owner.data!.advisor_id, members: (owner.data!.line_members ?? []).map((m) => m.user_id) }) : null;
  const ctx: Ctx = { line, lineAdvisor: owner.data!.advisor_id, respiLine: !!handoffTo, handoffTo, auto, solo };
  if (auto || solo) await sendDue(db, ctx, now);
  // Una vez por hora, Respi aprende de lo que el equipo hizo bien (ai-learn.server.ts). Nunca frena el pulso.
  if (auto || solo) await learn(db, line.org_id, now);
  if (general?.enabled === false) return { more: false };
  return draftWaiting(db, ctx, auto ? general!.countdown_seconds : null, general?.auto_send_business_hours_only === true, now);
}
export interface Ctx { line: IngestLine; lineAdvisor: string | null; respiLine: boolean; handoffTo: string | null; auto: boolean; solo: Alone | null }
/**
 * En una línea de Respi, el chat es suyo si está a su nombre, sin asignar, o del dueño de la línea cuando el dueño no es
 * quien recibe los chats. Si se le pasó al asesor de la línea u otra persona lo tomó, Respi vuelve a ser su copiloto.
 */
export const isAlone = (ctx: Ctx, assignedTo: string | null): ctx is Ctx & { solo: Alone; handoffTo: string } => !!ctx.solo && ctx.respiLine && !!ctx.handoffTo
  // Con líneas elegidas, los chats nacen a nombre de Respi: lo que tenga otra persona, aunque sea el dueño, ya es suyo.
  && (assignedTo === ctx.solo.advisorId || assignedTo === null || (!ctx.solo.lines.length && assignedTo === ctx.lineAdvisor && ctx.lineAdvisor !== ctx.handoffTo));

/** Envía lo que venció. Se vuelve a comprobar todo: entre el borrador y el envío pueden pasar varios minutos. */
async function sendDue(db: Client, ctx: Ctx, now: number) {
  const { line } = ctx;
  const due = await db.from('ai_drafts').select('id,conversation_id,body,trigger_message_id,prompt_version_id,scheduled_send_at,needs_human,guidance').eq('line_id', line.id).eq('status', 'pending').lte('scheduled_send_at', new Date(now).toISOString()).order('scheduled_send_at').limit(5);
  check(due.error);
  for (const draft of due.data ?? []) {
    const hold = async () => check((await db.from('ai_drafts').update({ scheduled_send_at: NEVER }).eq('id', draft.id).eq('status', 'pending')).error);
    const [chat, recent, line_] = await Promise.all([
      db.from('conversations').select('id,org_id,line_id,contact_id,assigned_to,ai_mode,last_t').eq('id', draft.conversation_id).single(),
      db.from('messages').select('from_me,source').eq('conversation_id', draft.conversation_id).order('t', { ascending: false }).limit(40),
      db.from('whatsapp_lines').select('status,send_enabled').eq('id', line.id).single(),
    ]);
    check(chat.error ?? recent.error ?? line_.error);
    if ((await latestMessage(db, draft.conversation_id)) !== draft.trigger_message_id) { await expireDrafts(db, draft.conversation_id); continue; }
    const mine = (recent.data ?? []).filter((m) => m.from_me);
    const streak = mine.findIndex((m) => m.source !== 'ai_auto_sent');
    const late = now - Date.parse(draft.scheduled_send_at) > LATE;
    const alone = isAlone(ctx, chat.data!.assigned_to);
    if (!alone && !ctx.auto) { await hold(); continue; }
    // Sola, lo que no puede salir no espera a nadie: pasa a la persona elegida.
    const handing = pendingOf(draft.guidance);
    const stop = async (reason: string) => { await hold(); if (alone) await handOff(db, chat.data!, ctx.solo!, handing?.para ?? ctx.handoffTo!, handing ?? { borrador: draft.body, motivo: reason, caso: 'sistema' }); };
    if (draft.needs_human || chat.data!.ai_mode === 'off') { await hold(); continue; }
    // Atrasada (por ejemplo, el puente estuvo caído): Respi la vuelve a redactar mientras el chat sea reciente.
    if (late && alone && !handing && now - Date.parse(chat.data!.last_t ?? draft.scheduled_send_at) < (RECENT - 120) * 1000) {
      check((await db.from('ai_drafts').update({ status: 'stale', block_reason: REDRAFT, resolved_at: new Date(now).toISOString() }).eq('id', draft.id).eq('status', 'pending')).error);
      continue;
    }
    if (late) { await stop('La respuesta se atrasó más de 15 minutos.'); continue; }
    if ((streak === -1 ? mine.length : streak) >= (alone ? MAX_ALONE : MAX_IN_A_ROW)) { await stop(`Ya respondió ${MAX_ALONE} veces seguidas sin una persona.`); continue; }
    // El precio pudo cambiar en el inventario mientras corría el contador.
    // Solo los precios ($): «5.000 mAh» no es un precio.
    const said = [...figures((draft.body.match(/\$\s?\d[\d.,']*/g) ?? []).join(' '))];
    if (said.length) { const prices = new Set((await listProducts(db, line.org_id)).filter(canQuote).map((p) => String(p.price))); if (said.some((f) => !prices.has(f))) { await stop('El precio cambió en el inventario.'); continue; } }
    if (line_.data!.status !== 'online' || !line_.data!.send_enabled) continue; // Se intenta en el próximo pulso.
    // El contador pudo alargarse porque alguien empezó a escribir: se toma solo si sigue vencido.
    const claim = await db.from('ai_drafts').update({ status: 'auto_sent', final_body: draft.body, resolved_at: new Date(now).toISOString() }).eq('id', draft.id).eq('status', 'pending').lte('scheduled_send_at', new Date(now).toISOString()).select('id');
    check(claim.error);
    if (!claim.data?.length) continue;
    const r = await deliver(db, db, null, draft, draft.body, 'auto_sent');
    if (!r.ok) console.error(`[ia] El envío automático no salió: ${'unknown' in r && r.unknown ? 'sin confirmación' : 'rechazado'}`);
    // Era el aviso de traspaso: ahora el chat pasa a la persona elegida, salga o no el aviso.
    if (handing && alone && (r.ok || ('unknown' in r && r.unknown))) await handOff(db, chat.data!, ctx.solo!, handing.para ?? ctx.handoffTo!, handing);
    else if (handing && alone) await stop(handing.motivo);
  }
}

async function draftWaiting(db: Client, ctx: Ctx, countdown: number | null, businessOnly: boolean, now: number) {
  const { line } = ctx;
  const iso = (secondsAgo: number) => new Date(now - secondsAgo * 1000).toISOString();
  const chats = await db.from('conversations').select('id,org_id,line_id,contact_id,assigned_to,last_t').eq('line_id', line.id).is('hidden_at', null).eq('waiting', true).eq('last_from_me', false).neq('ai_mode', 'off').gte('last_t', iso(RECENT)).lte('last_t', iso(SETTLE)).order('last_t').limit(20);
  check(chats.error);
  const wait = countdown !== null && businessOnly && !inBusinessHours(Math.floor(now / 1000), await loadConfig(db, line.org_id)) ? null : countdown;
  let written = false;
  for (const chat of chats.data ?? []) {
    const { id } = chat;
    const latest = await latestMessage(db, id);
    const seen = latest ? await db.from('ai_drafts').select('id').eq('conversation_id', id).eq('trigger_message_id', latest).or(`block_reason.is.null,block_reason.neq."${REDRAFT}"`).limit(1) : null;
    check(seen?.error ?? null);
    if (!latest || seen!.data?.length) continue;
    if (written) return { more: true }; // Uno por pulso: el puente pide el siguiente enseguida.
    try {
      if (isAlone(ctx, chat.assigned_to)) {
        // Queda a nombre de Respi: sale en su pestaña y no en «Mías» del asesor de la línea.
        if (chat.assigned_to !== ctx.solo.advisorId) { await takeForRespi(db, id, ctx.solo.advisorId, chat.assigned_to); chat.assigned_to = ctx.solo.advisorId; }
        const at = sendTime(ctx.solo, Date.parse(chat.last_t!), Date.now());
        const d = await draftFor(db, id, { userId: null, instruction: '', countdown: null, sendAt: at, alone: true, respi: ctx.solo.advisorId });
        if (d && d.needsHuman && !d.doNotContact) await planHandOff(db, chat, ctx.solo, ctx.handoffTo, d.id, d.reason || 'Hace falta una persona.', at, d.caseKey ?? 'sistema');
      } else await draftFor(db, id, { userId: null, instruction: '', countdown: wait });
      written = true;
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      console.error(`[ia] Sin borrador automático: ${error.message}`);
      // Sola, si la IA sigue sin responder y el cliente ya esperó demasiado, el chat pasa a una persona.
      if (isAlone(ctx, chat.assigned_to) && now - Date.parse(chat.last_t!) > LATE) await handOff(db, chat, ctx.solo, ctx.handoffTo, { motivo: 'Respi no pudo responder a tiempo porque la IA no está disponible.', borrador: '', caso: 'sistema' });
      return { more: false }; // Se reintenta en el próximo pulso.
    }
  }
  return { more: false };
}
