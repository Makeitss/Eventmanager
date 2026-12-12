import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/lineas')({ beforeLoad: () => { throw redirect({ to: '/app/lineas', statusCode: 301 }); } });
