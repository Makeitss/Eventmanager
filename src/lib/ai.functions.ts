import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { adviceInput, aloneInput, autoInput, nightInput, nightKeyInput, nightTestInput, powerInput, lineKeyInput, chatAiInput, discardInput, draftIdInput, exampleInput, itemInput, keyInput, knowledgeInput, profileInput, sendDraftInput, suggestInput, testInput } from './ai';
import type { Result } from './commerce';

type Server = typeof import('./ai.server');
type Session = import('./ai.server').Session;

async function run<T>(context: { supabase: Session['mine']; userId: string }, work: (ai: Server, session: Session) => Promise<T>): Promise<Result<T>> {
  const ai = await import('./ai.server');
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    return { ok: true, data: await work(ai, { admin: supabaseAdmin, mine: context.supabase, userId: context.userId }) };
  } catch (error) {
    if (error instanceof ai.AiError) return { ok: false, error: error.message };
    console.error(`[ia] ${error instanceof Error ? error.message : 'error'}`);
    return { ok: false, error: 'No se pudo completar la acción. Intenta de nuevo.' };
  }
}

export const getTraining = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(({ context }) => run(context, (ai, s) => ai.loadTraining(s)));
export const saveTraining = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => profileInput.parse(d)).handler(({ context, data: { advisorId, ...input } }) => run(context, (ai, s) => ai.saveProfile(s, advisorId, input)));
export const saveAiKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => keyInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.saveKey(s, data.advisorId, data.provider, data.key)));
export const saveKnowledge = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => knowledgeInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.saveKnowledge(s, data)));
export const removeKnowledge = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => itemInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.removeItem(s, 'ai_knowledge_items', data.id)));
export const saveExample = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => exampleInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.saveExample(s, data)));
export const removeExample = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => itemInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.removeItem(s, 'ai_examples', data.id)));
export const testTraining = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => testInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.tryReply(s, data.advisorId, data.messages)));

export const suggestReply = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => suggestInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.suggest(s, data.conversationId, data.instruction)));
export const askRespi = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => adviceInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.advice(s, data.conversationId, data.question, data.before, data.web)));
export const sendAiDraft = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => sendDraftInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.sendDraft(s, data.draftId, data.text)));
export const discardAiDraft = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => discardInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.discardDraft(s, data.draftId, data.reason)));
export const holdAiDraft = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => draftIdInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.holdDraft(s, data.draftId)));
export const stopAiCountdown = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => draftIdInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.stopCountdown(s, data.draftId)));
export const setChatAi = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => chatAiInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.setChatAi(s, data.conversationId, data.on)));
export const saveAutoSend = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => autoInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.saveAuto(s, data)));
export const saveAloneMode = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => aloneInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.saveAlone(s, data)));
export const saveRespiPower = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => powerInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.savePower(s, data.on)));
export const saveNightMode = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => nightInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.saveNight(s, data)));
export const saveNightKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => nightKeyInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.saveNightKey(s, data.key)));
export const testNight = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => nightTestInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.tryNightReply(s, data.text)));
export const saveRespiLineKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => lineKeyInput.parse(d)).handler(({ context, data }) => run(context, (ai, s) => ai.saveLineKey(s, data.lineId, data.key)));
