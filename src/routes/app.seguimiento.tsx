import { createFileRoute } from '@tanstack/react-router';
import { Customers } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/seguimiento')({ head: () => pageHead('Seguimiento', 'Prioriza las conversaciones de respondo que necesitan atención.'), component: () => <Customers mode="seguimiento" /> });
