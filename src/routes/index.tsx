import { createFileRoute } from '@tanstack/react-router';
import { pageHead } from '@/lib/crm/metadata';
import { PublicPage } from '@/components/crm/public-page';
export const Route = createFileRoute('/')({ head: () => pageHead('Respondo · Tu copiloto de WhatsApp', 'Tú supervisas. Respondo contesta. Una bandeja para tu equipo, con Respi como copiloto y cada conversación bajo control.'), component: PublicPage });
