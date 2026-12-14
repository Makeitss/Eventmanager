import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Result } from './commerce';
import { importInput, productInput, removeInput, tableInput, textInput } from './inventory';

type Server = typeof import('./inventory.server');
type Session = import('./ai.server').Session;

async function run<T>(context: { supabase: Session['mine']; userId: string }, work: (inventory: Server, session: Session) => Promise<T>): Promise<Result<T>> {
  const { AiError } = await import('./ai-providers.server');
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    return { ok: true, data: await work(await import('./inventory.server'), { admin: supabaseAdmin, mine: context.supabase, userId: context.userId }) };
  } catch (error) {
    if (error instanceof AiError) return { ok: false, error: error.message };
    console.error(`[inventario] ${error instanceof Error ? error.message : 'error'}`);
    return { ok: false, error: 'No se pudo completar la acción. Intenta de nuevo.' };
  }
}

export const getInventory = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(({ context }) => run(context, (i, s) => i.getInventory(s)));
export const saveProduct = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => productInput.parse(d)).handler(({ context, data }) => run(context, (i, s) => i.saveProduct(s, data)));
export const removeProduct = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => removeInput.parse(d)).handler(({ context, data }) => run(context, (i, s) => i.removeProduct(s, data.id)));
export const importProducts = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => importInput.parse(d)).handler(({ context, data }) => run(context, (i, s) => i.importProducts(s, data.items, data.replace)));
export const mapTable = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => tableInput.parse(d)).handler(({ context, data }) => run(context, (i, s) => i.mapTable(s, data.rows)));
export const organizeText = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((d: unknown) => textInput.parse(d)).handler(({ context, data }) => run(context, (i, s) => i.organizeText(s, data.text)));
