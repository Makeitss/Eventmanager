import { useState } from 'react';
import { useAuth } from './auth';

type DraftKind = 'reply' | 'note' | 'panel-note';
// Solo en memoria: sobrevive al cambiar de sección, pero no deja texto de clientes en el equipo.
const store = new Map<string, string>();

/** Texto sin enviar, separado por usuario, conversación y cuadro de texto. */
export function useDrafts(conversationId: string | undefined) {
  const { user } = useAuth();
  const [, refresh] = useState(0);
  const key = (kind: DraftKind, id = conversationId) => `${user?.id ?? 'sin-sesion'}|${id}|${kind}`;
  return {
    get: (kind: DraftKind, id = conversationId) => store.get(key(kind, id)) ?? '',
    set: (kind: DraftKind, text: string, id = conversationId) => {
      if (!id) return;
      if (text) store.set(key(kind, id), text);
      else store.delete(key(kind, id));
      refresh((n) => n + 1);
    },
  };
}
