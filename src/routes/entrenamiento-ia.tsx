import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/entrenamiento-ia')({ beforeLoad: () => { throw redirect({ to: '/app/entrenamiento', statusCode: 301 }); } });
