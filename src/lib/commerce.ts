import { z } from 'zod';
import { stages } from './crm/models';

const id = z.string().uuid();
const short = (max: number) => z.string().trim().max(max);

/** stage null: la etapa vuelve a decidirla el análisis automático. */
export const stageInput = z.object({ conversationId: id, stage: z.string().refine((s) => stages.includes(s), 'Etapa desconocida').nullable(), reason: short(300).default('') });
export const assignInput = z.object({ conversationId: id, userId: id.nullable(), note: short(500).default('') });
/** Solo llegan los campos que la persona cambió. */
export const contactInput = z.object({
  contactId: id,
  name: short(120).min(1, 'Escribe el nombre').optional(),
  email: z.union([z.literal(''), z.string().trim().email('El correo no es válido').max(200)]).optional(),
  cities: z.array(short(60).min(1)).max(5).optional(),
  tags: z.array(short(30).min(1)).max(20).optional(),
  wholesale: z.boolean().optional(),
  doNotContact: z.boolean().optional(),
});
export const taskInput = z.object({
  id: id.optional(),
  conversationId: id.nullable(),
  title: short(200).min(1, 'Escribe qué hay que hacer'),
  dueAt: z.string().datetime({ offset: true }).nullable(),
  assignedTo: id,
});
export const CONTACTED = ['Sí', 'No', 'No contestó'] as const;
export const taskResult = z.object({ id, done: z.boolean(), contacted: z.enum(CONTACTED).nullable(), notes: short(1000).default('') });
export const taskId = z.object({ id });

export type StageInput = z.infer<typeof stageInput>;
export type AssignInput = z.infer<typeof assignInput>;
export type ContactInput = z.infer<typeof contactInput>;
export type TaskInput = z.infer<typeof taskInput>;
export type TaskResult = z.infer<typeof taskResult>;
export type Result<T> = { ok: true; data: T } | { ok: false; error: string };
/** Cuando la petición no llega al servidor. */
export const OFFLINE = { ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' };
export interface Person { id: string; name: string }

/** Traspasa un chat quien lo tiene, quien toma uno libre o uno que atiende Respi, o un administrador o supervisor. */
export const mayReassign = (assignedTo: string | null, who: { id: string; manager: boolean }, respi: string | null = null) => who.manager || assignedTo === null || assignedTo === who.id || (respi !== null && assignedTo === respi);
/** La etapa de un chat la cambia quien puede traspasarlo: nadie mueve la venta de otra persona. */
export const mayChangeStage = mayReassign;
/** Un asesor solo conoce a quienes atienden alguna de sus líneas: sus dueños, sus miembros y quienes ven todas. */
export function teammates(me: string, lines: { advisor_id: string | null }[], members: { user_id: string }[], managers: { user_id: string }[]) {
  return new Set([me, ...lines.flatMap((l) => (l.advisor_id ? [l.advisor_id] : [])), ...members.map((m) => m.user_id), ...managers.map((m) => m.user_id)]);
}
/** Un seguimiento lo cambia, completa o borra quien lo tiene a cargo, o un administrador. */
export const mayChangeTask = (assignedTo: string | null, who: { id: string; admin: boolean }) => who.admin || assignedTo === who.id;
/** Una llamada ya registrada por alguien solo la corrige esa persona o un administrador. `author` null: llegó por WhatsApp y nadie la ha completado. */
export const mayEditCall = (author: string | null, who: { id: string; admin: boolean }) => who.admin || author === null || author === who.id;

/** "a, b,, A" → ["a", "b"]: sin vacíos ni repetidos. */
export function parseList(text: string) {
  const seen = new Set<string>();
  return text.split(',').map((x) => x.trim()).filter((x) => x && !seen.has(x.toLowerCase()) && !!seen.add(x.toLowerCase()));
}
// Colombia no cambia de hora: siempre UTC-5.
export const fromLocalInput = (value: string) => (value ? new Date(`${value}:00-05:00`).toISOString() : null);
export const toLocalInput = (iso: string | null) => (iso ? new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 16) : '');
