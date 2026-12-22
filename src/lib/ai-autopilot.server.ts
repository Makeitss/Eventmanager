// Borradores al llegar un mensaje y envío al vencer el contador. Solo servidor.
// El puente da el pulso (evento ai_tick): sin puente tampoco se podría enviar, así que no hace falta otro reloj.
import { deliver, expireDrafts, draftFor, latestMessage, NEVER } from './ai.server';
import { pausedLines } from './admin.server';
import { figures } from './ai';
import { AiError } from './ai-providers.server';
import { findProfile } from './ai-writer.server';
import { handOff, handoffFor, loadAlone, pendingOf, planHandOff, sendTime } from './ai-alone.server';
import { isNightDraft, nightDrafts, nightNow, readMode, REDRAFT } from './ai-night.server';
import { takeForRespi } from './commerce.server';
import { learn } from './ai-learn.server';
import { reviewPending } from './monitor.server';
import { inBusinessHours } from './analysis/rules';
import { loadConfig, type IngestLine } from './ingest.server';
import { canQuote } from './inventory';
import { listProducts } from './inventory.server';
import type { Session } from './ai.server';

type Client = Session['admin'];
const SETTLE = 5; // Segundos de espera por si el cliente sigue escribiendo.
const RECENT = 30 * 60; // Los chats viejos no reciben borradores al encender la IA.
/** Sola, Respi es la única que atiende: un chat que quedó sin respuesta se contesta aunque hayan pasado horas. */
const RECENT_ALONE = 12 * 3600;
/** Un chat de Respi con borrador que no salió en este tiempo está atascado: pasa a una persona. */
const STUCK = 6 * 60_000;
/** Si la IA sigue sin responder y el código tampoco sabe qué contestar, el cliente no espera más que esto: pasa a una persona. */
const GIVE_UP = 4 * 60_000;
const LATE = 15 * 60_000; // Un envío que se atrasó tanto ya no sale solo.
/**
 * El puente espera la respuesta de cada pulso hasta 120 s y después corta: lo que no terminó se pierde y el siguiente pulso
 * vuelve a empezar con el mismo chat, que así nunca recibe respuesta. Todo el pulso tiene que terminar mucho antes.
 */
