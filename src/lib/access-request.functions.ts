import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { accessRequest } from './access-request';

const PER_IP_HOUR = 3;
const TOTAL_HOUR = 30;
const HOUR = 3_600_000;

type Result = { ok: true } | { ok: false; error: string };

/** Huella de la IP con una clave del servidor: permite contar intentos sin guardar la dirección. */
async function ipFingerprint() {
  const ip = getRequestHeader('cf-connecting-ip') ?? getRequestHeader('x-forwarded-for')?.split(',')[0]?.trim();
  if (!ip) return null;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`access-request:${ip}`)));
  return Array.from(mac.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const requestAccess = createServerFn({ method: 'POST' })
  .validator((d: unknown) => accessRequest.parse(d))
  .handler(async ({ data }): Promise<Result> => {
    const { website, ...request } = data;
    // A los robots se les responde igual que a todos, para que no aprendan a evitar el filtro.
    if (website) return { ok: true };
    const failed: Result = { ok: false, error: 'No pudimos guardar tu solicitud. Intenta de nuevo.' };
    const busy: Result = { ok: false, error: 'Recibimos muchas solicitudes. Intenta de nuevo en una hora.' };
    try {
      const { supabaseAdmin: admin } = await import('@/integrations/supabase/client.server');
      const hourAgo = new Date(Date.now() - HOUR).toISOString();
      const dayAgo = new Date(Date.now() - 24 * HOUR).toISOString();
      const count = { count: 'exact', head: true } as const;
      const fingerprint = await ipFingerprint();
      const [total, email, whatsapp, sameIp] = await Promise.all([
        admin.from('access_requests').select('id', count).gte('created_at', hourAgo),
        admin.from('access_requests').select('id', count).gte('created_at', dayAgo).eq('email', request.email),
        admin.from('access_requests').select('id', count).gte('created_at', dayAgo).eq('whatsapp', request.whatsapp),
        fingerprint ? admin.from('audit_log').select('id', count).eq('action', 'access_request').eq('entity_id', fingerprint).gte('at', hourAgo) : null,
      ]);
      const error = total.error ?? email.error ?? whatsapp.error ?? sameIp?.error;
      if (error) throw new Error(error.message);
      // El límite va primero y cada intento cuenta, repetido o no: así la respuesta no revela si alguien ya pidió acceso.
      // «Muchas solicitudes» solo se dice por los intentos del propio visitante: nunca delata cuánto piden los demás.
      if ((sameIp?.count ?? 0) >= PER_IP_HOUR) return busy;
      const flooded = (total.count ?? 0) >= TOTAL_HOUR;
      if (flooded) console.warn('[unirme] Límite general por hora alcanzado: la solicitud no se guardó.');
      if (!flooded && (email.count ?? 0) === 0 && (whatsapp.count ?? 0) === 0) {
        const saved = await admin.from('access_requests').insert(request);
        if (saved.error) throw new Error(saved.error.message);
      }
      if (fingerprint) {
        const logged = await admin.from('audit_log').insert({ action: 'access_request', entity: 'access_requests', entity_id: fingerprint });
        if (logged.error) console.error(`[unirme] No se registró el intento: ${logged.error.message}`);
      }
      return { ok: true };
    } catch (error) {
      console.error(error);
      return failed;
    }
  });
