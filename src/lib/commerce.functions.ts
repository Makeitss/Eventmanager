import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { callInput } from './calls';
import { assignInput, contactInput, stageInput, taskId, taskInput, taskResult, type Result } from './commerce';

type Server = typeof import('./commerce.server');
type Session = import('./commerce.server').Session;

/** Los errores previstos llegan con su mensaje; los demás, sin detalles internos. */
async function run<T>(context: { supabase: Session['mine']; userId: string }, work: (server: Server, session: Session) => Promise<T>): Promise<Result<T>> {
  const server = await import('./commerce.server');
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    return { ok: true, data: await work(server, { admin: supabaseAdmin, mine: context.supabase, userId: context.userId }) };
  } catch (error) {
    if (error instanceof server.CommerceError) return { ok: false, error: error.message };
    console.error(`[comercial] ${error instanceof Error ? error.message : 'error'}`);
    return { ok: false, error: 'No se pudo completar la acción. Intenta de nuevo.' };
  }
}

export const getPeople = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(({ context }) => run(context, (server, s) => server.listPeople(s)));
export const changeStage = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => stageInput.parse(d)).handler(({ context, data }) => run(context, (server, s) => server.setStage(s, data)));
export const saveCall = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => callInput.parse(d)).handler(({ context, data }) => run(context, (server, s) => server.saveCall(s, data)));
export const assignChat = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => assignInput.parse(d)).handler(({ context, data }) => run(context, (server, s) => server.assign(s, data)));
export const saveContact = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => contactInput.parse(d)).handler(({ context, data }) => run(context, (server, s) => server.updateContact(s, data)));
export const saveTask = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => taskInput.parse(d)).handler(({ context, data }) => run(context, (server, s) => server.saveTask(s, data)));
export const finishTask = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => taskResult.parse(d)).handler(({ context, data }) => run(context, (server, s) => server.finishTask(s, data)));
export const removeTask = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => taskId.parse(d)).handler(({ context, data }) => run(context, (server, s) => server.removeTask(s, data.id)));
