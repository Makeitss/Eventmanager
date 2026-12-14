import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { globalSending, lineSending, sendInput, type SendResult } from './send';

type Admin = typeof import('@/integrations/supabase/client.server').supabaseAdmin;
async function run(work: (send: typeof import('./send.server'), admin: Admin) => Promise<SendResult>): Promise<SendResult> {
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    return await work(await import('./send.server'), supabaseAdmin);
  } catch (error) {
    console.error(`[envío] ${error instanceof Error ? error.message : 'error'}`);
    return { ok: false, error: 'No se pudo completar la acción. Intenta de nuevo.' };
  }
}

export const sendWhatsapp = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => sendInput.parse(d))
  .handler(({ context, data }) => run((send, admin) => send.sendMessage(admin, context.supabase, context.userId, data)));

export const changeGlobalSending = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => globalSending.parse(d))
  .handler(({ context, data }) => run((send, admin) => send.setGlobalSending(admin, context.supabase, context.userId, data.enabled)));

export const changeLineSending = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => lineSending.parse(d))
  .handler(({ context, data }) => run((send, admin) => send.setLineSending(admin, context.supabase, context.userId, data.lineId, data.enabled, data.perHour)));
