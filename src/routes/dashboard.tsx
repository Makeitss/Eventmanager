import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/dashboard')({ head: () => pageHead('Dashboard', 'Monitorea las conversaciones y la atención de cada asesor de ALVAGARA.'), component: Dashboard });
