// Lo que comparten las funciones del servidor: abre la sesión con sus dos accesos y convierte los errores en respuestas.
import type { Result } from './commerce';

export type Session = import('./commerce.server').Session;
export interface Context { supabase: Session['mine']; userId: string }
/** Los errores previstos llegan con su mensaje; los demás, sin detalles internos. `tag` los ubica en el registro. */
export async function answer<S, T>(tag: string, context: Context, load: () => Promise<S>, work: (server: S, session: Session) => Promise<T>): Promise<Result<T>> {
  const [{ CommerceError }, { AiError }] = await Promise.all([import('./commerce.server'), import('./ai-providers.server')]);
  try {
    const [{ supabaseAdmin }, server] = await Promise.all([import('@/integrations/supabase/client.server'), load()]);
    return { ok: true, data: await work(server, { admin: supabaseAdmin, mine: context.supabase, userId: context.userId }) };
  } catch (error) {
    if (error instanceof CommerceError || error instanceof AiError) return { ok: false, error: error.message };
    console.error(`[${tag}] ${error instanceof Error ? error.message : 'error'}`);
    return { ok: false, error: 'No se pudo completar la acción. Intenta de nuevo.' };
  }
}
