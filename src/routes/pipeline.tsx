import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/pipeline')({ beforeLoad: () => { throw redirect({ to: '/app/pipeline', statusCode: 301 }); } });
