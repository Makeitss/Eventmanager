import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { answer, type Context, type Session } from './answer';
import { analystInput, analystKeyInput, periodInput } from './insights';

const run = <T>(context: Context, work: (server: typeof import('./insights.server'), session: Session) => Promise<T>) => answer('análisis', context, () => import('./insights.server'), work);
export const getInsights = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => periodInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.overview(s, data.period)));
export const askAnalyst = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => analystInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.analyst(s, data)));
export const setAnalystKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => analystKeyInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.saveAnalystKey(s, data.key)));
