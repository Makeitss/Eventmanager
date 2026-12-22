// Las pantallas del monitoreo: el tablero abre los chats de cada indicador y Configuración guarda internos y anuncios.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

const { calls, row, report } = vi.hoisted(() => {
  const calls: [string, unknown][] = [];
  const row = { id: 'c1', lineId: 'l1', name: 'Luis Díaz', phone: '+57 300 111 2233', stage: 'Cotizado', byAi: true, evidence: 'busco un iphone', summary: 'Quiere un iPhone 15.', next: 'Confirmar el color.', temperature: 'caliente', lastT: '2026-12-14T15:00:00Z', lastOut: false, unread: 2, waiting: true, waitingSec: 1800, fresh: true, wholesale: false, ad: 'Cotizar iPhone', calls: 1, missed: 1, firstReply: 300, reply: 400, received: 3, sent: 1 };
  const totals = { chats: 7, fresh: 3, waiting: 2, unread: 1, cold: 0, wholesale: 1, firstResponse: 300, response: 400, breaches: 1, missedCalls: 1, calls: 2, callsIn: 1, callsOut: 1, received: 9, sent: 8 };
  const report = { total: totals, lines: { l1: totals }, freshByHour: Array(24).fill(1), answeredByHour: Array(24).fill(1), stages: [['Cotizado', 7]], topics: [['iPhone', 5]], payments: [['Addi', 2]], models: [['iPhone 15', 4]], cities: [['Bogotá', 3]] };
  return { calls, row, report };
});
vi.mock('@tanstack/react-start', async (real) => ({ ...(await real<object>()), useServerFn: (f: unknown) => f }));
vi.mock('@tanstack/react-router', async (real) => ({ ...(await real<object>()), Link: (p: { children: ReactNode; search?: { chat?: string } }) => <a href={`/app?chat=${p.search?.chat ?? ''}`}>{p.children}</a>, useNavigate: () => () => {}, useSearch: () => ({}) }));
vi.mock('@/lib/admin.functions', () => { const f = (name: string, data: unknown) => async (x?: { data: unknown }) => { calls.push([name, x?.data]); return { ok: true, data }; }; return {
  getDashboard: f('dashboard', { report, ads: [{ ad: 'Cotizar iPhone', week: '2026-12-14', chats: 4, kept: 3, wholesale: 0, quoted: 2, manager: 0, credit: 1, visits: 0, sales: 1, silent: 1, firstReply: 5, late: 0 }], partial: false, drafts: { approved: 0, edited: 0, auto: 0, silent: 0, discarded: 0 } }),
  getMonitorChats: f('chats', { rows: [row], total: 1, partial: false }), getMonitorSettings: f('settings', { excluded: ['3001112233'], ads: [{ name: 'Revendedores', text: 'Hola, compro tecnología para revender', wholesale: true }], review: false, hidden: { '3001112233': 2 } }), saveMonitorSettings: f('save', null), getExport: f('export', null), reviewChat: f('review', null) }; });
vi.mock('@/lib/crm/auth', () => ({ useAuth: () => ({ user: { id: 'u' }, profileReady: true, role: 'admin', viewAs: null }) }));
vi.mock('@/lib/crm/data', async (real) => ({ ...(await real<object>()), useLines: () => [{ id: 'l1', name: 'B2C', status: 'online', sendEnabled: true, mine: true, lastBeat: new Date().toISOString() }], useOrgSettings: () => null }));
import { Dashboard } from '@/components/crm/dashboard';
import { MonitorSettings } from '@/components/crm/monitor-settings';

const show = (x: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{x}</QueryClientProvider>);
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never; // Lo usa el interruptor.
afterEach(() => { cleanup(); calls.length = 0; });

it('cada indicador filtra la tabla de conversaciones, y cada cliente abre su chat', async () => {
  Element.prototype.scrollIntoView = () => {}; show(<Dashboard/>);
  expect(await screen.findByText('Luis Díaz')).toBeTruthy(); expect(screen.getByText('Luis Díaz').closest('a')!.getAttribute('href')).toBe('/app?chat=c1');
  for (const t of ['Resultados por anuncio', 'Modelos más pedidos', 'Formas de pago', 'Ciudades', 'Siguiente paso: Confirmar el color.', 'Leído por la IA · caliente', '1 llamada perdida', 'Anuncio: Cotizar iPhone']) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: /^Esperando ahora: 2/ }));
  await waitFor(() => expect(calls.filter(([n]) => n === 'chats').at(-1)![1]).toMatchObject({ only: 'waiting', limit: 50 }));
  fireEvent.change(screen.getByLabelText('Buscar conversaciones'), { target: { value: 'iphone' } });
  await waitFor(() => expect(calls.filter(([n]) => n === 'chats').at(-1)![1]).toMatchObject({ search: 'iphone' }));
});
it('guarda los números internos y los anuncios, también lo que quedó escrito en la caja', async () => {
  show(<MonitorSettings/>); expect(await screen.findByText('2 chats ocultos')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Agregar números o usuarios'), { target: { value: '+57 311 251 9377\n@bodega' } }); fireEvent.click(screen.getByRole('button', { name: 'Quitar 3001112233' })); fireEvent.click(screen.getByLabelText('Revisar los chats con IA'));
  fireEvent.click(screen.getByRole('button', { name: /Guardar monitoreo/ }));
  await waitFor(() => expect(calls.find(([n]) => n === 'save')?.[1]).toEqual({ excluded: ['3112519377', '@bodega'], ads: [{ name: 'Revendedores', text: 'Hola, compro tecnología para revender', wholesale: true }], review: true }));
});
it('no guarda un número incompleto', async () => {
  show(<MonitorSettings/>); fireEvent.change(await screen.findByLabelText('Agregar números o usuarios'), { target: { value: '311' } }); fireEvent.click(screen.getByRole('button', { name: /Guardar monitoreo/ }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/muy corto/); expect(calls.some(([n]) => n === 'save')).toBe(false);
});
