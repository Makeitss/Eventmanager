import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { bridgeConfigured, bridgeFetch, bridgeLineId, type BridgeStatus } from './bridge.server';

const lineInput = z.object({ lineId: z.string().uuid() });

export const getBridgeOverview = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await context.supabase.from('whatsapp_lines').select('id,display_name,phone,status,send_enabled,send_rate_per_hour,last_heartbeat_at,heartbeat,bridge_session_id').order('display_name');
    if (r.error) throw new Error('No se pudieron leer las líneas');
    const configured = bridgeConfigured();
    let reachable = false; let latencyMs: number | null = null;
    if (configured) {
      const t = Date.now();
      try { await bridgeFetch('/health'); reachable = true; latencyMs = Date.now() - t; } catch { reachable = false; }
    }
    return { configured, reachable, latencyMs, lines: r.data.map((l) => ({ ...l, heartbeat: (l.heartbeat ?? null) as { sent_last_hour?: number; last_event_at?: number | null } | null })) };
  });

async function resolveLine(supabase: SupabaseClient<Database>, lineId: string) {
  const r = await supabase.from('whatsapp_lines').select('id,display_name,bridge_session_id').eq('id', lineId).maybeSingle();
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
      return { status: 'offline' as BridgeStatus, qr: null, error: (e as Error).message === 'BRIDGE_NOT_CONFIGURED' ? 'El puente no está configurado' : 'El puente no responde' };
    }
  });

export const runLineAction = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => lineInput.extend({ action: z.enum(['connect', 'logout']) }).parse(d))
  .handler(async ({ context, data }) => {
    if (!(await isManager(context.supabase))) return { ok: false, error: 'Solo un administrador o supervisor puede vincular líneas.' };
    const id = await resolveLine(context.supabase, data.lineId);
    try { await bridgeFetch(`/lines/${id}/${data.action}`, 'POST'); return { ok: true, error: null as string | null }; }
    catch (e) { return { ok: false, error: (e as Error).message === 'BRIDGE_NOT_CONFIGURED' ? 'El puente no está configurado' : 'El puente no responde' }; }
  });
