import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ask, chain, forgetFailures } from '@/lib/ai-providers.server';

const q = { system: 's', user: 'u', schema: {}, shape: z.object({ ok: z.boolean() }), maxTokens: 10 };
const good = () => Response.json({ choices: [{ message: { content: '{"ok":true}' } }] });
const calls: string[] = [];
const fake = (answers: (model: string) => Response | Promise<Response>) => vi.stubGlobal('fetch', vi.fn(async (_: string, init: RequestInit) => { const { model } = JSON.parse(String(init.body)) as { model: string }; calls.push(model); return answers(model); }));
beforeEach(() => { forgetFailures(); calls.length = 0; vi.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('si una IA se cae, responde la del otro proveedor y la caída descansa', async () => {
  fake((m) => (m.startsWith('openai/') ? new Response('', { status: 503 }) : good()));
  expect((await ask({ groq: 'a', nvidia: 'b' }, 'openai/gpt-oss-120b', q)).model).toBe('nvidia/nemotron-3-ultra-550b-a55b');
  await ask({ groq: 'a', nvidia: 'b' }, 'openai/gpt-oss-120b', q);
  expect(calls).toEqual(['openai/gpt-oss-120b', 'nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3-ultra-550b-a55b']);
});
it('cambia también por límite, falta de conexión o respuesta mal formada', async () => {
  for (const bad of [() => new Response('', { status: 429, headers: { 'retry-after': '20' } }), () => Promise.reject(new Error('red')), () => Response.json({ choices: [{ message: { content: 'hola' } }] })]) {
    forgetFailures(); fake((m) => (m.startsWith('openai/') ? bad() : good()));
    expect((await ask({ groq: 'a', nvidia: 'b' }, 'openai/gpt-oss-120b', q)).data.ok).toBe(true);
  }
});
it('solo usa las IA que tienen clave y avisa si ninguna responde', async () => {
  fake(() => new Response('', { status: 429, headers: { 'retry-after': '20' } }));
  await expect(ask({ groq: 'a' }, 'openai/gpt-oss-120b', q)).rejects.toThrow(/Ninguna IA pudo responder ahora. Intenta en (19|20) segundos/);
  expect(calls.every((m) => m.startsWith('openai/'))).toBe(true);
  await expect(ask({}, 'openai/gpt-oss-120b', q)).rejects.toThrow('Falta conectar la IA');
  expect(new Set(chain('openai/gpt-oss-20b')).size).toBe(4);
});
