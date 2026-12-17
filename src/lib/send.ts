import { z } from 'zod';

export const MAX_TEXT = 3000; // Igual que el máximo que guarda la recepción.
export const sendInput = z.object({
  conversationId: z.string().uuid(),
  /** Lo crea el navegador una sola vez por mensaje: si la petición se repite, no se envía de nuevo. */
  clientId: z.string().uuid(),
  text: z.string().trim().min(1, 'Escribe un mensaje').max(MAX_TEXT, 'El mensaje es demasiado largo'),
});
export const globalSending = z.object({ enabled: z.boolean() });
export const lineSending = z.object({ lineId: z.string().uuid(), enabled: z.boolean(), perHour: z.number().int().min(1).max(300) });
export type SendInput = z.infer<typeof sendInput>;
/** "unknown": el puente no contestó. Pudo haberse enviado, así que no se debe reintentar a ciegas. */
export type SendResult = { ok: true } | { ok: false; error: string; unknown?: boolean };

/** El supervisor ve todos los chats pero solo lee: envía quien atiende la línea o el administrador. */
export const canSend = (who: { manager: boolean; admin: boolean }) => who.admin || !who.manager;
