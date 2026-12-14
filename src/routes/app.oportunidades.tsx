import { createFileRoute } from '@tanstack/react-router';
import { Opportunities } from '@/components/crm/commerce-pages';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/oportunidades')({ head: () => pageHead('Oportunidades de cierre', 'Clientes de respondo más cerca de comprar.'), component: () => <Opportunities /> });
