import { keepPreviousData, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ALERT_DEFAULTS, businessSeconds, DEFAULT_CONFIG, TYPE_LABEL, type Config } from '@/lib/analysis/rules';
import { callInfo, describeCall } from '@/lib/calls';
import { CUSTOMERS_ONLY } from '@/lib/monitor';
import { useAuth } from './auth';
import { type ChatMessage, type Conversation } from './models';

export const PAGE = 50;
const ZONE = 'America/Bogota';
const clock = (iso: string) => new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: ZONE });
const dayKey = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: ZONE });
/** "Hoy", "Ayer" o la fecha. */
export function dayLabel(iso: string, now = new Date()) {
  const key = dayKey(new Date(iso));
  if (key === dayKey(now)) return 'Hoy';
  if (key === dayKey(new Date(now.getTime() - 86_400_000))) return 'Ayer';
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONE });
}
/** Con indicativo: los números colombianos guardados sin él (10 dígitos) reciben el 57. */
export function formatPhone(phone: string | null | undefined) {
  if (!phone) return 'Oculto por WhatsApp';
  const digits = phone.replace(/\D/g, '').replace(/^(?=3\d{9}$)/, '57');
  return digits.replace(/^57(\d{3})(\d{3})(\d{4})$/, '57 $1 $2 $3').replace(/^/, '+');
}
// La base guarda desde cuándo espera el cliente; los minutos siguen corriendo en pantalla, en horario laboral.
const waitingMinutes = (since: string | null, stored: number | null, config: Config) => Math.floor((since ? businessSeconds(Date.parse(since) / 1000, Date.now() / 1000, config) : stored ?? 0) / 60);

// ---------- Ajustes del equipo ----------
type Rules = Pick<Required<Config>, 'sla_minutes' | 'cold_after_hours'> & { business_hours: { start: string; end: string; days: number[] } };
export interface AlertRules { enabled: boolean; onlyBusinessHours: boolean; waitMinutes: number; repeatMinutes: number; ignoreAfterHours: number; staleLineMinutes: number }
/** Respi atiende sola: su cuenta y, si se eligieron, sus líneas (vacío = todas las suyas). */
export interface RespiAlone { advisorId: string; lines: string[] }
export interface OrgSettings { config: Rules; alerts: AlertRules; retentionDays: number; pausedLines: string[]; respi: RespiAlone | null; /** Respi está apagada: no contesta sola. */ respiOff: boolean }
const record = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const orgSettings = (userId: string | undefined) => queryOptions({
  queryKey: ['crm-org', userId], staleTime: 5 * 60_000,
  queryFn: async (): Promise<OrgSettings> => {
    const r = await supabase.from('org_settings').select('business_hours,sla_minutes,cold_after_hours,retention_days,alerts,ai').single();
    if (r.error) throw r.error;
    const hours = record(r.data.business_hours); const a = record(r.data.alerts); const base = DEFAULT_CONFIG.business_hours; const lines = record(r.data.ai)['paused_lines'];
    const alone = record(record(r.data.ai)['alone']); const chosen = Array.isArray(alone['lines']) ? alone['lines'].map((l) => record(l)['lineId']).filter((x): x is string => typeof x === 'string') : [];
    const amount = (key: 'wait_minutes' | 'repeat_minutes' | 'ignore_after_hours' | 'stale_line_minutes') => (typeof a[key] === 'number' ? a[key] : ALERT_DEFAULTS[key]);
    return {
      config: {
        sla_minutes: r.data.sla_minutes, cold_after_hours: r.data.cold_after_hours,
        business_hours: typeof hours['start'] === 'string' && typeof hours['end'] === 'string' && Array.isArray(hours['days']) ? { start: hours['start'], end: hours['end'], days: hours['days'].filter((x): x is number => typeof x === 'number') } : base,
      },
      alerts: { enabled: a['enabled'] !== false, onlyBusinessHours: a['only_business_hours'] !== false, waitMinutes: amount('wait_minutes'), repeatMinutes: amount('repeat_minutes'), ignoreAfterHours: amount('ignore_after_hours'), staleLineMinutes: amount('stale_line_minutes') },
      retentionDays: r.data.retention_days ?? 730, pausedLines: Array.isArray(lines) ? lines.filter((x): x is string => typeof x === 'string') : [],
      respiOff: record(r.data.ai)['off'] === true,
      respi: alone['enabled'] === true && typeof alone['advisorId'] === 'string' ? { advisorId: alone['advisorId'], lines: chosen } : null,
    };
  },
});
/** Horario, alertas y líneas donde Respi está en pausa. undefined mientras carga o sin sesión. */
export function useOrgSettings() {
  const { user, profileReady } = useAuth();
  return useQuery({ ...orgSettings(user?.id), enabled: !!user && profileReady }).data;
}

