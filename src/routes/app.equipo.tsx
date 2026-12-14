import { createFileRoute } from '@tanstack/react-router';
import { Team } from '@/components/crm/team';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/equipo')({ head: () => pageHead('Equipo', 'Crea las cuentas de tu equipo en respondo y decide qué líneas atiende cada persona.'), component: Team });
