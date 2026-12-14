import { createFileRoute } from '@tanstack/react-router';
import { Pipeline } from '@/components/crm/commerce-pages';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/pipeline')({ head: () => pageHead('Pipeline de ventas', 'Consulta el embudo y las etapas de venta de tus clientes de respondo.'), component: () => <Pipeline /> });
