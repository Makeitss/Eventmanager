// Después de publicar: resultados de Meta por periodo, fatiga, clasificaciones, compradores por WhatsApp y qué factores predicen mejor en esta cuenta.
// Viene de Andromeda (metrics, fatigue, meta_rankings y buyer_results). Los compradores salen de los chats de Respondo, solo en cifras.
import { z } from 'zod';
import type { AdRow } from '../report';
import { money } from './explain';
import { METRIC_DIRECTIONS, METRIC_LABELS, RANKING_BELOW, RANKING_FIELDS, RANKING_LABELS, RANKING_ORDER } from './tables';

const count = z.number().int().min(0).max(1e10).nullable(); const rank = z.enum(['superior', 'promedio', 'inferior_35', 'inferior_20', 'inferior_10']).nullable();
export const periodInput = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige la fecha final del periodo'), dias: z.number().int().min(1).max(90), impresiones: z.number({ error: 'Escribe las impresiones' }).int().min(1, 'Escribe las impresiones').max(1e10), alcance: count, reproducciones_3s: count, thruplays: count, clics_enlace: count, resultados: count, gasto: z.number().min(0).max(1e12).nullable(),
  clasificacion_calidad: rank, clasificacion_interaccion: rank, clasificacion_conversion: rank,
}).refine((p) => p.alcance === null || p.alcance <= p.impresiones, 'El alcance no puede ser mayor que las impresiones').refine((p) => p.reproducciones_3s === null || p.reproducciones_3s <= p.impresiones, 'Las reproducciones de 3 s no pueden ser más que las impresiones');
export type AdPeriod = z.infer<typeof periodInput>;

const ratio = (a: number | null | undefined, b: number | null | undefined) => (a == null || !b ? null : Math.round((a / b) * 10_000) / 10_000);
export const ratesOf = (p: AdPeriod) => ({ hook_rate: ratio(p.reproducciones_3s, p.impresiones), hold_rate: ratio(p.thruplays, p.reproducciones_3s), ctr_enlace: ratio(p.clics_enlace, p.impresiones), costo_por_resultado: ratio(p.gasto, p.resultados), cpm: p.gasto === null ? null : (p.gasto / p.impresiones) * 1000, frecuencia: p.alcance ? Math.round((p.impresiones / p.alcance) * 100) / 100 : null });
export const percent = (v: number) => `${(v * 100).toLocaleString('es-CO', { maximumFractionDigits: v < 0.1 ? 1 : 0 })}%`;

// ---------- Fatiga: la misma gente ya lo vio demasiado ----------
export interface Fatigue { estado: 'sin_datos' | 'sano' | 'vigilar' | 'fatiga'; senales: string[]; recomendacion: string }
export function fatigueOf(periods: AdPeriod[]): Fatigue {
  const all = [...periods].sort((a, b) => a.fecha.localeCompare(b.fecha)), last = all.at(-1); if (!last) return { estado: 'sin_datos', senales: [], recomendacion: '' };
  const now = ratesOf(last), before = all.slice(0, -1), earlier = before.map(ratesOf), drops: string[] = []; const f = now.frecuencia, high = f !== null && f >= 3.5;
  for (const [k, label] of [['hook_rate', 'El hook rate'], ['ctr_enlace', 'El CTR del enlace']] as const) { const best = Math.max(0, ...earlier.map((r) => r[k] ?? 0)), v = now[k]; if (best && v !== null && v <= best * 0.75) drops.push(`${label} bajó de ${percent(best)} a ${percent(v)} (${percent(1 - v / best)} menos que su mejor periodo).`); }
  const costs = earlier.flatMap((r) => r.costo_por_resultado || []), cost = now.costo_por_resultado; if (costs.length && cost && cost >= Math.min(...costs) * 1.3) drops.push(`El costo por resultado subió de ${money(Math.min(...costs))} a ${money(cost)} (${percent(cost / Math.min(...costs) - 1)} más que su mejor periodo).`);
  const quality = before.flatMap((p) => (p.clasificacion_calidad ? [RANKING_ORDER[p.clasificacion_calidad]!] : [])); if (last.clasificacion_calidad && quality.length && RANKING_ORDER[last.clasificacion_calidad]! < Math.max(...quality)) drops.push('La clasificación de calidad de Meta bajó frente a un periodo anterior.');
  const senales = [...(high ? [`Frecuencia ${f}: cada persona ya lo vio unas ${f} veces en el periodo.`] : f !== null && f >= 2.5 ? [`Frecuencia ${f}: se acerca a la saturación.`] : []), ...drops];
  const estado = (high && drops.length) || drops.length >= 2 ? 'fatiga' : senales.length ? 'vigilar' : 'sano';
  if (all.length === 1) senales.push('Con un solo periodo no se ven tendencias: registra los resultados cada semana.');
  return { estado, senales, recomendacion: estado === 'fatiga' ? 'Cambia el creativo: sube una versión con otro gancho, otra escena o otro ángulo (no el mismo video recortado, que Andromeda trata como el mismo anuncio) y apaga este cuando la nueva arranque.' : estado === 'vigilar' ? 'Prepara ya el siguiente creativo y revisa de nuevo en unos días; si sigue bajando, reemplázalo.' : '' };
}

