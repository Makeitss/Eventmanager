import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/bandeja')({ beforeLoad: () => { throw redirect({ to: '/app', statusCode: 301 }); } });
