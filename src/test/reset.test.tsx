// «Borrar caché»: solo un administrador, solo con la frase exacta, y solo los datos de clientes de su organización. Datos inventados.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const calls: unknown[] = []; let replies: unknown[] = [];
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f, createServerFn: () => ({ middleware: () => ({ validator: () => ({ handler: () => null }), handler: () => null }) }) }));
vi.mock('@/components/crm/monitor-settings', () => ({ MonitorSettings: () => null })); // Tiene sus propias pruebas.
vi.mock('@/lib/admin.functions', () => ({ saveOrgSettings: vi.fn(), getRetention: async () => ({ ok: true, data: { days: 400, count: 0 } }), purgeOldChats: vi.fn(), countCustomers: async () => ({ ok: true, data: { count: 42 } }), resetCustomers: async (x: { data: unknown }) => { calls.push(x.data); return replies.shift(); } }));
let role = 'admin';
vi.mock('@/lib/crm/auth', () => ({ useAuth: () => ({ user: { id: 'u' }, role }) }));
vi.mock('@/lib/crm/data', () => ({ useOrgSettings: () => null, useSendingPaused: () => false }));
vi.mock('@/lib/crm/commerce', () => ({ shortDate: String, usePeople: () => ({ nameOf: String }) }));
vi.mock('@/lib/send.functions', () => ({ changeGlobalSending: vi.fn() }));
vi.mock('@/components/crm/access-requests', () => ({ AccessRequests: () => null }));
vi.mock('@/integrations/supabase/client', () => { const q: Record<string, unknown> = { then: (ok: (x: object) => void) => ok({ data: [], error: null }) }; for (const k of ['select', 'order', 'limit']) q[k] = () => q; return { supabase: { from: () => q } }; });
import { Settings } from '@/components/crm/settings';
import { resetInput } from '@/lib/admin';
import { resetCustomers } from '@/lib/admin.server';

const page = () => render(<QueryClientProvider client={new QueryClient()}><Settings/></QueryClientProvider>);
afterEach(() => { cleanup(); calls.length = 0; replies = []; role = 'admin'; });

