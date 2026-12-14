import { createFileRoute } from '@tanstack/react-router';
import { FollowUp } from '@/components/crm/commerce-pages';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/seguimiento')({ head: () => pageHead('Seguimiento', 'Prioriza las conversaciones de respondo que necesitan atención.'), component: () => <FollowUp /> });
