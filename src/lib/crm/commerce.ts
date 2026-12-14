import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Result } from '@/lib/commerce';
import { getPeople } from '@/lib/commerce.functions';
import { useAuth } from './auth';
import { formatPhone, PAGE } from './data';
import { demoConversations } from './demo';

export const shortDate = (iso: string) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });

/** Sin sesión o en «Ver como» nada se puede cambiar. */
export function useCanEdit() {
  const { user, viewAs } = useAuth();
  return !!user && !viewAs;
}

/** Ejecuta una acción del servidor, avisa el resultado y refresca todo lo comercial. Devuelve true si se guardó. */
export function useSave() {
  const client = useQueryClient();
  return async <T,>(request: Promise<Result<T>>, done?: string) => {
    const r = await request.catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' }));
    if (!r.ok) toast.error(r.error);
    else if (done) toast.success(done);
    for (const key of ['crm-conversations', 'crm-tasks', 'crm-history', 'crm-notes', 'crm-contact', 'crm-contacts', 'crm-calls', 'crm-messages']) void client.invalidateQueries({ queryKey: [key] });
    return r.ok;
  };
}

/** Personas activas del equipo, para asignar y para mostrar nombres. */
export function usePeople() {
  const { user, profileReady } = useAuth();
  const load = useServerFn(getPeople);
  const query = useQuery({
    queryKey: ['crm-people', user?.id], enabled: !!user && profileReady, staleTime: 5 * 60_000,
    queryFn: async () => { const r = await load(); if (!r.ok) throw new Error(r.error); return r.data; },
  });
  const people = query.data ?? [];
  return { people, nameOf: (id: string | null) => (id ? people.find((p) => p.id === id)?.name ?? 'Otra persona' : 'Sin asignar') };
}

// ---------- Seguimientos ----------
export interface Task {
  id: string; title: string; dueAt: string | null; assignedTo: string | null; done: boolean;
  contacted: string | null; contactedAt: string | null; notes: string | null; chatId: string | null; contactId: string | null; customer: string | null;
}
export interface TaskView { chatId?: string; contactId?: string; assignedTo?: string; done?: boolean }
export function useTasks(view: TaskView = {}, enabled = true) {
  const { user, profileReady } = useAuth();
  const query = useQuery({
    queryKey: ['crm-tasks', user?.id, view], enabled: !!user && profileReady && enabled, refetchInterval: 60_000,
    queryFn: async () => {
      let request = supabase.from('tasks').select('id,title,due_at,assigned_to,done,contacted,contacted_at,result_notes,conversation_id,contact_id,contacts(display_name,phone)').eq('done', view.done ?? false);
      if (view.chatId) request = request.eq('conversation_id', view.chatId);
      if (view.contactId) request = request.eq('contact_id', view.contactId);
      if (view.assignedTo) request = request.eq('assigned_to', view.assignedTo);
      const r = await request.order('due_at', { ascending: !view.done, nullsFirst: false }).limit(300);
      if (r.error) throw r.error;
      return r.data.map((t): Task => ({
        id: t.id, title: t.title, dueAt: t.due_at, assignedTo: t.assigned_to, done: t.done ?? false, contacted: t.contacted, contactedAt: t.contacted_at, notes: t.result_notes, chatId: t.conversation_id, contactId: t.contact_id,
        customer: t.contacts ? t.contacts.display_name ?? formatPhone(t.contacts.phone) : null,
      }));
    },
  });
  return { tasks: query.data ?? [], isLoading: !!user && query.isLoading && enabled, error: query.error };
}

const endOfToday = (now: number) => { const local = new Date(now - 5 * 3_600_000); return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, 5); };
export type Due = 'Vencidos' | 'Hoy' | 'Próximos' | 'Sin fecha';
export function dueGroup(dueAt: string | null, now = Date.now()): Due {
  if (!dueAt) return 'Sin fecha';
  const due = Date.parse(dueAt);
  return due <= now ? 'Vencidos' : due < endOfToday(now) ? 'Hoy' : 'Próximos';
}

