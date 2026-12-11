import { createFileRoute } from '@tanstack/react-router';
import { Customers } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/clientes')({ head: () => pageHead('Clientes', 'Consulta la base de clientes y sus conversaciones de ALVAGARA.'), component: Customers });
