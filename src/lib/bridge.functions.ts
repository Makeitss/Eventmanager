import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { BridgeError, bridgeConfigured, bridgeFetch, bridgeLineId, registerBridgeLine, type BridgeStatus } from './bridge.server';

/** Qué decirle a quien administra cuando el puente dice que no. */
function bridgeProblem(e: unknown, id: string) {
  const status = e instanceof BridgeError ? e.status : -1;
  if (status === 0) return 'Faltan BRIDGE_URL o BRIDGE_API_KEY en la configuración segura del CRM.';
  if (status === 401 || status === 403) return 'La clave del puente no coincide: revisa BRIDGE_API_KEY en Lovable y en el servidor';
  if (status === 404) return `El servidor del puente no tiene la línea «${id}». Créala desde la tarjeta de la línea en Líneas`;
  return 'El puente no responde';
}

const lineInput = z.object({ lineId: z.string().uuid() });

export const getBridgeOverview = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Solo quien administra las líneas consulta el servidor del puente: así nadie más lo pone a trabajar ni ve sus líneas.
    if (!(await isManager(context.supabase))) return { configured: bridgeConfigured(), reachable: false, latencyMs: null, keyOk: null, lines: [] };
    const r = await context.supabase.from('whatsapp_lines').select('id,display_name,phone,status,send_enabled,send_rate_per_hour,last_heartbeat_at,heartbeat,bridge_session_id').is('deleted_at', null).order('display_name');
    if (r.error) throw new Error('No se pudieron leer las líneas');
    const configured = bridgeConfigured();
    let reachable = false; let latencyMs: number | null = null; let keyOk: boolean | null = null; let known: string[] | null = null;
    if (configured) {
      const t = Date.now();
      try { await bridgeFetch('/health'); reachable = true; latencyMs = Date.now() - t; } catch { reachable = false; }
      // Con la clave: comprueba que coincide y qué líneas tiene el servidor.
      if (reachable) try { known = (await bridgeFetch<{ id: string }[]>('/lines')).map((x) => x.id); keyOk = true; } catch (e) { keyOk = !(e instanceof BridgeError && (e.status === 401 || e.status === 403)); }
    }
    return { configured, reachable, latencyMs, keyOk, lines: r.data.map((l) => ({ ...l, bridgeId: bridgeLineId(l), inBridge: known ? known.includes(bridgeLineId(l)) : null, heartbeat: (l.heartbeat ?? null) as { sent_last_hour?: number; last_event_at?: number | null } | null })) };
  });

async function resolveLine(supabase: SupabaseClient<Database>, lineId: string) {
  const r = await supabase.from('whatsapp_lines').select('id,display_name,bridge_session_id').eq('id', lineId).is('deleted_at', null).maybeSingle();
  if (r.error || !r.data) throw new Error('Línea no encontrada');
  return bridgeLineId(r.data);
}

async function isManager(supabase: SupabaseClient<Database>) {
  const r = await supabase.rpc('is_manager');
  return !r.error && r.data === true;
}

export const getLineQr = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => lineInput.parse(d))
  .handler(async ({ context, data }) => {
    if (!(await isManager(context.supabase))) return { status: 'offline' as BridgeStatus, qr: null, error: 'Solo un administrador o supervisor puede ver el código QR.' };
    const id = await resolveLine(context.supabase, data.lineId);
    try {
      const qr = await bridgeFetch<{ status: BridgeStatus; qr: string | null }>(`/lines/${id}/qr`);
      return { status: qr.status, qr: qr.qr, error: null as string | null };
    } catch (e) {
      return { status: 'offline' as BridgeStatus, qr: null, error: bridgeProblem(e, id) };
    }
  });

export const runLineAction = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => lineInput.extend({ action: z.enum(['connect', 'logout']) }).parse(d))
  .handler(async ({ context, data }) => {
    if (!(await isManager(context.supabase))) return { ok: false, error: 'Solo un administrador o supervisor puede vincular líneas.' };
    const id = await resolveLine(context.supabase, data.lineId);
    try { await bridgeFetch(`/lines/${id}/${data.action}`, 'POST'); }
    catch (e) { return { ok: false, error: bridgeProblem(e, id) }; }
    // Sin sesión, los chats de la línea salen de la Bandeja (siguen en Clientes). El puente también lo avisa.
    if (data.action === 'logout') try {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      await (await import('./ingest.server')).hideLineChats(supabaseAdmin, data.lineId);
    } catch { console.error('[lineas] No se retiraron los chats de la Bandeja al cerrar sesión.'); }
    return { ok: true, error: null as string | null };
  });

/** Crea en el servidor del puente una línea que ya existe en el CRM (por ejemplo, una creada antes de la 0.5.0). */
export const addLineToBridge = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => lineInput.parse(d))
  .handler(async ({ context, data }) => {
    const admin = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (admin.error || admin.data !== true) return { ok: false, error: 'Solo un administrador puede crear líneas en el puente.' };
    const r = await context.supabase.from('whatsapp_lines').select('id,display_name,bridge_session_id').eq('id', data.lineId).is('deleted_at', null).maybeSingle();
    if (r.error || !r.data) return { ok: false, error: 'Línea no encontrada' };
    const problem = await registerBridgeLine(bridgeLineId(r.data), r.data.display_name ?? bridgeLineId(r.data));
    return problem ? { ok: false, error: problem } : { ok: true, error: null as string | null };
  });
