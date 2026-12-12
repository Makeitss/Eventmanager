import { createFileRoute } from '@tanstack/react-router';
import { Inbox } from '@/components/crm/inbox';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/')({ head: () => pageHead('Bandeja de conversaciones', 'Gestiona las conversaciones, clientes y oportunidades de WhatsApp de ALVAGARA en un espacio compartido.'), component: Inbox });
