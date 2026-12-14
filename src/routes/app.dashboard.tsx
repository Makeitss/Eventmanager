import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '@/components/crm/dashboard';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/dashboard')({ head: () => pageHead('Dashboard', 'Indicadores de conversaciones y del equipo de respondo.'), component: () => <Dashboard /> });
