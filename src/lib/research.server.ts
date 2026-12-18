// Busca en internet la ficha técnica de un producto. Solo servidor. Al buscador solo le llegan el producto y el dato: nunca el chat ni datos del cliente.
import { z } from 'zod';
import { AiError, timeLeft, type Keys } from './ai-providers.server';

export interface Page { title: string; url: string; text: string }
/** Modelos de Groq que saben buscar en la web. El primero no se usa para redactar, así que tiene su propio cupo. */
const SEARCHERS = ['openai/gpt-oss-safeguard-20b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'];
const PAGE_CHARS = 6000;
const searched = z.object({ choices: z.array(z.object({ message: z.object({
  content: z.string().nullish(),
  executed_tools: z.array(z.object({ search_results: z.object({ results: z.array(z.object({ title: z.string().nullish(), url: z.string().nullish(), content: z.string().nullish() })).nullish() }).nullish() })).nullish(),
}) })).min(1) });

const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
/** ¿La cita aparece tal cual en alguna página? No importan mayúsculas, guiones ni espacios. */
export function cited(quote: string, pages: Page[]): Page | undefined {
  const flat = (s: string) => ` ${plain(s).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const q = flat(quote);
  return q.trim().length < 6 ? undefined : pages.find((p) => flat(p.text).includes(q));
}
/** De una ficha larga deja las partes que hablan del dato, en su orden. */
export function excerpt(text: string, detail: string, max = PAGE_CHARS): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.join('\n').length <= max) return lines.join('\n');
  const wanted = [...new Set(plain(detail).match(/[a-z]{3,}|\d+/g) ?? [])].map((w) => w.slice(0, 6));
  const score = (l: string) => { const t = plain(l); return wanted.filter((w) => t.includes(w)).length; };
  const keep = new Set<number>([0, 1]); let room = max - (lines[0]?.length ?? 0) - (lines[1]?.length ?? 0);
  for (const { i } of lines.map((l, i) => ({ i, s: score(l) })).filter((x) => x.s).sort((a, b) => b.s - a.s || a.i - b.i)) {
    for (let j = Math.max(0, i - 2); j <= Math.min(lines.length - 1, i + 5) && room > 0; j++) if (!keep.has(j)) { keep.add(j); room -= lines[j]!.length + 1; }
    if (room <= 0) break;
  }
  return [...keep].sort((a, b) => a - b).map((i) => lines[i]).join('\n').slice(0, max);
}
const https = (url: string | null | undefined) => { try { return new URL(url ?? '').protocol === 'https:' ? url! : null; } catch { return null; } };

/** Lee las páginas que el buscador abrió; una lista de resultados sin abrir no prueba nada. */
export function openedPages(body: unknown, detail: string): Page[] {
  const r = searched.safeParse(body);
  if (!r.success) return [];
  const { content, executed_tools } = r.data.choices[0]!.message;
  const pages = new Map<string, Page>();
  for (const x of (executed_tools ?? []).flatMap((t) => t.search_results?.results ?? [])) {
    const url = https(x.url);
    if (!url || !x.content || x.content.length < 80) continue;
    const text = x.content.replace(/^L\d+: ?/gm, '').replace(/^URL:.*$/gm, '');
    const title = text.split('\n').map((l) => l.replace(/^[#\s]+/, '').trim()).find(Boolean)?.slice(0, 120);
    const before = pages.get(url);
    pages.set(url, { url, title: before?.title ?? title ?? new URL(url).hostname, text: before ? `${before.text}\n${text}` : text });
  }
  return [...pages.values()].slice(-3).map((p) => ({ ...p, text: excerpt(p.text, `${detail} ${content ?? ''}`) }));
}
/** null: ningún buscador pudo atender. Lista vacía: se buscó y no había una página útil. */
async function web(key: string, product: string, detail: string, keys: Keys = {}): Promise<Page[] | null> {
  let answered = false;
  // El plan gratuito limita por minuto: si todos están ocupados pero se liberan pronto, espera una vez.
  for (let round = 0; round < 2; round++) {
    let wait = Infinity;
    for (const model of SEARCHERS) {
      const left = timeLeft(keys);
      if (left < 10_000) return answered ? [] : null; // Sin tiempo: se sigue sin investigar.
      try {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(Math.min(30_000, left - 2_000)),
          body: JSON.stringify({ model, reasoning_effort: 'low', tool_choice: 'required', tools: [{ type: 'browser_search' }], max_completion_tokens: 1500,
            messages: [{ role: 'user', content: `Find the technical specification and open the page that proves it, preferably the manufacturer's official page for that exact model. Product: ${product}. Detail: ${detail}. Answer in one or two sentences with citations.` }] }),
        });
        if (!r.ok) {
          await r.body?.cancel(); console.error(`[ia] búsqueda ${model}: error ${r.status}`);
          if (r.status === 401) return null;
          if (r.status === 429) wait = Math.min(wait, Number(r.headers.get('retry-after')) || 30);
          continue;
        }
        const pages = openedPages(await r.json(), detail);
        if (pages.length) return pages;
        answered = true;
      } catch { console.error(`[ia] búsqueda ${model}: sin respuesta`); }
    }
    if (answered || wait > 20 || timeLeft(keys) < (wait + 15) * 1000) break;
    await new Promise((done) => setTimeout(done, (wait + 1) * 1000));
  }
  return answered ? [] : null;
}

const articles = z.object({ query: z.object({ pages: z.array(z.object({ title: z.string(), index: z.number(), revisions: z.array(z.object({ slots: z.object({ main: z.object({ content: z.string() }) }) })).min(1) })) }).optional() });
/** Texto legible de un artículo: conserva la ficha técnica y quita referencias y adornos. */
export const readable = (wiki: string) => wiki.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').replace(/\{\{f\/\}\}/g, 'f/').replace(/\{\{(?:convert|cvt)\|([^|}]+)\|([^|}]+)[^}]*\}\}/gi, '$1 $2').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<[^>]+>/g, ' ').replace(/'{2,}|\{\{|\}\}/g, '');
/** Respaldo sin clave: Wikipedia trae la ficha de casi todos los equipos conocidos. Una sola consulta, porque limita a quien hace muchas. */
async function wikipedia(product: string, detail: string, keys: Keys = {}): Promise<Page[] | null> {
  if (timeLeft(keys) < 5_000) return null;
  try {
    const r = await fetch(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: product, gsrlimit: '2', prop: 'revisions', rvprop: 'content', rvslots: 'main', format: 'json', formatversion: '2' })}`, { headers: { 'user-agent': 'respondo-crm/1.0' }, signal: AbortSignal.timeout(Math.min(10_000, timeLeft(keys) - 1_000)) });
    if (!r.ok) { await r.body?.cancel(); console.error(`[ia] Wikipedia: error ${r.status}`); return null; }
    const a = articles.safeParse(await r.json());
    return a.success ? (a.data.query?.pages ?? []).sort((x, y) => x.index - y.index).map((p) => ({ title: `${p.title} · Wikipedia`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, text: excerpt(readable(p.revisions[0]!.slots.main.content), detail) })) : null;
  } catch { return null; }
}
export async function research(keys: Keys, product: string, detail: string): Promise<Page[]> {
  const pages = keys.groq ? await web(keys.groq, product, detail, keys) : null;
  if (pages?.length) return pages;
  const wiki = await wikipedia(product, detail, keys);
  if (!pages && !wiki) throw new AiError('Los buscadores de internet están ocupados. Intenta de nuevo en un minuto.');
  return wiki ?? [];
}
