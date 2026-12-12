import { createFileRoute } from '@tanstack/react-router';
import { verifyBridgeSignature, bridgeLineId } from '@/lib/bridge.server';

const STATES = ['pending_qr', 'connecting', 'online', 'offline', 'logged_out', 'banned', 'error'] as const;
type State = (typeof STATES)[number];

export const Route = createFileRoute('/api/public/wa-ingest')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const ok = await verifyBridgeSignature(raw, request.headers.get('x-timestamp'), request.headers.get('x-signature'), process.env['BRIDGE_HMAC_SECRET'] ?? '');
        if (!ok) return new Response('Unauthorized', { status: 401 });
        let body: { event?: string; line?: string; state?: string; qr?: string | null; sent_last_hour?: number; last_event_at?: number | null; uptime_s?: number; bridge_version?: string };
        try { body = JSON.parse(raw); } catch { return new Response('Bad JSON', { status: 400 }); }
        if (!body.event || !body.line) return new Response('Missing event or line', { status: 400 });
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const lines = await supabaseAdmin.from('whatsapp_lines').select('id,org_id,display_name,bridge_session_id');
        if (lines.error) return new Response('DB error', { status: 503 });
        const line = lines.data.find((l) => bridgeLineId(l) === body.line);
        if (!line) return new Response('Unknown line', { status: 404 });
        if (body.event === 'connection_update' && STATES.includes(body.state as State)) {
          const r = await supabaseAdmin.from('whatsapp_lines').update({ status: body.state as State, last_qr: body.state === 'pending_qr' ? (body.qr ?? null) : null }).eq('id', line.id);
          if (r.error) return new Response('DB error', { status: 503 });
          if (body.state === 'logged_out' || body.state === 'banned') {
            await supabaseAdmin.from('whatsapp_lines').update({ send_enabled: false }).eq('id', line.id);
          }
        } else if (body.event === 'heartbeat') {
          const r = await supabaseAdmin.from('whatsapp_lines').update({ last_heartbeat_at: new Date().toISOString(), heartbeat: { sent_last_hour: body.sent_last_hour ?? 0, last_event_at: body.last_event_at ?? null, uptime_s: body.uptime_s ?? 0, bridge_version: body.bridge_version ?? null }, ...(STATES.includes(body.state as State) ? { status: body.state as State } : {}) }).eq('id', line.id);
          if (r.error) return new Response('DB error', { status: 503 });
        } else {
          // Message, ack and call ingestion arrive in Phase 2; not accepted yet so nothing is silently lost.
          return new Response('Event not enabled yet', { status: 501 });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
