import { createFileRoute } from '@tanstack/react-router';
import { Customers } from '@/components/crm/commerce-pages';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/clientes')({ head: () => pageHead('Clientes', 'La base de contactos de respondo en un solo lugar.'), component: () => <Customers /> });