// ---------- Historial de etapas ----------
export function useStageHistory(chatId: string | undefined) {
  const { user, profileReady } = useAuth();
  return useQuery({
    queryKey: ['crm-history', chatId], enabled: !!user && profileReady && !!chatId,
    queryFn: async () => {
      const r = await supabase.from('stage_history').select('id,from_stage,to_stage,source,evidence,by_user,at').eq('conversation_id', chatId!).order('id', { ascending: false }).limit(50);
      if (r.error) throw r.error;
      return r.data;
    },
  });
}

// ---------- Clientes ----------
export interface CustomerChat { id: string; lineId: string; stage: string; lastT: string | null; assignedTo: string | null; preview: string | null }
export interface Customer {
  id: string; name: string; phone: string; email: string | null; cities: string[]; tags: string[]; wholesale: boolean; doNotContact: boolean; chats: CustomerChat[];
}
const FIELDS = 'id,display_name,phone,email,cities,tags,wholesale,do_not_contact,conversations(id,line_id,stage,last_t,assigned_to,last_message_preview)';
interface Row {
  id: string; display_name: string | null; phone: string | null; email: string | null; cities: string[] | null; tags: string[] | null; wholesale: boolean | null; do_not_contact: boolean | null;
  conversations: { id: string; line_id: string; stage: string; last_t: string | null; assigned_to: string | null; last_message_preview: string | null }[];
}
const toCustomer = (c: Row): Customer => ({
  id: c.id, name: c.display_name && c.display_name !== c.phone ? c.display_name : formatPhone(c.phone), phone: formatPhone(c.phone), email: c.email || null, cities: c.cities ?? [], tags: c.tags ?? [], wholesale: c.wholesale ?? false, doNotContact: c.do_not_contact ?? false,
  chats: c.conversations.map((v) => ({ id: v.id, lineId: v.line_id, stage: v.stage, lastT: v.last_t, assignedTo: v.assigned_to, preview: v.last_message_preview })).sort((a, b) => (b.lastT ?? '').localeCompare(a.lastT ?? '')),
});
const demoCustomers = demoConversations.map((c): Customer => ({ id: c.id, name: c.name, phone: c.phone, email: c.email, cities: [c.city], tags: c.tags, wholesale: false, doNotContact: false, chats: [{ id: c.id, lineId: c.lineId, stage: c.stage, lastT: null, assignedTo: null, preview: c.preview }] }));

export function useCustomers(search: string, limit = PAGE) {
  const { user, profileReady, demo } = useAuth();
  const query = useQuery({
    queryKey: ['crm-contacts', user?.id, search, limit], enabled: !!user && profileReady, placeholderData: keepPreviousData,
    queryFn: async () => {
      let request = supabase.from('contacts').select(FIELDS, { count: 'exact' }).is('deleted_at', null);
      const term = search.replace(/[%_,(){}"\\*]/g, ' ').replace(/\s+/g, ' ').trim(); // Sin símbolos con significado en la consulta.
      const digits = /^[\d\s+-]+$/.test(term) ? term.replace(/\D/g, '') : '';
      if (term) request = request.or(`display_name.ilike.%${term}%,email.ilike.%${term}%,tags.cs.{"${term}"},cities.cs.{"${term}"}${digits ? `,phone.ilike.%${digits}%` : ''}`);
      const r = await request.order('display_name').order('id').limit(limit);
      if (r.error) throw r.error;
      return { customers: r.data.map(toCustomer), total: r.count ?? r.data.length };
    },
  });
  if (!user) {
    const term = search.trim().toLowerCase();
    const all = demo ? demoCustomers.filter((c) => [c.name, c.phone, ...c.tags, ...c.cities].join(' ').toLowerCase().includes(term)) : [];
    return { customers: all.slice(0, limit), total: all.length, isLoading: false, error: null };
  }
  return { customers: query.data?.customers ?? [], total: query.data?.total ?? 0, isLoading: query.isLoading, error: query.error };
}

export function useCustomer(id: string) {
  const { user, profileReady } = useAuth();
  const query = useQuery({
    queryKey: ['crm-contact', id], enabled: !!user && profileReady,
    queryFn: async () => {
      const r = await supabase.from('contacts').select(FIELDS).eq('id', id).maybeSingle();
      if (r.error) throw r.error;
      return r.data ? toCustomer(r.data) : null;
    },
  });
  return user ? query : { data: demoCustomers.find((c) => c.id === id) ?? null, error: null, isLoading: false };
}
