import { createFileRoute } from '@tanstack/react-router';
import { Lines } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/lineas')({ head: () => pageHead('Líneas de WhatsApp', 'Consulta las líneas y el estado de conexión de tus asesores de ALVAGARA.'), component: () => <Lines /> });