describe('el botón', () => {
  it('solo se activa con la frase exacta', async () => {
    page(); fireEvent.click(screen.getByRole('button', { name: 'Borrar caché' }));
    const box = screen.getByLabelText('Frase de confirmación'), go = screen.getByRole('button', { name: 'Borrar todo' }) as HTMLButtonElement; expect(go.disabled).toBe(true);
    for (const bad of ['borrar', 'Borrar cache', 'borrar caché', 'borrar cache ', ' borrar cache', 'borrar  cache']) { fireEvent.change(box, { target: { value: bad } }); expect(go.disabled, bad).toBe(true); fireEvent.submit(box.closest('form')!); }
    expect(calls).toEqual([]);
    replies = [{ ok: true, data: { left: 2, done: false } }, { ok: true, data: { left: 0, done: false } }, { ok: true, data: { left: 0, done: true } }];
    fireEvent.change(box, { target: { value: 'borrar cache' } }); expect(go.disabled).toBe(false); fireEvent.click(go);
    await waitFor(() => expect(calls).toEqual([true, false, false].map((first) => ({ phrase: 'borrar cache', first })))); await waitFor(() => expect(screen.queryByLabelText('Frase de confirmación')).toBeNull());
  });
  it('si se corta, lo dice y deja repetir', async () => {
    page(); fireEvent.click(screen.getByRole('button', { name: 'Borrar caché' })); replies = [{ ok: false, error: 'Se cortó la conexión.' }];
    fireEvent.change(screen.getByLabelText('Frase de confirmación'), { target: { value: 'borrar cache' } }); fireEvent.click(screen.getByRole('button', { name: 'Borrar todo' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Puede quedar una parte sin borrar/);
  });
  it('un asesor o supervisor no lo ve', () => { role = 'supervisor'; page(); expect(screen.queryByRole('button', { name: 'Borrar caché' })).toBeNull(); });
});

type Row = Record<string, unknown>;
function memory(t: Record<string, Row[]>) {
  const from = (name: string) => {
    const tests: ((r: Row) => boolean)[] = []; let remove = false, head = false, top = Infinity;
    const run = () => { const hit = (t[name] ?? []).filter((r) => tests.every((f) => f(r))).slice(0, top); if (remove) { t[name] = (t[name] ?? []).filter((r) => !hit.includes(r)); if (name === 'conversations') for (const k of ['messages', 'ai_drafts', 'tasks', 'notes']) t[k] = (t[k] ?? []).filter((r) => !hit.some((c) => c['id'] === r['conversation_id'])); } return { data: head ? null : hit, count: hit.length, error: null }; };
    const q: Record<string, unknown> = { select: (_: string, o?: { head?: boolean }) => (head = !!o?.head, q), eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q), in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q), is: (k: string, v: unknown) => (tests.push((r) => (r[k] ?? null) === v), q), order: () => q, limit: (n: number) => (top = n, q), delete: () => (remove = true, q), insert: (v: Row) => { (t[name] ??= []).push(v); return q; }, single: async () => ({ data: run().data?.[0] ?? null, error: null }), maybeSingle: async () => ({ data: run().data?.[0] ?? null, error: null }), then: (ok: (x: object) => void) => ok(run()) };
    return q;
  };
  return { from };
}
const tables = (): Record<string, Row[]> => ({
  profiles: [{ id: 'u', org_id: 'o', active: true }], user_roles: [{ user_id: 'u', role: 'admin' }], whatsapp_lines: [{ id: 'l', org_id: 'o' }, { id: 'l2', org_id: 'otra' }],
  contacts: [...Array.from({ length: 90 }, (_, i) => ({ id: `k${i}`, org_id: 'o' })), { id: 'ajeno', org_id: 'otra' }], conversations: [...Array.from({ length: 90 }, (_, i) => ({ id: `c${i}`, org_id: 'o', contact_id: `k${i}` })), { id: 'cx', org_id: 'otra', contact_id: 'ajeno' }],
  messages: [{ id: 'm', conversation_id: 'c5' }, { id: 'mx', conversation_id: 'cx' }], ai_drafts: [{ id: 'd', conversation_id: 'c5' }], outbound_queue: [{ id: 'q', conversation_id: 'c5' }], notes: [{ id: 'n', contact_id: 'k1' }], data_requests: [{ id: 'r', contact_id: 'k1' }],
  tasks: [{ id: 't', contact_id: 'k1' }, { id: 'libre', contact_id: null }], directory_entries: [{ line_id: 'l' }, { line_id: 'l2' }], alert_events: [{ org_id: 'o' }],
  ai_examples: [{ id: 'aprendido', source_conversation_id: 'c5' }, { id: 'escrito a mano', source_conversation_id: null }], ai_knowledge_items: [{ id: 'inventario' }], ai_training_profiles: [{ id: 'p' }], org_settings: [{ org_id: 'o' }], audit_log: [],
});
const session = (t: Record<string, Row[]>, admin = true) => ({ admin: memory(t), mine: { ...memory(t), rpc: async (name: string) => ({ data: name === 'current_org' ? 'o' : admin, error: null }) }, userId: 'u' }) as never;

describe('lo que borra', () => {
  it('se lleva todo lo de los clientes y deja lo demás', async () => {
    const t = tables(); let rounds = 0; for (;;) { const r = await resetCustomers(session(t), rounds === 0); rounds++; if (r.done) break; expect(rounds).toBeLessThan(10); }
    expect(rounds).toBe(4); const ids = (k: string) => t[k]!.map((r) => r['id']);
    expect([ids('contacts'), ids('conversations'), ids('messages'), ids('tasks'), ids('ai_examples')]).toEqual([['ajeno'], ['cx'], ['mx'], ['libre'], ['escrito a mano']]);
    for (const k of ['ai_drafts', 'outbound_queue', 'notes', 'data_requests', 'alert_events']) expect(t[k], k).toEqual([]);
    expect(t['directory_entries']).toEqual([{ line_id: 'l2' }]); for (const k of ['ai_knowledge_items', 'ai_training_profiles', 'org_settings', 'profiles']) expect(t[k], k).toHaveLength(1); expect(t['whatsapp_lines']).toHaveLength(2);
    expect(t['audit_log']).toHaveLength(1); expect(t['audit_log']![0]).toMatchObject({ action: 'customers_reset', user_id: 'u', meta: { customers: 90 } });
  });
  it('quien no es administrador no borra nada', async () => { const t = tables(); await expect(resetCustomers(session(t, false), true)).rejects.toThrow(/Solo un administrador/); expect(t['contacts']).toHaveLength(91); });
  it('el servidor también exige la frase', () => { for (const phrase of ['', 'borrar', 'Borrar cache', 'borrar cache ']) expect(resetInput.safeParse({ phrase, first: true }).success).toBe(false); expect(resetInput.safeParse({ phrase: 'borrar cache', first: true }).success).toBe(true); });
});
