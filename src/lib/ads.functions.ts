import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { answer, type Context, type Session } from './answer';
import { analyzeInput, compareInput, dropPeriodInput, geminiKeyInput, linkInput, listInput, resultInput, reviewId, suggestInput, variantsInput } from './ads/input';

const run = <T>(context: Context, work: (server: typeof import('./ads.server'), session: Session) => Promise<T>) => answer('anuncios', context, () => import('./ads.server'), work);
export const getReviews = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => listInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.reviews(s, data.limit)));
export const getReview = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => reviewId.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.review(s, data.id)));
export const suggestAd = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => suggestInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.suggest(s, data)));
export const analyzeAd = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => analyzeInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.analyze(s, data)));
export const writeAdCopies = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => variantsInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.writeVariants(s, data)));
export const compareAds = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => compareInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.compare(s, data.ids)));
export const removeAd = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => reviewId.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.removeReview(s, data.id)));
export const saveAdPeriod = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => resultInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.savePeriod(s, data.id, data.periodo)));
export const dropAdPeriod = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => dropPeriodInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.dropPeriod(s, data.id, data.fecha)));
export const linkWhatsappAd = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => linkInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.linkAd(s, data.id, data.anuncio)));
export const saveGeminiKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => geminiKeyInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.saveKey(s, data.key)));
