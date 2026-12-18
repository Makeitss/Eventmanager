import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { verifyBridgeSignature, bridgeLineId } from '@/lib/bridge.server';

/** Un mensaje trae como mucho 3000 caracteres de texto; con margen para lotes y datos de la línea. */
const MAX_BODY = 2_000_000;
const STATES = ['pending_qr', 'connecting', 'online', 'offline', 'logged_out', 'banned', 'error'] as const;
const connectionEvent = z.object({ state: z.enum(STATES), phone: z.string().regex(/^\d{7,15}$/).nullish() });
const heartbeatEvent = z.object({
  state: z.enum(STATES).optional(),
  sent_last_hour: z.number().default(0),
  last_event_at: z.number().nullish(),
  uptime_s: z.number().default(0),
  queue_len: z.number().default(0),
  bridge_version: z.string().max(40).nullish(),
});

/**
 * Respuestas para el puente: 2xx = guardado, se borra de su cola. 400/422 = el evento está mal y
 * reintentarlo no sirve. Cualquier otra = lo conserva y reintenta, así no se pierde ningún mensaje.
 */
export const Route = createFileRoute('/api/public/wa-ingest')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Un evento del puente nunca pesa tanto: lo enorme se descarta (422, reintentarlo no sirve) antes de calcular la firma.
        if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return new Response('Too large', { status: 422 });
        const raw = await request.text();
        if (raw.length > MAX_BODY) return new Response('Too large', { status: 422 });
        const ok = await verifyBridgeSignature(raw, request.headers.get('x-timestamp'), request.headers.get('x-signature'), process.env['BRIDGE_HMAC_SECRET'] ?? '');
        if (!ok) return new Response('Unauthorized', { status: 401 });
        let body: unknown;
        try { body = JSON.parse(raw); } catch { return new Response('Bad JSON', { status: 400 }); }
        const head = z.object({ event: z.string(), line: z.string() }).safeParse(body);
        if (!head.success) return new Response('Missing event or line', { status: 400 });
        const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
        const ingest = await import('@/lib/ingest.server');
        try {
          const lines = await db.from('whatsapp_lines').select('id,org_id,phone,display_name,bridge_session_id').is('deleted_at', null);
          if (lines.error) throw new Error(lines.error.message);
          const line = lines.data.find((l) => bridgeLineId(l) === head.data.line);
          if (!line) return new Response('Unknown line', { status: 404 });
          switch (head.data.event) {
            case 'message_upsert': await ingest.ingestMessage(db, line, ingest.messageEvent.parse(body)); break;
            case 'message_ack': await ingest.ingestAck(db, line, ingest.ackEvent.parse(body)); break;
            case 'call': await ingest.ingestCall(db, line, ingest.callEvent.parse(body)); break;
            case 'chat_batch': await ingest.ingestBatch(db, line, ingest.batchEvent.parse(body)); break;
            case 'connection_update': {
              const event = connectionEvent.parse(body);
              const closed = event.state === 'logged_out' || event.state === 'banned';
              // El QR no se guarda: la base deja leer la línea a su asesor, y quien tenga el QR puede vincularse.
              const r = await db.from('whatsapp_lines').update({ status: event.state, last_qr: null, ...(closed ? { send_enabled: false } : {}) }).eq('id', line.id);
              if (r.error) throw new Error(r.error.message);
              // Sin sesión, sus chats salen de la Bandeja (siguen en Clientes).
              if (event.state === 'logged_out') await ingest.hideLineChats(db, line.id);
              const phone = event.phone?.replace(/^57(?=\d{10}$)/, '');
              if (phone && phone !== line.phone) {
                const p = await db.from('whatsapp_lines').update({ phone }).eq('id', line.id);
                if (p.error) console.error(`[wa-ingest] El número vinculado ya está en otra línea (${p.error.code})`);
              }
              break;
            }
            case 'heartbeat': {
              const { state, ...beat } = heartbeatEvent.parse(body);
              const r = await db.from('whatsapp_lines').update({ last_heartbeat_at: new Date().toISOString(), heartbeat: { ...beat, last_event_at: beat.last_event_at ?? null, bridge_version: beat.bridge_version ?? null }, ...(state ? { status: state } : {}) }).eq('id', line.id);
              if (r.error) throw new Error(r.error.message);
              await ingest.refreshStale(db, line);
              if (state === 'online' && beat.queue_len === 0) await ingest.settleUnconfirmed(db, line);
              break;
            }
            // No guarda nada: es la señal para redactar y para enviar lo que venció.
            case 'ai_tick': return Response.json({ ok: true, ...(await (await import('@/lib/ai-autopilot.server')).tick(db, line)) });
            default: return new Response('Event not supported', { status: 501 });
          }
          return Response.json({ ok: true });
        } catch (error) {
          // Nunca registrar el contenido: solo el tipo de evento y la causa.
          if (error instanceof z.ZodError) {
            console.error(`[wa-ingest] ${head.data.event} con formato inválido: ${error.issues.map((i) => i.path.join('.')).join(', ')}`);
            return new Response('Invalid event', { status: 400 });
          }
          if (error instanceof ingest.RejectedEvent) {
            console.error(`[wa-ingest] ${head.data.event} rechazado por la base (${error.message})`);
            return new Response('Rejected', { status: 422 });
          }
          console.error(`[wa-ingest] ${head.data.event} no se guardó: ${error instanceof Error ? error.message : 'error'}`);
          return new Response('Try again', { status: 503 });
        }
      },
    },
  },
});
