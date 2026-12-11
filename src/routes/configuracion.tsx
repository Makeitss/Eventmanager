import { createFileRoute } from '@tanstack/react-router';
import { Settings } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/configuracion')({ head: () => pageHead('Configuración', 'Gestiona los tiempos de atención y las reglas de seguridad de ALVAGARA CRM.'), component: Settings });
