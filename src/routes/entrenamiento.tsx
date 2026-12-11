import { createFileRoute } from '@tanstack/react-router';
import { Training } from '@/components/crm/views';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/entrenamiento')({ head: () => pageHead('Entrenamiento IA', 'Espacio de entrenamiento del copiloto de ALVAGARA para cada asesor.'), component: Training });
