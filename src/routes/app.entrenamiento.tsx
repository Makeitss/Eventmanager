import { createFileRoute } from '@tanstack/react-router';
import { Training } from '@/components/crm/training';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/entrenamiento')({ head: () => pageHead('Entrenamiento IA', 'Entrena la IA de cada asesor de respondo.'), component: () => <Training /> });
