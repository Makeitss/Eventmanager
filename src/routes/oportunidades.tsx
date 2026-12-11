import { createFileRoute } from '@tanstack/react-router';
import { Customers } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/oportunidades')({ head: () => pageHead('Oportunidades de cierre', 'Identifica las oportunidades comerciales de ALVAGARA.'), component: () => <Customers mode="oportunidades" /> });
