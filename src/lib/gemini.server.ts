// Gemini: lee las imágenes y el audio de los anuncios. Solo servidor. Solo lo usa la sección Anuncios y nunca recibe chats ni datos de clientes.
import type { z } from 'zod';
import { AiError } from './ai-providers.server';

const URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
/** Si el primero está saturado o sin cupo, responde el otro. */
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
export interface Look<T> { prompt: string; images?: string[]; audio?: string | null; schema: object; shape: z.ZodType<T>; deadline: number }

const send = (key: string, model: string, body: object, ms: number) => fetch(URL, { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, signal: AbortSignal.timeout(ms), body: JSON.stringify({ model, store: false, ...body }) }); // store: Google no guarda la consulta.
/** El texto de la respuesta: viene en los pasos de tipo model_output. */
function textOf(body: unknown): string {
  const steps = (body as { steps?: { type?: string; content?: { type?: string; text?: string }[] }[] } | null)?.steps ?? [];
  return steps.filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).map((c) => c.text ?? '').join('');
}

export async function look<T>(key: string, q: Look<T>): Promise<T> {
  const input = [{ type: 'text', text: q.prompt }, ...(q.images ?? []).map((data) => ({ type: 'image', data, mime_type: 'image/jpeg' })), ...(q.audio ? [{ type: 'audio', data: q.audio, mime_type: 'audio/wav' }] : [])];
  const spent = new Set<string>(); let why = 'no respondió a tiempo';
  for (let n = 0; n < 4; n++) {
    const free = MODELS.filter((m) => !spent.has(m)), left = q.deadline - Date.now(); if (!free.length || left < 8_000) break;
    const model = free[n % free.length]!; let r: Response;
    try { r = await send(key, model, { input, response_format: { type: 'text', mime_type: 'application/json', schema: q.schema } }, Math.min(45_000, left)); } catch { why = 'no respondió a tiempo'; continue; }
    if (r.ok) { try { return q.shape.parse(JSON.parse(textOf(await r.json()))); } catch { why = 'respondió en un formato que no se pudo leer'; continue; } }
    await r.body?.cancel(); // Del error solo se usa el código.
    if (r.status === 429) { spent.add(model); why = 'llegó al límite de su plan: espera un minuto, o hasta mañana si es el límite diario'; }
    else if (r.status === 401 || r.status === 403) throw new AiError('Gemini rechazó la clave. Revísala al final de esta página.');
    else if (r.status >= 500) { why = 'está saturado: intenta más tarde'; await new Promise((ok) => setTimeout(ok, 1000)); }
    else { spent.add(model); why = `devolvió el error ${r.status}`; }
  }
  throw new AiError(`Gemini ${why}.`);
}
/** Solo se guarda una clave que responde. */
export async function testGemini(key: string) {
  const r = await send(key, MODELS[0]!, { input: 'Responde: ok' }, 30_000).catch(() => null); await r?.body?.cancel();
  if (!r || r.status >= 500) throw new AiError('Gemini no respondió. Intenta de nuevo en un momento.');
  if (!r.ok && r.status !== 429) throw new AiError('Gemini rechazó la clave. Cópiala otra vez de Google AI Studio.'); // 429: sirve, pero está en su límite.
}