// ---------- Lo que Meta opina del anuncio ----------
const below = (v: string | null) => !!v && v.startsWith('inferior');
export function rankingAdvice(p: AdPeriod): { nombre: string; texto: string; pasos: string[]; ok: boolean }[] {
  const q = p.clasificacion_calidad, i = p.clasificacion_interaccion, c = p.clasificacion_conversion;
  const each = (Object.keys(RANKING_FIELDS) as (keyof AdPeriod)[]).flatMap((k) => { const v = p[k] as string | null; if (!v) return []; const [text, steps] = below(v) ? RANKING_BELOW[k]! : ['Está bien.', []]; const label = RANKING_LABELS[v]!; return [{ nombre: RANKING_FIELDS[k]!, texto: `${label[0]!.toUpperCase()}${label.slice(1)}. ${text}`, pasos: steps, ok: !below(v) }]; });
  if (i && c && !below(i) && below(c)) each.push({ nombre: 'Interacción bien, conversión baja', texto: 'El anuncio atrae, pero algo falla después: la atención en WhatsApp, el precio o lo que encuentran al escribir.', pasos: ['Revisa el tiempo de respuesta y el guion de atención antes de tocar el video'], ok: false });
  if (q && i && below(q) && !below(i)) each.push({ nombre: 'Mucha interacción, calidad baja', texto: 'Puede ser clickbait o «engagement bait»: la gente reacciona, pero Meta lo ve como de baja calidad y lo encarece.', pasos: ['Quita los llamados a comentar o reaccionar y las promesas exageradas'], ok: false });
  return each;
}

