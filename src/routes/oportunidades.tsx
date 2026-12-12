import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/oportunidades')({ beforeLoad: () => { throw redirect({ to: '/app/oportunidades', statusCode: 301 }); } });