// ---------- Tiempo real ----------
let connected = false;
const listeners = new Set<() => void>();
const setConnected = (value: boolean) => { if (connected !== value) { connected = value; listeners.forEach((l) => l()); } };
/** Con tiempo real activo se consulta de vez en cuando por seguridad; sin él, cada 15 segundos. */
function usePolling() {
  const [, refresh] = useState(0);
  useEffect(() => { const l = () => refresh((n) => n + 1); listeners.add(l); return () => void listeners.delete(l); }, []);
  return connected ? 90_000 : 15_000;
}
/** Una sola suscripción para todo el CRM. La RLS decide qué cambios recibe cada usuario. */
export function useLiveUpdates() {
  const { user, profileReady } = useAuth();
  const client = useQueryClient();
  const id = profileReady ? user?.id : undefined;
  useEffect(() => {
    if (!id) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const chats = new Set<string>();
    // Varios avisos seguidos (mensaje, análisis, estado) se juntan en una sola consulta.
    const refresh = (chat?: string) => {
      if (chat) chats.add(chat);
      timer ??= setTimeout(() => {
        timer = undefined;
        void client.invalidateQueries({ queryKey: ['crm-conversations'] });
        for (const c of chats) void client.invalidateQueries({ queryKey: ['crm-messages', c] });
        chats.clear();
      }, 400);
    };
    const channel = supabase.channel('crm-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p) => refresh((p.new as { conversation_id?: string }).conversation_id))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ai_drafts' }, (p) => void client.invalidateQueries({ queryKey: ['crm-draft', (p.new as { conversation_id?: string }).conversation_id] }))
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') { refresh(); void client.invalidateQueries({ queryKey: ['crm-messages'] }); } // Lo que pasó mientras no había conexión.
      });
    return () => { clearTimeout(timer); setConnected(false); void supabase.removeChannel(channel); };
  }, [id, client]);
}

// ---------- Líneas ----------
export interface Line { id: string; name: string; status: string; sendEnabled: boolean; mine: boolean; lastBeat: string | null }
export function useLines() {
  const { user, profileReady, viewAs } = useAuth();
  const query = useQuery({
    queryKey: ['crm-lines', user?.id], enabled: !!user && profileReady, refetchInterval: 30_000,
    queryFn: async () => {
      const r = await supabase.from('whatsapp_lines').select('id,display_name,phone,status,send_enabled,advisor_id,last_heartbeat_at,line_members(user_id)').is('deleted_at', null).order('display_name');
      if (r.error) throw r.error;
      return r.data.map((l): Line => ({ id: l.id, name: (l.display_name ?? l.phone).split(' · ')[0]!, status: l.status as string, sendEnabled: l.send_enabled, lastBeat: l.last_heartbeat_at, mine: l.advisor_id === user!.id || l.line_members.some((m) => m.user_id === user!.id) }));
    },
  });
  const lines = query.data ?? [];
  return viewAs ? lines.filter((l) => viewAs.lineIds.includes(l.id)) : lines;
}

// ---------- Conversaciones ----------
export type Filter = 'Todas' | 'Mías' | 'Respi' | 'Esperando' | 'Sin leer' | 'Frías';
export interface View { filter?: Filter; lineId?: string; search?: string; limit?: number; chat?: string; /** Bandeja: sin los chats de líneas con la sesión cerrada o eliminadas. */ inbox?: boolean; sort?: 'puntaje' | 'prioridad'; minScore?: number }
const CLOSED = ['Venta cerrada', 'Perdido'];

