import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/entrenamiento')({ beforeLoad: () => { throw redirect({ to: '/app/entrenamiento', statusCode: 301 }); } });
