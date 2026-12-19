// Conexión con las IA. Solo servidor. Si una falla o llega a su límite, responde la siguiente.
import { z } from 'zod';
import { MODELS, providerOf, type Provider } from './ai';

/** Error con un mensaje que se puede mostrar al usuario. */
export class AiError extends Error {}
/** deadline: hora (ms) en que tiene que haber terminado todo. El pulso del puente espera poco: nada puede pasarse. */
export type Keys = Partial<Record<Provider, string>> & { deadline?: number };
/** Cuánto tiempo queda antes del límite (sin límite, infinito). */
export const timeLeft = (keys: Keys) => (keys.deadline ? keys.deadline - Date.now() : Infinity);
const BASE: Record<Provider, string> = { groq: 'https://api.groq.com/openai/v1', nvidia: 'https://integrate.api.nvidia.com/v1' };
const NAME: Record<Provider, string> = { groq: 'Groq', nvidia: 'NVIDIA' };

/** Después de un fallo, ese modelo descansa un rato y se usa el siguiente sin esperar. */
const resting = new Map<string, number>();
const spot = (model: string, key: string) => `${model}|${key}`;

/** Primero el elegido; luego el otro proveedor, por si la caída es de toda la empresa. */
export function chain(first: string): string[] {
  const all = Object.keys(MODELS);
  const start = all.includes(first) ? first : all[0]!;
  const others = all.filter((m) => m !== start);
  const away = others.filter((m) => providerOf(m) !== providerOf(start));
  return [start, ...away.slice(0, 1), ...others.filter((m) => providerOf(m) === providerOf(start)).slice(0, 1), ...away.slice(1, 2)];
}

/** Cuando un cliente está esperando: después del elegido, primero los rápidos; el más grande de NVIDIA queda de último. */
export function quick(first: string): string[] {
  const order = [first, 'nvidia/nemotron-3.5-lightning-30b-a3b', 'openai/gpt-oss-20b', 'nvidia/nemotron-3-ultra-550b-a55b'];
  return [...new Set(order)].filter((m) => m in MODELS);
}

/** Comprueba una clave con una respuesta mínima: listar modelos no demuestra que la clave sirva para responder. */
export async function testKey(provider: Provider, key: string) {
  const model = provider === 'groq' ? 'openai/gpt-oss-20b' : 'nvidia/nemotron-3.5-lightning-30b-a3b';
  let status = 0;
  try {
    const r = await fetch(`${BASE[provider]}/chat/completions`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(30_000), body: JSON.stringify({ model, max_tokens: 16, messages: [{ role: 'user', content: 'Responde: ok' }] }) });
    status = r.status;
    await r.body?.cancel();
  } catch { /* sin conexión */ }
  if (status === 401 || status === 403) throw new AiError(`${NAME[provider]} rechazó la clave.`);
  // 429: la clave sirve, pero está en su límite.
  if (status !== 429 && (status < 200 || status >= 300)) throw new AiError(`${NAME[provider]} no respondió. Intenta de nuevo en un momento.`);
}

const completion = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string().nullish() }) })).min(1), usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).nullish() });
export interface Ask<T> { system: string; user: string; schema: object; shape: z.ZodType<T>; maxTokens: number; temperature?: number; /** Otro orden de modelos, para no gastar el cupo de los demás. */ models?: string[] }
export interface Answer<T> { data: T; model: string; tokensIn: number; tokensOut: number }

export async function ask<T>(keys: Keys, first: string, q: Ask<T>): Promise<Answer<T>> {
  if (!keys.groq && !keys.nvidia) throw new AiError('Falta conectar la IA. Un administrador debe poner una clave en Entrenamiento IA.');
  const problems = new Set<string>();
  let soonest = Infinity;
  for (const model of q.models ?? chain(first)) {
    const provider = providerOf(model);
    const key = keys[provider];
    if (!key) continue;
    const until = resting.get(spot(model, key)) ?? 0;
    if (until > Date.now()) { soonest = Math.min(soonest, until); continue; }
    // Sin tiempo para otra consulta: mejor reintentar en el próximo pulso que pasarse del límite.
    const left = timeLeft(keys);
    if (left < 6_000) { problems.add('sin tiempo'); break; }
    const rest = (seconds: number, why: string) => { const t = Date.now() + seconds * 1000; resting.set(spot(model, key), t); soonest = Math.min(soonest, t); problems.add(why); console.error(`[ia] ${model}: ${why}`); };
    let r: Response;
    let body: unknown;
    try {
      r = await fetch(`${BASE[provider]}/chat/completions`, {
        method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(Math.min(provider === 'groq' || keys.deadline ? 20_000 : 45_000, left - 1_000)),
        body: JSON.stringify({
          model, temperature: q.temperature ?? 0.4, messages: [{ role: 'system', content: q.system }, { role: 'user', content: q.user }],
          response_format: { type: 'json_schema', json_schema: { name: 'respuesta', strict: true, schema: q.schema } },
          ...(provider === 'nvidia' ? { max_tokens: q.maxTokens, chat_template_kwargs: { enable_thinking: false } } : { max_completion_tokens: q.maxTokens, ...(model.startsWith('openai/') ? { reasoning_effort: 'low' } : model.startsWith('qwen/') ? { reasoning_effort: 'none' } : {}) }),
        }),
      });
      // Del error solo se usa el código: el cuerpo puede repetir el mensaje del cliente.
      if (r.ok) body = await r.json(); else await r.body?.cancel();
    } catch { rest(60, 'sin respuesta'); continue; }
    if (r.status === 429) { rest(Math.min(3600, Math.ceil(Number(r.headers.get('retry-after')) || 30)), 'límite del plan'); continue; }
    if (r.status === 401 || r.status === 403) { rest(300, 'clave rechazada'); continue; }
    if (r.status === 413) { problems.add('texto demasiado largo'); continue; }
    if (!r.ok) { rest(r.status >= 500 ? 60 : 5, `error ${r.status}`); continue; }
    const raw = completion.safeParse(body);
    const text = raw.success ? raw.data.choices[0]!.message.content ?? '' : '';
    try {
      const data = q.shape.parse(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)));
      return { data, model, tokensIn: raw.data?.usage?.prompt_tokens ?? 0, tokensOut: raw.data?.usage?.completion_tokens ?? 0 };
    } catch { problems.add('respuesta incompleta'); }
  }
  const wait = Number.isFinite(soonest) ? Math.max(1, Math.ceil((soonest - Date.now()) / 1000)) : 0;
  if (problems.size === 1 && problems.has('clave rechazada')) throw new AiError('La clave de IA fue rechazada. Revísala en Entrenamiento IA.');
  throw new AiError(`Ninguna IA pudo responder ahora.${wait ? ` Intenta en ${wait < 90 ? `${wait} segundos` : `${Math.ceil(wait / 60)} minutos`}.` : ' Intenta de nuevo.'}`);
}
/** Solo para pruebas. */
export const forgetFailures = () => resting.clear();
