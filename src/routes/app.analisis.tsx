import { createFileRoute } from '@tanstack/react-router';
import { Analysis } from '@/components/crm/analysis';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/analisis')({ head: () => pageHead('Análisis', 'Informes del equipo y de la operación para el administrador de respondo.'), component: () => <Analysis /> });
