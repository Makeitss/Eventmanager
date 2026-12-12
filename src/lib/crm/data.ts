import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './auth';
import { demoConversations, type Conversation } from './demo';
export function useConversations() {
 const { user, profileReady, demo } = useAuth();
 const query = useQuery({ queryKey: ['crm-conversations', user?.id], enabled: !!user && profileReady, queryFn: async (): Promise<Conversation[]> => {
  const result = await supabase.from('conversations').select('id,stage,last_message_preview,last_t,unread_count,waiting,waiting_sec,temperature,prices,opportunity_score,contacts(saved_name,phone,cities,tags),whatsapp_lines(display_name),messages(body,from_me,t)').order('last_t', { ascending: false }).limit(50);
  if (result.error) throw result.error;
  return (result.data ?? []).map(c => ({ id: c.id, name: c.contacts?.saved_name ?? 'Oculto por WhatsApp', phone: c.contacts?.phone ?? 'Oculto por WhatsApp', city: c.contacts?.cities?.[0] ?? 'Sin ciudad', advisor: c.whatsapp_lines?.display_name?.split(' · ')[0] ?? 'Sin asignar', stage: c.stage, preview: c.last_message_preview ?? '', time: c.last_t ? new Date(c.last_t).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' }) : '—', unread: c.unread_count ?? 0, waiting: c.waiting ?? false, minutes: Math.floor((c.waiting_sec ?? 0) / 60), temperature: c.temperature ?? 'tibio', price: c.prices?.[0] ?? 0, score: c.opportunity_score ?? 0, tags: c.contacts?.tags ?? [], messages: (c.messages ?? []).sort((a,b) => a.t.localeCompare(b.t)).map(m => ({ body: m.body ?? '[Adjunto]', out: m.from_me, time: new Date(m.t).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit',timeZone:'America/Bogota'}) })) }));
 }});
 return { conversations: user ? query.data ?? [] : demo ? demoConversations : [], isLoading: !!user && query.isLoading && profileReady, error: query.error };
}
