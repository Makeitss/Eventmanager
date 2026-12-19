// Conexión con las IA. Solo servidor. Si una falla o llega a su límite, responde la siguiente.
import { z } from 'zod';
import { MODELS, providerOf, type Provider } from './ai';

/** Error con un mensaje que se puede mostrar al usuario. */
export class AiError extends Error { /** Qué pasó con cada modelo, para el administrador. Sin datos del cliente. */ detail = ''; }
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
export interface Ask<T> { system: string; user: string; schema: object; shape: z.ZodType<T>; maxTokens: number; temperature?: number; /** Otro orden de modelos, para no gastar el cupo de los demás. */ models?: string[]; /** Si todos están en su límite y se liberan pronto, espera una vez en vez de fallar. */ patient?: boolean }
export interface Answer<T> { data: T; model: string; tokensIn: number; tokensOut: number }

/** Lo más que se espera a que se libere un modelo: la respuesta a un cliente igual sale con 30 a 90 segundos de demora. */
const PATIENCE = 10_000;
export async function ask<T>(keys: Keys, first: string, q: Ask<T>): Promise<Answer<T>> {
  try { return await askOnce(keys, first, q); } catch (error) {
    const wait = error instanceof Busy ? error.until - Date.now() : Infinity;
    if (!q.patient || wait > PATIENCE || timeLeft(keys) - wait < 20_000) throw error;
    await new Promise((r) => setTimeout(r, Math.max(0, wait) + 300));
    return askOnce(keys, first, q);
  }
}
/** Todos los modelos están ocupados; `until` es cuándo se libera el primero. */
class Busy extends AiError { until = Infinity; }
async function askOnce<T>(keys: Keys, first: string, q: Ask<T>): Promise<Answer<T>> {
  if (!keys.groq && !keys.nvidia) throw new AiError('Falta conectar la IA. Un administrador debe poner una clave en Entrenamiento IA.');
  const problems = new Set<string>(); const log: string[] = [];
  let soonest = Infinity;
  for (const model of q.models ?? chain(first)) {
    const provider = providerOf(model);
    const key = keys[provider];
    if (!key) continue;
    const until = resting.get(spot(model, key)) ?? 0;
    if (until > Date.now()) { log.push(`${model.split('/')[1]}: ocupado ${Math.ceil((until - Date.now()) / 1000)} s`); soonest = Math.min(soonest, until); continue; }
    // Sin tiempo para otra consulta: mejor reintentar en el próximo pulso que pasarse del límite.
    const left = timeLeft(keys);
    if (left < 6_000) { problems.add('sin tiempo'); break; }
    const rest = (seconds: number, why: string) => { const t = Date.now() + seconds * 1000; resting.set(spot(model, key), t); soonest = Math.min(soonest, t); problems.add(why); log.push(`${model.split('/')[1]}: ${why}, ${Math.ceil(seconds)} s`); console.error(`[ia] ${model}: ${why}`); };
    let r: Response;
    let body: unknown;
    try {
      const call = (body: object) => fetch(`${BASE[provider]}/chat/completions`, {
        method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(Math.min(provider === 'groq' || keys.deadline ? 15_000 : 45_000, left - 1_000)),
      });
      r = await call({
          model, temperature: q.temperature ?? 0.4, messages: [{ role: 'system', content: q.system }, { role: 'user', content: q.user }],
          response_format: { type: 'json_schema', json_schema: { name: 'respuesta', strict: true, schema: q.schema } },
          ...(provider === 'nvidia' ? { max_tokens: Math.max(q.maxTokens, 1600), chat_template_kwargs: { enable_thinking: false } } : { max_completion_tokens: q.maxTokens, ...(model.startsWith('openai/') ? { reasoning_effort: 'low' } : model.startsWith('qwen/') ? { reasoning_effort: 'none' } : {}) }),
      });
      // NVIDIA rechaza (400) el formato estricto en algunos modelos: se pide lo mismo en palabras. Lo que devuelva se valida igual.
      if (r.status === 400 && provider === 'nvidia') {
        await r.body?.cancel();
        r = await call({ model, temperature: q.temperature ?? 0.4, max_tokens: 3000, messages: [{ role: 'system', content: `${q.system}\n\nDevuelve SOLO un objeto JSON válido, sin texto antes ni después, que cumpla este esquema:\n${JSON.stringify(q.schema)}` }, { role: 'user', content: q.user }] });
      }
      // Del error solo se usa el código: el cuerpo puede repetir el mensaje del cliente.
      if (r.ok) body = await r.json(); else await r.body?.cancel();
    } catch { rest(60, 'sin respuesta'); continue; }
    if (r.status === 429) { rest(Math.min(3600, Math.ceil(Number(r.headers.get('retry-after')) || 30)), 'límite del plan'); continue; }
    if (r.status === 401 || r.status === 403) { rest(300, 'clave rechazada'); continue; }
    if (r.status === 413) { problems.add('texto demasiado largo'); log.push(`${model.split('/')[1]}: texto demasiado largo`); continue; }
    if (!r.ok) { rest(r.status >= 500 ? 60 : 5, `error ${r.status}`); continue; }
    const raw = completion.safeParse(body);
    const text = (raw.success ? raw.data.choices[0]!.message.content ?? '' : '').replace(/<think>[^]*?<\/think>/g, '');
    try {
      const data = q.shape.parse(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)));
      return { data, model, tokensIn: raw.data?.usage?.prompt_tokens ?? 0, tokensOut: raw.data?.usage?.completion_tokens ?? 0 };
    } catch { problems.add('respuesta incompleta'); log.push(`${model.split('/')[1]}: respuesta incompleta`); }
  }
  const wait = Number.isFinite(soonest) ? Math.max(1, Math.ceil((soonest - Date.now()) / 1000)) : 0;
  if (problems.size === 1 && problems.has('clave rechazada')) throw new AiError('La clave de IA fue rechazada. Revísala en Entrenamiento IA.');
  const busy = new Busy(`Ninguna IA pudo responder ahora.${wait ? ` Intenta en ${wait < 90 ? `${wait} segundos` : `${Math.ceil(wait / 60)} minutos`}.` : ' Intenta de nuevo.'}`);
  busy.until = soonest; busy.detail = log.join('; ');
  throw busy;
}
/** Solo para pruebas. */
export const forgetFailures = () => resting.clear();