/** Lo que leyó la IA. `stale`: llegaron mensajes después. */
function reviewOf(c: { ai_summary: unknown; ai_summary_t: string | null; last_t: string | null }) {
  const a = record(c.ai_summary); if (typeof a['resumen'] !== 'string') return null;
  return { summary: a['resumen'], next: typeof a['siguiente_paso'] === 'string' ? a['siguiente_paso'] : '', stale: !!c.last_t && !!c.ai_summary_t && Date.parse(c.last_t) > Date.parse(c.ai_summary_t) };
}
/** Filtra y busca en la base, no solo en lo que ya está en pantalla. `total` cuenta todo lo que coincide. */
export function useConversations(view: View = {}, enabled = true) {
  const { user, profileReady, viewAs } = useAuth();
  const refetchInterval = usePolling();
  const client = useQueryClient();
  const lines = useLines();
  const mineIds = view.filter === 'Mías' ? lines.filter((l) => l.mine).map((l) => l.id) : [];
  // Los chats que atiende Respi van en su propia pestaña de la Bandeja, no mezclados con los demás.
  const org = useOrgSettings(); const respi = view.inbox ? org?.respi?.advisorId ?? null : null;
  const limit = view.limit ?? 500;
  const query = useQuery({
    queryKey: ['crm-conversations', user?.id, viewAs?.id, { ...view, limit, mineIds, respi }], enabled: !!user && profileReady && enabled, refetchInterval,
    // Al filtrar o buscar se conserva la lista anterior mientras llega la nueva; nunca la de otro usuario.
    placeholderData: (previous, previousQuery) => (!view.chat && previousQuery?.queryKey[1] === user?.id && previousQuery?.queryKey[2] === viewAs?.id ? keepPreviousData(previous) : undefined),
    queryFn: async () => {
      let request = supabase.from('conversations').select('id,line_id,contact_id,assigned_to,stage,stage_source,follow_up_priority,stage_evidence,auto_summary,ai_summary,ai_summary_t,metrics,wholesale,products,models,payments,prices,last_message_preview,first_t,last_t,unread_count,waiting,waiting_since,waiting_sec,cold,temperature,opportunity_score,contacts(display_name,phone,email,cities,tags,do_not_contact),whatsapp_lines(display_name)', { count: 'exact' });
      // Los mismos chats que la RLS le permite a ese asesor: los asignados a él y los de sus líneas.
      const belongsTo = (id: string, lineIds: string[]) => { request = lineIds.length ? request.or(`assigned_to.eq.${id},line_id.in.(${lineIds.join(',')})`) : request.eq('assigned_to', id); };
      if (viewAs) belongsTo(viewAs.id, viewAs.lineIds);
      else if (view.filter === 'Mías') belongsTo(user!.id, mineIds);
      if (view.filter === 'Respi') request = respi ? request.eq('assigned_to', respi) : request.eq('id', '00000000-0000-0000-0000-000000000000');
      // Al buscar se encuentra todo; si no, lo de Respi solo sale en su pestaña.
      else if (respi && !view.chat && !(view.search ?? '').trim()) request = request.or(`assigned_to.is.null,assigned_to.neq.${respi}`);
      if (view.filter === 'Esperando') request = request.eq('waiting', true);
      if (view.filter === 'Sin leer') request = request.gt('unread_count', 0);
      if (view.filter === 'Frías') request = request.or('cold.eq.true,temperature.eq.frío');
      if (view.lineId) request = request.eq('line_id', view.lineId);
      if (view.chat) request = request.eq('id', view.chat);
      if (view.inbox) request = request.is('hidden_at', null);
      else if (!view.chat) request = request.or(CUSTOMERS_ONLY); // Los números internos no son clientes.
      // Oportunidades y Seguimiento: solo ventas abiertas.
      if (view.sort) request = request.not('stage', 'in', `(${CLOSED.map((s) => `"${s}"`).join(',')})`);
      if (view.sort === 'puntaje') request = request.gte('opportunity_score', view.minScore ?? 0).order('opportunity_score', { ascending: false });
      if (view.sort === 'prioridad') request = request.not('follow_up_priority', 'is', null).order('follow_up_priority');
      // Sin los símbolos que tienen significado en la consulta.
      const term = (view.search ?? '').replace(/[%_,()"\\*]/g, ' ').replace(/\s+/g, ' ').trim();
      if (term) {
        const digits = /^[\d\s+-]+$/.test(term) ? term.replace(/\D/g, '') : '';
        const people = await supabase.from('contacts').select('id').or(`display_name.ilike.%${term}%${digits ? `,phone.ilike.%${digits}%` : ''}`).limit(100);
        if (people.error) throw people.error;
        const ids = people.data.map((p) => p.id);
        request = request.or(`last_message_preview.ilike.%${term}%,auto_summary.ilike.%${term}%${ids.length ? `,contact_id.in.(${ids.join(',')})` : ''}`);
      }
      const result = await request.order('last_t', { ascending: false, nullsFirst: false }).order('id').limit(limit);
      if (result.error) throw result.error;
      // Sin los ajustes se usa el horario normal: la lista de chats nunca espera por ellos.
      const config = (await client.ensureQueryData(orgSettings(user!.id)).catch(() => null))?.config ?? DEFAULT_CONFIG;
      const rows = result.data.map((c): Conversation => ({
        id: c.id, lineId: c.line_id, contactId: c.contact_id, assignedTo: c.assigned_to, manualStage: c.stage_source === 'manual', priority: c.follow_up_priority, name: c.contacts?.phone && c.contacts.display_name === c.contacts.phone ? formatPhone(c.contacts.phone) : c.contacts?.display_name ?? 'Oculto por WhatsApp', phone: formatPhone(c.contacts?.phone), email: c.contacts?.email || null, city: c.contacts?.cities?.[0] ?? 'Sin ciudad',
        advisor: c.whatsapp_lines?.display_name?.split(' · ')[0] ?? 'Sin asignar', doNotContact: c.contacts?.do_not_contact ?? false,
        stage: c.stage, stageEvidence: c.stage_evidence || null, summary: c.auto_summary || null, byAi: c.stage_source === 'IA', review: reviewOf(c), ad: typeof record(c.metrics)['ad'] === 'string' ? record(c.metrics)['ad'] as string : null, wholesale: c.wholesale ?? false, products: c.products ?? [], models: c.models ?? [], payments: c.payments ?? [], prices: c.prices ?? [],
        preview: c.last_message_preview ?? '', time: c.last_t ? (dayLabel(c.last_t) === 'Hoy' ? clock(c.last_t) : dayLabel(c.last_t) === 'Ayer' ? 'Ayer' : new Date(c.last_t).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: ZONE })) : '—',
        unread: c.unread_count ?? 0, waiting: c.waiting ?? false, minutes: waitingMinutes(c.waiting_since, c.waiting_sec, config), waitingSince: c.waiting_since, firstT: c.first_t, cold: c.cold || c.temperature === 'frío', temperature: c.temperature, score: c.opportunity_score, tags: c.contacts?.tags ?? [],
      }));
      return { rows, total: result.count ?? rows.length };
    },
  });
  return { conversations: query.data?.rows ?? [], total: query.data?.total ?? 0, isLoading: query.isLoading && profileReady && enabled, error: query.error };
}

