import { createFileRoute } from '@tanstack/react-router';
import { Settings } from '@/components/crm/settings';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/configuracion')({ head: () => pageHead('Configuración', 'Reglas, horarios y seguridad del respondo.'), component: () => <Settings /> });
