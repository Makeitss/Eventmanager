import { createFileRoute } from '@tanstack/react-router';
import { Ads } from '@/components/crm/ads';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/app/anuncios')({ head: () => pageHead('Anuncios', 'Revisa un anuncio antes de publicarlo en Facebook e Instagram.'), component: () => <Ads /> });
