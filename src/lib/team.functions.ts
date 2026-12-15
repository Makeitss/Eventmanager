import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { lineInput, memberInput, memberUpdate } from './team';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Los errores previstos llegan con su mensaje; los demás, sin detalles internos. */
async function run<T>(work: (team: typeof import('./team.server'), admin: typeof import('@/integrations/supabase/client.server').supabaseAdmin) => Promise<T>): Promise<Result<T>> {
  const team = await import('./team.server');
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    return { ok: true, data: await work(team, supabaseAdmin) };
  } catch (error) {
    if (error instanceof team.TeamError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: 'No se pudo completar la acción. Intenta de nuevo.' };
  }
}

export const getTeam = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => run(async (team, admin) => team.listTeam(admin, await team.requireAdmin(context.supabase, context.userId))));

export const createTeamMember = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => memberInput.parse(d))
  .handler(({ context, data }) => run(async (team, admin) => team.createMember(admin, await team.requireAdmin(context.supabase, context.userId), data)));

export const updateTeamMember = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => memberUpdate.parse(d))
  .handler(({ context, data }) => run(async (team, admin) => { await team.updateMember(admin, await team.requireAdmin(context.supabase, context.userId), data); return null; }));

export const createWhatsappLine = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => lineInput.parse(d))
  .handler(({ context, data }) => run(async (team, admin) => team.createLine(admin, await team.requireAdmin(context.supabase, context.userId), data)));

export const deleteWhatsappLine = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ lineId: z.string().uuid() }).parse(d))
  .handler(({ context, data }) => run(async (team, admin) => team.removeLine(admin, await team.requireAdmin(context.supabase, context.userId), data.lineId)));

export const resetTeamPassword = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(({ context, data }) => run(async (team, admin) => team.resetMemberPassword(admin, await team.requireAdmin(context.supabase, context.userId), data.userId)));

export const replaceMyTemporaryPassword = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ password: z.string().min(8).max(72) }).parse(d))
  .handler(({ context, data }) => run(async (team, admin) => { await team.replaceTemporaryPassword(admin, context.supabase, context.userId, data.password); return null; }));
