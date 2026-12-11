import { createFileRoute } from '@tanstack/react-router';
import { Customers } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/seguimiento')({ head: () => pageHead('Seguimiento', 'Prioriza los clientes que necesitan seguimiento del equipo ALVAGARA.'), component: () => <Customers mode="seguimiento" /> });