// ---------- Mensajes ----------
export const messagesKey = (chat: string, userId: string | undefined, limit: number) => ['crm-messages', chat, userId, limit];
export function useMessages(chat: string | undefined, limit: number) {
  const { user, profileReady } = useAuth();
  const refetchInterval = usePolling();
  const query = useQuery({
    queryKey: messagesKey(chat ?? '', user?.id, limit), enabled: !!user && profileReady && !!chat, refetchInterval,
    // Al pedir mensajes anteriores se conserva lo visible, pero nunca se muestra el chat de otro cliente.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === chat ? previous : undefined),
    queryFn: async () => {
      const r = await supabase.from('messages').select('id,client_msg_id,body,type,from_me,t,ack,duration,extra', { count: 'exact' }).eq('conversation_id', chat!).order('t', { ascending: false }).order('created_at', { ascending: false }).limit(limit);
      if (r.error) throw r.error;
      const messages = r.data.map((m): ChatMessage => ({ key: m.client_msg_id ?? m.id, body: m.type === 'call_log' ? describeCall(callInfo(m.extra, m.duration), m.from_me) : m.body || (TYPE_LABEL[m.type] ?? '[adjunto]'), call: m.type === 'call_log', out: m.from_me, time: clock(m.t), day: dayLabel(m.t), ack: m.from_me ? m.ack ?? 1 : null })).reverse();
      return { messages, hasOlder: (r.count ?? 0) > messages.length };
    },
  });
  return { messages: query.data?.messages ?? [], hasOlder: query.data?.hasOlder ?? false, isLoading: query.isLoading, error: query.error };
}

/** Pausa general de envíos (Configuración). */
export function useSendingPaused() {
  const { user, profileReady } = useAuth();
  const query = useQuery({
    queryKey: ['crm-sending', user?.id], enabled: !!user && profileReady, refetchInterval: 30_000,
    queryFn: async () => {
      const r = await supabase.from('org_settings').select('global_send_kill_switch').single();
      if (r.error) throw r.error;
      return r.data.global_send_kill_switch;
    },
  });
  return query.data;
}
