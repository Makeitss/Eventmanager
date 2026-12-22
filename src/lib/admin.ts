// Contratos de administración: ajustes, reportes, exportes y privacidad.
import { z } from 'zod';

const id = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'La fecha no es válida');
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora no es válida');

export const linePauseInput = z.object({ lineId: id, paused: z.boolean() });
export const settingsInput = z.object({
  start: clock, end: clock,
  /** 0 = lunes … 6 = domingo */
  days: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día').transform((d) => [...new Set(d)].sort()),
  sla: z.number().int().min(1).max(240),
  cold: z.number().int().min(1).max(720),
  waitMinutes: z.number().int().min(1).max(240),
  repeatMinutes: z.number().int().min(5).max(240),
  retentionDays: z.number().int().min(90).max(3650),
}).refine((s) => s.start < s.end, 'La hora de cierre debe ser después de la de apertura');
export type SettingsInput = z.infer<typeof settingsInput>;

export const MAX_DAYS = 31;
export const rangeInput = z.object({ from: day, to: day, lineId: id.nullable() })
  .refine((r) => r.from <= r.to, 'La fecha inicial debe ser anterior a la final')
  .refine((r) => (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 < MAX_DAYS, `El periodo máximo es de ${MAX_DAYS} días`);
export type RangeInput = z.infer<typeof rangeInput>;

export const EXPORTS = {
  conversaciones: 'Conversaciones',
  clientes: 'Base de clientes',
  mensajes: 'Mensajes de una línea',
  google: 'Contactos para Google (CSV)',
  seguimiento: 'Lista de seguimiento',
  oportunidades: 'Oportunidades de cierre',
  anuncios: 'Resultados por anuncio (solo cifras)',
} as const;
export type ExportKind = keyof typeof EXPORTS;
/** Estos se toman completos: no dependen del periodo. */
export const WHOLE: readonly ExportKind[] = ['clientes', 'google', 'seguimiento', 'oportunidades'];
export const exportInput = z.object({ kind: z.enum(Object.keys(EXPORTS) as [ExportKind, ...ExportKind[]]), range: rangeInput })
  .refine((e) => e.kind !== 'mensajes' || !!e.range.lineId, 'Elige una línea para exportar sus mensajes');

/** Filtros de la tabla de conversaciones del Dashboard. */
export const ONLY = { all: 'Todas', waiting: 'Esperando respuesta', unread: 'Sin leer', cold: 'Frías', wholesale: 'Mayoristas', calls: 'Con llamadas', missed: 'Llamadas perdidas', fresh: 'Nuevas', late: 'Fuera de tiempo' } as const;
export type Only = keyof typeof ONLY;
export const MONITOR_PAGE = 50;
export const chatsInput = z.object({ range: rangeInput, only: z.enum(Object.keys(ONLY) as [Only, ...Only[]]), stage: z.string().max(60), search: z.string().max(80), limit: z.number().int().min(1).max(500) });
export type ChatsInput = z.infer<typeof chatsInput>;
export const reviewInput = z.object({ conversationId: id });

export type Cell = string | number | null;
/** `choices`: columnas con lista desplegable (índice → opciones). */
export interface Sheet { name: string; rows: Cell[][]; choices?: Record<number, string[]> }
export interface ExportFile { name: string; sheets: Sheet[]; partial: boolean }

export const CONSENT = { unknown: 'Sin registrar', granted: 'Autorizado', revoked: 'Retirado' } as const;
export const consentInput = z.object({ contactId: id, status: z.enum(['granted', 'revoked']), source: z.string().trim().min(3, 'Escribe cómo lo autorizó o lo pidió').max(200) });
/** Lo que hay que escribir, igual, para borrar los datos de todos los clientes. El servidor lo vuelve a comprobar. */
export const RESET_PHRASE = 'borrar cache';
export const resetInput = z.object({ phrase: z.literal(RESET_PHRASE), first: z.boolean() });
export const contactId = z.object({ contactId: id });
