import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { answer, type Context, type Session } from './answer';
import { importInput, productInput, removeInput, tableInput, textInput } from './inventory';

const run = <T>(context: Context, work: (server: typeof import('./inventory.server'), session: Session) => Promise<T>) => answer('inventario', context, () => import('./inventory.server'), work);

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
