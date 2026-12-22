import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { answer, type Context, type Session } from './answer';
import { callInput } from './calls';
import { assignInput, contactInput, stageInput, taskId, taskInput, taskResult } from './commerce';

const run = <T>(context: Context, work: (server: typeof import('./commerce.server'), session: Session) => Promise<T>) => answer('comercial', context, () => import('./commerce.server'), work);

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
