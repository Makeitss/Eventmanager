import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { analystInput, analystKeyInput, periodInput } from './insights';
import type { Result } from './commerce';

type Server = typeof import('./insights.server');
type Session = import('./commerce.server').Session;
async function run<T>(context: { supabase: Session['mine']; userId: string }, work: (x: Server, session: Session) => Promise<T>): Promise<Result<T>> {
  const [{ CommerceError }, { AiError }] = await Promise.all([import('./commerce.server'), import('./ai-providers.server')]);
  try {
    const [{ supabaseAdmin }, server] = await Promise.all([import('@/integrations/supabase/client.server'), import('./insights.server')]);
    return { ok: true, data: await work(server, { admin: supabaseAdmin, mine: context.supabase, userId: context.userId }) };
  } catch (error) {
    if (error instanceof CommerceError || error instanceof AiError) return { ok: false, error: error.message };
    console.error(`[análisis] ${error instanceof Error ? error.message : 'error'}`);
    return { ok: false, error: 'No se pudo completar el análisis. Intenta de nuevo.' };
  }
}
export const getInsights = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => periodInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.overview(s, data.period)));
export const askAnalyst = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => analystInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.analyst(s, data)));
export const setAnalystKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => analystKeyInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.saveAnalystKey(s, data.key)));
