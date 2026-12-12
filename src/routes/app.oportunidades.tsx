import { createFileRoute } from '@tanstack/react-router';
import { Customers } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/oportunidades')({ head: () => pageHead('Oportunidades de cierre', 'Clientes de respondo más cerca de comprar.'), component: () => <Customers mode="oportunidades" /> });
