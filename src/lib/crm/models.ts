export const stages = ['Solo mensaje automatizado', 'En conversación', 'Cotizado', 'Pasado a gerente', 'En financiación', 'Visita agendada', 'Sin respuesta', 'Venta cerrada', 'Perdido'];
/** Los campos en null o con lista vacía significan "sin datos": la interfaz nunca debe inventarlos. */
export interface ChatMessage {
  key: string;
  body: string;
  out: boolean;
  time: string;
  day: string;
  /** Solo mensajes propios: -1 no enviado, 0 enviando, 1 enviado, 2 entregado, 3 leído. */
  ack: number | null;
  call?: boolean;
}
export interface Conversation {
  id: string;
  lineId: string;
  contactId: string;
  assignedTo: string | null;
  waitingSince?: string | null;
  firstT?: string | null;
  /** Alguien la puso a mano: el análisis no la cambia. */
  manualStage: boolean;
  /** "1 Urgente" … "4 Baja" */
  priority: string | null;
  doNotContact: boolean;
  name: string;
  phone: string;
  email: string | null;
  city: string;
  advisor: string;
  stage: string;
  stageEvidence: string | null;
  summary: string | null;
  products: string[];
  models: string[];
  payments: string[];
  prices: number[];
  preview: string;
  time: string;
  unread: number;
  waiting: boolean;
  minutes: number;
  temperature: string | null;
  /** La etapa salió de la revisión con IA. */
  byAi: boolean;
  review: { summary: string; next: string; stale: boolean } | null;
  /** Anuncio con el que llegó. */
  ad: string | null;
  wholesale: boolean;
  cold: boolean;
  score: number | null;
  tags: string[];
}

export const NO_DATA = 'Sin datos';
export const cop = (n: number) => '$' + n.toLocaleString('es-CO');
export const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map(x => x.charAt(0)).join('').toUpperCase();
/** Modelo concreto si se detectó; si no, la categoría de producto. */
export const interestLabel = (c: Pick<Conversation, 'models' | 'products'>) => (c.models.length ? c.models : c.products).join(', ') || NO_DATA;
export const pricesLabel = (c: Pick<Conversation, 'prices'>) => c.prices.map(cop).join(' / ') || NO_DATA;