// ---------- Quiénes escribieron por WhatsApp ----------
export interface Buyers { chats: number; siguieron: number; mayoristas: number; cotizados: number; avanzaron: number; ventas: number; lectura: string[] }
export function buyersOf(rows: AdRow[], wholesale: boolean, shared: number, sla: number): Buyers | null {
  const sum = (k: 'chats' | 'kept' | 'wholesale' | 'quoted' | 'sales' | 'late' | 'manager' | 'credit' | 'visits') => rows.reduce((n, r) => n + r[k], 0); const t = sum('chats'); if (!t) return null;
  const b = { chats: t, siguieron: sum('kept'), mayoristas: sum('wholesale'), cotizados: sum('quoted'), avanzaron: sum('manager') + sum('credit') + sum('visits') + sum('sales'), ventas: sum('sales') }; const of = (x: number) => `${x} (${Math.round((x / t) * 100)}%)`;
  // Mediana de las semanas, según cuántos chats tuvo cada una.
  const weeks = rows.filter((r) => r.firstReply !== null).sort((x, y) => x.firstReply! - y.firstReply!); const half = weeks.reduce((n, r) => n + r.chats, 0) / 2; let run = 0; const median = weeks.find((r) => (run += r.chats) >= half)?.firstReply ?? null;
  return { ...b, lectura: [
    `De ${t} conversaciones, ${of(b.siguieron)} siguieron escribiendo después del primer mensaje: es la gente con interés real, no solo curiosidad.`, ...(b.siguieron / t < 0.5 ? ['Menos de la mitad siguió la conversación: el anuncio trae muchos curiosos. Muestra el precio o el rango de precios para que escriba quien de verdad compra.'] : []),
    ...(wholesale ? [`Revendedores confirmados: ${of(b.mayoristas)}. Solo cuentan los que lo mostraron con sus palabras (su tienda, cantidades, precio por mayor); el mensaje del anuncio no cuenta.`, ...(b.mayoristas / t < 0.25 ? ['El anuncio atrae más compradores de una unidad que revendedores. Para atraer revendedores, muestra volumen (cajas, varias unidades), precio por cantidad o la marca como proveedor confiable.'] : [])] : []),
    `Recibieron precio: ${of(b.cotizados)}. Avanzaron (gerente, financiación, visita o venta): ${of(b.avanzaron)}.`, b.ventas ? `Ventas cerradas: ${of(b.ventas)}.` : 'Sin ventas registradas. Una venta se cuenta cuando el pago, la factura o la entrega quedan por escrito, o si el asesor la marca en Pipeline.',
    ...(median !== null && median > sla ? [`La primera respuesta tardó ${median.toLocaleString('es-CO')} min (mediana) y el límite es ${sla} min: ${sum('late')} conversaciones esperaron de más. Antes de culpar al creativo, recuerda que una respuesta lenta enfría al comprador.`] : []),
    ...(shared > 1 ? [`${shared} creativos usan este mismo mensaje de WhatsApp: las cifras son del anuncio completo, no de este creativo. Usa un mensaje prellenado distinto en cada creativo para separarlas.`] : []), ...(t < 30 ? ['Con menos de 30 conversaciones las tasas cambian mucho: tómalas como orientación.'] : []),
  ] };
}

// ---------- Qué factores acompañan de verdad a los buenos resultados ----------
export const MIN_PIECES = 8;
function ranks(xs: number[]) { const s = [...xs].sort((a, b) => a - b); return xs.map((x) => (s.indexOf(x) + s.lastIndexOf(x)) / 2 + 1); }
export function spearman(xs: number[], ys: number[]) {
  if (xs.length < 3) return null; const a = ranks(xs), b = ranks(ys), m = (xs.length + 1) / 2; let c = 0, u = 0, v = 0; a.forEach((x, i) => { c += (x - m) * (b[i]! - m); u += (x - m) ** 2; v += (b[i]! - m) ** 2; });
  return u && v ? Math.round((c / Math.sqrt(u * v)) * 1000) / 1000 : null;
}
export function calibrate(pieces: { factores: Record<string, number>; tasas: Record<string, number | null> }[], names: Record<string, string>): { total: number; sugerencias: string[] } {
  if (pieces.length < MIN_PIECES) return { total: pieces.length, sugerencias: [`Registra los resultados de al menos ${MIN_PIECES} anuncios (tienes ${pieces.length}) para ver qué factores se relacionan con tus resultados.`] };
  const out = Object.entries(METRIC_DIRECTIONS).flatMap(([metric, dir]) => Object.keys(names).flatMap((f) => {
    const pairs = pieces.flatMap((p) => (p.factores[f] !== undefined && p.tasas[metric] != null ? [[p.factores[f]!, p.tasas[metric]!] as const] : [])); const rho = pairs.length < MIN_PIECES ? null : spearman(pairs.map((x) => x[0]), pairs.map((x) => x[1])); if (rho === null || Math.abs(rho) < 0.4) return [];
    const better = rho * dir > 0; return [`«${names[f]}» acompaña a un ${better ? 'mejor' : 'peor'} ${METRIC_LABELS[metric]}: ${better ? 'cuídalo en tus próximos anuncios.' : 'no te guíes solo por él.'}`];
  }));
  return { total: pieces.length, sugerencias: out.length ? out : ['Ningún factor se relaciona con fuerza con tus resultados todavía: sigue registrando.'] };
}
