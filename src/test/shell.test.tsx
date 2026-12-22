// El marco del CRM no se asoma mientras se abre o se cierra la sesión.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ auth: {} as Record<string, unknown> }));
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: unknown }) => <a href="/">{children as string}</a>, useRouterState: () => '/app' }));
vi.mock('@/lib/crm/auth', () => ({ useAuth: () => state.auth }));
vi.mock('@/lib/crm/data', () => ({ useLines: () => [], useLiveUpdates: () => {} }));
vi.mock('@/components/crm/topbar-menus', () => ({ Help: () => null, Notifications: () => null }));
vi.mock('@/components/crm/first-password', () => ({ FirstPassword: () => null }));
import { CrmShell } from '@/components/crm/shell';

window.matchMedia = (() => ({ matches: false })) as never;
const user = { id: 'u', email: 'a@b.co', app_metadata: {}, user_metadata: {} };
const base = { user, ready: true, profileReady: true, leaving: false, error: '', role: 'admin', viewAs: null, signOut: async () => {}, setViewAs: () => {} };
const show = (auth: object) => { state.auth = { ...base, ...auth }; render(<CrmShell>contenido</CrmShell>); };
afterEach(cleanup);

it.each([['al cargar', { ready: false, user: null, profileReady: false }, /Abriendo tu CRM/], ['al entrar', { profileReady: false }, /Abriendo tu CRM/], ['al salir', { leaving: true }, /Cerrando sesión/]])('%s solo se ve Respi', (_name, auth, text) => {
  show(auth); expect(screen.getByRole('status')).toHaveTextContent(text); expect(screen.queryByText('ALVAGARA')).toBeNull(); expect(screen.queryByText('contenido')).toBeNull(); expect(screen.queryByText('Inicia sesión para continuar')).toBeNull();
});
it('con la sesión lista muestra el CRM, y sin sesión pide entrar', () => { show({}); expect(screen.getByText('ALVAGARA')).toBeInTheDocument(); expect(screen.getByText('contenido')).toBeInTheDocument(); cleanup(); show({ user: null }); expect(screen.getByText('Inicia sesión para continuar')).toBeInTheDocument(); });
it('si el perfil falla se ve el motivo, no una carga eterna', () => { show({ profileReady: false, error: 'Tu cuenta está desactivada' }); expect(screen.getByText('Tu cuenta está desactivada')).toBeInTheDocument(); });
