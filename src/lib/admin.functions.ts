import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { chatsInput, consentInput, contactId, exportInput, linePauseInput, rangeInput, resetInput, reviewInput, settingsInput } from './admin';
import { monitorInput } from './monitor';
import type { Result } from './commerce';

type Session = import('./commerce.server').Session;
type Server = { admin: typeof import('./admin.server'); reports: typeof import('./reports.server'); monitor: typeof import('./monitor.server') };
/** Los errores previstos llegan con su mensaje; los demás, sin detalles internos. */
async function run<T>(context: { supabase: Session['mine']; userId: string }, work: (server: Server, session: Session) => Promise<T>): Promise<Result<T>> {
  const { CommerceError } = await import('./commerce.server');
  try {
    const [{ supabaseAdmin }, admin, reports, monitor] = await Promise.all([import('@/integrations/supabase/client.server'), import('./admin.server'), import('./reports.server'), import('./monitor.server')]);
    return { ok: true, data: await work({ admin, reports, monitor }, { admin: supabaseAdmin, mine: context.supabase, userId: context.userId }) };
  } catch (error) {
    if (error instanceof CommerceError) return { ok: false, error: error.message };
    console.error(`[administración] ${error instanceof Error ? error.message : 'error'}`);
    return { ok: false, error: 'No se pudo completar la acción. Intenta de nuevo.' };
  }
}

export const getDashboard = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => rangeInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.reports.dashboard(s, data)));
export const getMonitorChats = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => chatsInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.reports.chats(s, data)));
export const getMonitorSettings = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(({ context }) => run(context, (x, s) => x.monitor.monitorSettings(s)));
export const saveMonitorSettings = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => monitorInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.monitor.saveMonitor(s, data)));
export const reviewChat = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => reviewInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.monitor.reviewNow(s, data.conversationId)));
export const getCalls = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => rangeInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.reports.calls(s, data)));
export const getExport = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => exportInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.reports.exportFile(s, data.kind, data.range)));
export const getContactFile = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => contactId.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.reports.contactFile(s, data.contactId)));
export const saveConsent = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => consentInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.admin.setConsent(s, data)));
export const deleteContactData = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => contactId.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.admin.eraseContact(s, data.contactId)));
export const saveOrgSettings = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => settingsInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.admin.saveSettings(s, data)));
export const pauseLineAi = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => linePauseInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.admin.pauseLine(s, data.lineId, data.paused)));
export const getRetention = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(({ context }) => run(context, (x, s) => x.admin.retention(s)));
export const countCustomers = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(({ context }) => run(context, (x, s) => x.admin.customersToReset(s)));
export const resetCustomers = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => resetInput.parse(d)).handler(({ context, data }) => run(context, (x, s) => x.admin.resetCustomers(s, data.first)));
export const purgeOldChats = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(({ context }) => run(context, (x, s) => x.admin.purge(s)));
