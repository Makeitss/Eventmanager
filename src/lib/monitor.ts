// Ajustes del monitoreo que vienen de MonitorWS: números internos que no son clientes, anuncios de origen y revisión con IA.
// Viven en org_settings.ai.monitor: la base no necesita cambios. Quien escriba ahí conserva las demás claves.
import { z } from 'zod';
import type { Ad } from './analysis/rules';

/** Un chat excluido queda oculto para siempre: `showAgain` solo devuelve lo que se ocultó antes del mensaje. */
export const EXCLUDED_AT = '9999-12-31T00:00:00Z';
/** Filtro para leer conversaciones de clientes: fuera los internos, dentro los chats de líneas con la sesión cerrada. */
export const CUSTOMERS_ONLY = 'hidden_at.is.null,hidden_at.lt.9000-01-01';
export const isExcludedChat = (hiddenAt: string | null | undefined) => !!hiddenAt && hiddenAt >= '9000';

export const DEFAULT_ADS: Ad[] = [
  { name: 'Revendedores', wholesale: true, text: 'Hola, compro tecnología para revender y quiero conocer los precios mayoristas.' },
  { name: 'Comprar un equipo', wholesale: false, text: '¡Hola! Estoy interesado en comprar un equipo y quiero conocer sus precios.' },
  { name: 'Cotizar iPhone', wholesale: false, text: 'Hola, quiero cotizar un iPhone y conocer las opciones de pago.' },
];

const MAX_EXCLUDED = 500, MAX_ADS = 30;
const PHONE = /^[\d\s+().-]+$/;
/** Solo dígitos y sin el 57 de Colombia: el mismo número se escribe de muchas formas. */
export const phoneKey = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '').replace(/^57(?=\d{10}$)/, '');
const nameKey = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/** Números y usuarios internos, sin repetidos. Un número de menos de 7 dígitos se rechaza: excluiría a medio mundo. */
export function cleanExcluded(raw: string[]): { items: string[]; error: string } {
  const items: string[] = []; const seen = new Set<string>();
  for (const one of raw.map((x) => x.trim()).filter(Boolean)) {
    const value = PHONE.test(one) ? phoneKey(one) : one;
    if (PHONE.test(one) && value.length < 7) return { items: [], error: `«${one}» es muy corto para ser un número.` };
    if (value.length > 80) return { items: [], error: `«${one.slice(0, 20)}…» es demasiado largo.` };
    if (seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase()); items.push(value);
  }
  return items.length > MAX_EXCLUDED ? { items: [], error: `Máximo ${MAX_EXCLUDED} números o usuarios.` } : { items, error: '' };
}
export interface Person { phone?: string | null; saved_name?: string | null; push_name?: string | null; detected_name?: string | null }
/** ¿Es un número o usuario interno? Compara el número completo o el nombre exacto, nunca una parte. */
export function isExcluded(p: Person, excluded: string[]): boolean {
  if (!excluded.length) return false;
  const phone = phoneKey(p.phone); const names = [p.saved_name, p.push_name].map(nameKey).filter(Boolean);
  return excluded.some((x) => (PHONE.test(x) ? !!phone && phone === phoneKey(x) : names.includes(nameKey(x))));
}

const ad = z.object({ name: z.string().trim().min(2, 'Escribe el nombre del anuncio').max(60), text: z.string().trim().min(12, 'Copia el mensaje completo del anuncio').max(500), wholesale: z.boolean() });
export const monitorInput = z.object({
  excluded: z.array(z.string().max(200)).max(MAX_EXCLUDED * 2),
  ads: z.array(ad).max(MAX_ADS).refine((a) => new Set(a.map((x) => x.name.toLowerCase())).size === a.length, 'Hay dos anuncios con el mismo nombre'),
  review: z.boolean(),
}).superRefine((m, c) => { const { error } = cleanExcluded(m.excluded); if (error) c.addIssue({ code: 'custom', message: error }); });
export type MonitorInput = z.infer<typeof monitorInput>;
export interface MonitorSettings { excluded: string[]; ads: Ad[]; /** Respi revisa sola los chats fuera del horario. */ review: boolean }

const record = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
export function readMonitor(ai: unknown): MonitorSettings {
  const m = record(record(ai)['monitor']);
  const ads = z.array(ad).safeParse(m['ads']);
  return { excluded: Array.isArray(m['excluded']) ? m['excluded'].filter((x): x is string => typeof x === 'string') : [], ads: ads.success ? ads.data : DEFAULT_ADS, review: m['review'] === true };
}
