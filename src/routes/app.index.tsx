import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { Inbox } from '@/components/crm/inbox';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/')({ validateSearch: z.object({ chat: z.string().optional().catch(undefined) }), head: () => pageHead('Bandeja de conversaciones', 'Gestiona las conversaciones, clientes y oportunidades de WhatsApp de respondo en un espacio compartido.'), component: Inbox });
