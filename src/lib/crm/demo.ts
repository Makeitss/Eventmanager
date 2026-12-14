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
  cold: boolean;
  score: number | null;
  tags: string[];
}
interface DemoConversation extends Conversation {
  mine: boolean;
  messages: ChatMessage[];
}

export const NO_DATA = 'Sin datos';
export const cop = (n: number) => '$' + n.toLocaleString('es-CO');
export const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map(x => x.charAt(0)).join('').toUpperCase();
/** Modelo concreto si se detectó; si no, la categoría de producto. */
export const interestLabel = (c: Pick<Conversation, 'models' | 'products'>) => (c.models.length ? c.models : c.products).join(', ') || NO_DATA;
export const pricesLabel = (c: Pick<Conversation, 'prices'>) => c.prices.map(cop).join(' / ') || NO_DATA;

const names = ['Mariana Torres', 'Andrés Ramírez', 'Camila Restrepo', 'Santiago López', 'Valentina Rojas', 'Carlos Mendoza', 'Laura Gómez', 'Juan Sebastián', 'Daniela Castro', 'Felipe Vargas'];
const advisors = ['Daniel', 'Daniela', 'Liliana'];
const cities = ['Bogotá', 'Medellín', 'Cali'];
// El último caso no tiene producto, precio ni pago, para mostrar cómo se ve "Sin datos".
const interests = [
  { product: 'iPhone', model: 'iPhone 16 Pro', price: 4800000, payment: 'Contado', last: '¿Lo tienen en color titanio? Me gustaría pasar hoy.' },
  { product: 'MacBook', model: 'MacBook Air M4', price: 5200000, payment: 'Addi', last: '¿Puedo financiarlo con Addi?' },
  { product: 'AirPods', model: 'AirPods Pro 2', price: 950000, payment: 'Tarjeta de crédito', last: 'Perfecto, ¿a qué hora cierran la tienda?' },
  null,
];

export const demoConversations: DemoConversation[] = Array.from({ length: 40 }, (_, i) => {
  const name = (names[i % 10] ?? 'Cliente') + (i >= 10 ? ` ${Math.floor(i / 10) + 1}` : '');
  const firstName = name.split(' ')[0] ?? name;
  const city = cities[i % 3] ?? 'Bogotá';
  const advisor = advisors[i % 3] ?? 'Daniel';
  const stage = stages[(i + 2) % 9] ?? 'Cotizado';
  const interest = interests[i % 4] ?? null;
  const preview = interest?.last ?? 'Hola, ¿dónde están ubicados?';
  return {
    id: `demo-${i}`, name, phone: `+57 300 100 ${String(i).padStart(4, '0')}`, email: i % 4 === 0 ? `cliente${i}@example.com` : null, city, advisor, lineId: advisor, contactId: `demo-${i}`, assignedTo: null, manualStage: false, priority: i % 4 === 0 ? '1 Urgente' : '3 Media', doNotContact: false, mine: i % 5 === 0,
    stage, stageEvidence: interest ? `El cliente preguntó por ${interest.model}` : null,
    summary: interest ? `Cliente interesado en ${interest.model} · ${city} · ${stage}` : null,
    products: interest ? [interest.product] : [], models: interest ? [interest.model] : [], payments: interest ? [interest.payment] : [], prices: interest ? [interest.price] : [],
    preview, time: `10:${String(48 - i).padStart(2, '0')}`, unread: i % 4 === 0 ? 2 : i === 1 ? 1 : 0, waiting: i % 4 === 0, minutes: 18 + i,
    cold: !!interest && i % 3 === 2, temperature: interest ? ['caliente', 'tibio', 'frío'][i % 3] ?? null : null, score: interest ? Math.min(100, 30 + i * 2) : null,
    tags: ['Cliente nuevo', ...(interest ? [interest.product] : [])],
    messages: (interest ? [
      { body: `Hola, buenos días 👋 Estoy buscando ${interest.model}. ¿Tienen disponible?`, out: false, time: '10:24' },
      { body: `¡Hola! Soy ${advisor} de ALVAGARA 😊\n${interest.model} tiene un precio de ${cop(interest.price)}. Puedes pagar de contado o con nuestras opciones de financiación.`, out: true, time: '10:28' },
      { body: `Me interesa. Soy de ${city}.`, out: false, time: '10:30' },
      { body: `¡Perfecto, ${firstName}! Te puedo ayudar con el proceso. ¿Prefieres pago de contado o financiación?`, out: true, time: '10:32' },
      { body: preview, out: false, time: '10:34' },
    ] : [{ body: preview, out: false, time: '10:34' }]).map((m, n) => ({ ...m, key: String(n), day: 'Hoy', ack: m.out ? 3 : null })),
  };
});