export const PULSE_BUDGET = 85_000;
/** Para empezar un borrador hace falta tiempo para la respuesta y su segunda lectura; si no alcanza, sigue en el próximo pulso. */
const DRAFT_NEEDS = 35_000;
/** Un chat que falló se deja a un lado un rato para que no frene a los demás de la línea. */
const COOL_DOWN = 20_000;
const failed = new Map<string, number>();
const tries = new Map<string, number>();
export const coolingDown = (key: string, now: number) => { const at = failed.get(key); return at !== undefined && now - at < COOL_DOWN; };
const MAX_IN_A_ROW = 3; // Después de esto debe entrar una persona: Respi no es un chat automático.
const MAX_ALONE = 30; // Sola, Respi conversa; tantas respuestas seguidas sin una persona suelen ser otro bot o un error.
type Alone = NonNullable<Awaited<ReturnType<typeof loadAlone>>>;
function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function tick(db: Client, line: IngestLine, now = Date.now()): Promise<{ more: boolean }> {
  // Revisar chats no es contestarlos: funciona aunque Respi esté apagada o en pausa.
  const quiet = async () => { await reviewPending(db, line, now + PULSE_BUDGET, now); return { more: false }; };
  if ((await pausedLines(db, line.org_id)).includes(line.id)) return quiet(); // Respi en pausa en esta línea.
  const mode = await readMode(db, line.org_id);
  if (mode.off) return quiet(); // Respi apagada: los mensajes llegan, pero no contesta.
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
  const ctx: Ctx = { line, lineAdvisor: owner.data!.advisor_id, respiLine: !!handoffTo, handoffTo, auto, solo, deadline: now + PULSE_BUDGET, night: usable && await nightNow(db, line, mode.night, now) };
  // Primero lo que ya venció: enviar a tiempo es lo más importante.
  if (auto || solo || ctx.night) await sendDue(db, ctx, now);
  // Fuera de horario, en sus líneas, solo contesta el modo noche: ni Respi sola ni el contador.
  if (ctx.night) {
    const r = await nightDrafts(db, { ...line, advisor: owner.data!.advisor_id, members: (owner.data!.line_members ?? []).map((m) => m.user_id) }, now, ctx.deadline);
    if (ctx.deadline - Date.now() > 20_000) await sendDue(db, ctx, Date.now());
    if (!r.more) await reviewPending(db, line, ctx.deadline, now);
    return r;
  }
  const done = general?.enabled === false ? { more: false } : await draftWaiting(db, ctx, auto ? general!.countdown_seconds : null, general?.auto_send_business_hours_only === true, now);
  // Lo que ya podía salir no espera al próximo pulso.
  if ((auto || solo) && ctx.deadline - Date.now() > 20_000) await sendDue(db, ctx, Date.now());
  // Una vez por hora, Respi aprende de lo que el equipo hizo bien (ai-learn.server.ts). Solo si sobra tiempo.
  if ((auto || solo) && ctx.deadline - Date.now() > 20_000) await learn(db, line.org_id, now);
  if (!done.more) await reviewPending(db, line, ctx.deadline, now); // Con la revisión automática encendida, cuando no hay a quién contestar.
  return done;
}
/** deadline: hora (ms) en que el pulso tiene que haber respondido al puente. */
export interface Ctx { line: IngestLine; lineAdvisor: string | null; respiLine: boolean; handoffTo: string | null; auto: boolean; solo: Alone | null; deadline: number; /** El modo noche contesta ahora en esta línea. */ night?: boolean }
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
    if (ctx.deadline - Date.now() < 15_000) break; // Lo que falte sale en el próximo pulso.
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
    const nightly = isNightDraft(draft.guidance);
    // Una respuesta de noche que no alcanzó a salir antes de abrir ya no sirve: de día se redacta otra.
    if (nightly && (!ctx.night || late)) { check((await db.from('ai_drafts').update({ status: 'stale', block_reason: REDRAFT, resolved_at: new Date(now).toISOString() }).eq('id', draft.id).eq('status', 'pending')).error); continue; }
    if (!nightly && !alone && !ctx.auto) { await hold(); continue; }
    // Sola, lo que no puede salir no espera a nadie: pasa a la persona elegida.
    const handing = pendingOf(draft.guidance);
    const stop = async (reason: string) => { await hold(); if (alone) await handOff(db, chat.data!, ctx.solo!, handing?.para ?? ctx.handoffTo!, handing ?? { borrador: draft.body, motivo: reason, caso: 'sistema' }); };
    if (draft.needs_human || chat.data!.ai_mode === 'off') { await hold(); continue; }
    // Atrasada (por ejemplo, el puente estuvo caído): Respi la vuelve a redactar mientras el chat sea reciente.
    if (late && alone && !handing && now - Date.parse(chat.data!.last_t ?? draft.scheduled_send_at) < (RECENT_ALONE - 120) * 1000) {
      check((await db.from('ai_drafts').update({ status: 'stale', block_reason: REDRAFT, resolved_at: new Date(now).toISOString() }).eq('id', draft.id).eq('status', 'pending')).error);
      continue;
    }
    if (late) { await stop('La respuesta se atrasó más de 15 minutos.'); continue; }
    if (!nightly && (streak === -1 ? mine.length : streak) >= (alone ? MAX_ALONE : MAX_IN_A_ROW)) { await stop(`Ya respondió ${MAX_ALONE} veces seguidas sin una persona.`); continue; }
    // El precio pudo cambiar en el inventario mientras corría el contador.
    // Solo los precios ($): «5.000 mAh» no es un precio.
    const said = [...figures((draft.body.match(/\$\s?\d[\d.,']*/g) ?? []).join(' '))];
    if (said.length) { const prices = new Set((await listProducts(db, line.org_id)).filter(canQuote).map((p) => String(p.price))); if (said.some((f) => !prices.has(f))) { await stop('El precio cambió en el inventario.'); continue; } }
    if (line_.data!.status !== 'online' || !line_.data!.send_enabled) continue; // Se intenta en el próximo pulso.
    // Pudieron apagar a Respi, o el modo noche, mientras corría este pulso: se mira justo antes de enviar.
    const current = await readMode(db, line.org_id);
    if (current.off || (nightly && !current.night.enabled)) return;
    // El contador pudo alargarse porque alguien empezó a escribir: se toma solo si sigue vencido.
    const claim = await db.from('ai_drafts').update({ status: 'auto_sent', final_body: draft.body, resolved_at: new Date(now).toISOString() }).eq('id', draft.id).eq('status', 'pending').lte('scheduled_send_at', new Date(now).toISOString()).select('id');
    check(claim.error);
    if (!claim.data?.length) continue;
    const r = await deliver(db, db, null, draft, draft.body, 'auto_sent');
    if (!r.ok) console.error(`[ia] El envío automático no salió: ${'unknown' in r && r.unknown ? 'sin confirmación' : 'rechazado'}`);
    if (nightly) continue; // La solicitud ya quedó anotada para el equipo.
    // Sola, una respuesta que no salió y no se va a reintentar no puede dejar al cliente sin nadie: pasa a una persona.
    if (!r.ok && !('unknown' in r && r.unknown) && alone && !handing) {
      const now_ = await db.from('ai_drafts').select('status').eq('id', draft.id).maybeSingle();
      if (now_.data?.status === 'failed') await handOff(db, chat.data!, ctx.solo!, ctx.handoffTo!, { borrador: draft.body, motivo: 'La respuesta automática de Respi no se pudo enviar.', caso: 'sistema' });
      continue;
    }
    // Era el aviso de traspaso: ahora el chat pasa a la persona elegida, salga o no el aviso.
    if (handing && alone && (r.ok || ('unknown' in r && r.unknown))) await handOff(db, chat.data!, ctx.solo!, handing.para ?? ctx.handoffTo!, handing);
    else if (handing && alone) await stop(handing.motivo);
  }
}

async function draftWaiting(db: Client, ctx: Ctx, countdown: number | null, businessOnly: boolean, now: number) {
  const { line } = ctx;
  const iso = (secondsAgo: number) => new Date(now - secondsAgo * 1000).toISOString();
  const chats = await db.from('conversations').select('id,org_id,line_id,contact_id,assigned_to,last_t').eq('line_id', line.id).is('hidden_at', null).eq('waiting', true).eq('last_from_me', false).neq('ai_mode', 'off').gte('last_t', iso(ctx.solo && ctx.respiLine ? RECENT_ALONE : RECENT)).lte('last_t', iso(SETTLE)).order('last_t').limit(50);
  check(chats.error);
  const wait = countdown !== null && businessOnly && !inBusinessHours(Math.floor(now / 1000), await loadConfig(db, line.org_id)) ? null : countdown;
  let written = false;
  for (const chat of chats.data ?? []) {
    const { id } = chat;
    const mine = isAlone(ctx, chat.assigned_to); const waited = now - Date.parse(chat.last_t!);
    if (!mine && waited > RECENT * 1000) continue;
    const latest = await latestMessage(db, id);
    if (!latest || coolingDown(`${id}:${latest}`, Date.now())) continue;
    const seen = await db.from('ai_drafts').select('id,status,needs_human,block_reason,scheduled_send_at').eq('conversation_id', id).eq('trigger_message_id', latest).or(`block_reason.is.null,block_reason.neq."${REDRAFT}"`).limit(10);
    check(seen.error);
    if (seen.data?.length) {
      // Tiene borrador y aun así el cliente sigue esperando: si nada va a salir, no puede quedarse sin nadie.
      const alive = seen.data.some((d) => d.status === 'editing' || d.status === 'discarded' || (d.status === 'pending' && d.scheduled_send_at !== null && Date.parse(d.scheduled_send_at) < Date.parse(NEVER) - 86_400_000) || d.block_reason?.startsWith('Este cliente pidió'));
      if (!mine || waited <= STUCK || alive || coolingDown(`${id}:${latest}`, Date.now())) continue;
      // Primero la vuelve a redactar, una sola vez. Lo que pidió una persona, o un envío que pudo salir, no se repite.
      const again = seen.data.every((d) => !d.needs_human && d.status === 'stale') ? await db.from('ai_drafts').select('id').eq('conversation_id', id).eq('trigger_message_id', latest).eq('block_reason', REDRAFT).limit(1) : null;
      check(again?.error ?? null);
      if (again && !again.data?.length) check((await db.from('ai_drafts').update({ block_reason: REDRAFT }).in('id', seen.data.map((d) => d.id))).error);
      else {
        try { await handOff(db, chat, ctx.solo!, ctx.handoffTo!, { motivo: 'La respuesta de Respi no salió y el cliente sigue esperando.', borrador: '', caso: 'sistema' }); }
        catch (e) { failed.set(`${id}:${latest}`, Date.now()); console.error(`[ia] No se pudo pasar el chat: ${e instanceof Error ? e.message : 'error'}`); }
        continue;
      }
    }
    if (written) return { more: true }; // Uno por pulso: el puente pide el siguiente enseguida.
    // Sin tiempo para un borrador completo: el puente pide otro pulso enseguida y se hace ahí, sin cortarse a medias.
    if (ctx.deadline - Date.now() < DRAFT_NEEDS) return { more: true };
    try {
      if (isAlone(ctx, chat.assigned_to)) {
        // Queda a nombre de Respi: sale en su pestaña y no en «Mías» del asesor de la línea.
        if (chat.assigned_to !== ctx.solo.advisorId) { await takeForRespi(db, id, ctx.solo.advisorId, chat.assigned_to); chat.assigned_to = ctx.solo.advisorId; }
        const at = sendTime(ctx.solo, Date.parse(chat.last_t!), Date.now());
        const d = await draftFor(db, id, { userId: null, instruction: '', countdown: null, sendAt: at, alone: true, respi: ctx.solo.advisorId, deadline: ctx.deadline - 5_000 });
        if (d && d.needsHuman && !d.doNotContact) await planHandOff(db, chat, ctx.solo, ctx.handoffTo, d.id, d.reason || 'Hace falta una persona.', at, d.caseKey ?? 'sistema');
      } else await draftFor(db, id, { userId: null, instruction: '', countdown: wait, deadline: ctx.deadline - 5_000 });
      written = true;
      failed.delete(`${id}:${latest}`); tries.delete(`${id}:${latest}`);
    } catch (error) {
      // Cualquier falla queda en este chat: se deja a un lado un rato y se sigue con los demás de la línea.
      failed.set(`${id}:${latest}`, Date.now()); const times = (tries.get(`${id}:${latest}`) ?? 0) + 1; tries.set(`${id}:${latest}`, times);
      console.error(`[ia] Sin borrador automático: ${error instanceof Error ? error.message : 'error'}`);
      // Sola, si sigue sin poder responder y el cliente ya esperó demasiado, el chat pasa a una persona.
      if (isAlone(ctx, chat.assigned_to) && waited > GIVE_UP && (times > 1 || waited < RECENT * 1000)) {
        try { await handOff(db, chat, ctx.solo, ctx.handoffTo, { motivo: 'Respi no pudo responder a tiempo.', borrador: '', caso: 'sistema' }); }
        catch (e) { console.error(`[ia] No se pudo pasar el chat: ${e instanceof Error ? e.message : 'error'}`); }
      }
    }
  }
  return { more: false };
}
