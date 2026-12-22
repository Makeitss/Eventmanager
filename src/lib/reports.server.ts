// Dashboard y exportes. Solo servidor. Se lee con el cliente del usuario: la RLS sigue decidiendo qué ve.
import { actor, audit, CommerceError, type Session, listPeople } from './commerce.server';
import { businessSeconds, fmtCop, fmtSecs, opportunityAction, opportunityScore, TYPE_LABEL, type AiResult, type Config } from './analysis/rules';
import { CONSENT, EXPORTS, WHOLE, type Cell, type ChatsInput, type ExportFile, type ExportKind, type RangeInput, type Sheet } from './admin';
import { CONTACTED } from './commerce';
import { attendedBy, readServed } from './served';
import { callInfo, describeCall, isMissed, type CallRow } from './calls';
import { loadConfig } from './ingest.server';
import { CUSTOMERS_ONLY, isExcludedChat } from './monitor';
import { adReport, buildReport, type AdRow, type Report, type ReportChat } from './report';

const PAGE = 1000;
const MAX_CHATS = 5000;
const MAX_MESSAGES = 30_000;
interface Page<T> { data: T[] | null; error: { message: string } | null }
/** La base entrega máximo 1.000 filas por consulta. `partial` avisa si se llegó al tope: nunca se recorta en silencio. */
export async function readAll<T>(max: number, page: (from: number, to: number) => PromiseLike<Page<T>>): Promise<{ rows: T[]; partial: boolean }> {
  const rows: T[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const r = await page(from, from + PAGE - 1);
    if (r.error) throw new Error(r.error.message);
    rows.push(...(r.data ?? []));
    if ((r.data?.length ?? 0) < PAGE) return { rows, partial: false };
  }
  return { rows, partial: true };
}
/** Días completos con la hora de Colombia. */
const bounds = (r: RangeInput) => ({ start: `${r.from}T05:00:00.000Z`, end: new Date(Date.parse(`${r.to}T05:00:00.000Z`) + 86_400_000).toISOString() });
const numbers = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, number | null>;

const CHAT = 'id,line_id,contact_id,stage,stage_source,stage_evidence,main_topic,products,models,payments,cities,prices,wholesale,first_t,last_t,last_from_me,last_message_preview,unread_count,waiting,waiting_since,waiting_sec,cold,auto_summary,metrics,opportunity_score,opportunity_level,follow_up_priority,assigned_to,temperature,ai_summary,ai_summary_t,contacts(display_name,phone,email,cities,tags,do_not_contact,consent_status)' as const;
function readChats(s: Session, lineId: string | null, period?: { start: string; end: string }) {
  return readAll(MAX_CHATS, (from, to) => {
    let q = s.mine.from('conversations').select(CHAT).or(CUSTOMERS_ONLY);
    if (lineId) q = q.eq('line_id', lineId);
    if (period) q = q.gte('last_t', period.start).lt('first_t', period.end);
    return q.order('last_t', { ascending: false, nullsFirst: false }).order('id').range(from, to);
  });
}
type Chat = Awaited<ReturnType<typeof readChats>>['rows'][number];

async function readLines(s: Session) {
  const r = await s.mine.from('whatsapp_lines').select('id,display_name,phone').is('deleted_at', null).order('display_name');
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export async function adminOnly(s: Session) {
  const { org } = await actor(s);
  const r = await s.mine.rpc('has_role', { _user_id: s.userId, _role: 'admin' });
  if (r.error) throw new Error(r.error.message);
  if (r.data !== true) throw new CommerceError('Solo un administrador puede hacer esto.');
  return org;
}

const toReport = (c: Chat): ReportChat => ({
  lineId: c.line_id, stage: c.stage, topic: c.main_topic, firstT: c.first_t, unread: c.unread_count ?? 0, waiting: c.waiting ?? false, cold: c.cold ?? false, wholesale: c.wholesale ?? false, payments: c.payments ?? [], models: c.models ?? [], cities: c.cities ?? [], ad: adName(c.metrics), metrics: numbers(c.metrics),
});
const adName = (metrics: unknown) => { const a = (metrics as { ad?: unknown } | null)?.ad; return typeof a === 'string' ? a : null; };
/** Lo que leyó la IA, si no han llegado mensajes después. */
const reviewOf = (c: Chat): AiResult | null => (c.ai_summary && c.ai_summary_t && c.last_t && Date.parse(c.ai_summary_t) >= Date.parse(c.last_t) ? c.ai_summary as AiResult : null);

// ---------- Conversaciones del periodo ----------
export interface MonitorChat {
  id: string; lineId: string; name: string; phone: string; stage: string; byAi: boolean; evidence: string; summary: string; next: string; temperature: string | null; lastT: string | null; lastOut: boolean; unread: number; waiting: boolean; waitingSec: number; fresh: boolean; wholesale: boolean; ad: string | null;
  calls: number; missed: number; firstReply: number | null; reply: number | null; received: number; sent: number;
}
/** La tabla del Dashboard: cada chat con movimiento en el periodo, con sus tiempos. Filtra en el servidor y dice cuántos hay en total. */
export async function chats(s: Session, input: ChatsInput): Promise<{ rows: MonitorChat[]; total: number; partial: boolean }> {
  const { org, manager } = await actor(s); if (!manager) throw new CommerceError('Solo un administrador o supervisor puede ver esto.');
  const period = bounds(input.range);
  const [config, read] = await Promise.all([loadConfig(s.admin, org), readChats(s, input.range.lineId, period)]);
  const text = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); const term = text(input.search.trim()); const digits = /^[\d\s+()-]+$/.test(term) ? term.replace(/\D/g, '') : '';
  const isFresh = (c: Chat) => !!c.first_t && Date.parse(c.first_t) >= Date.parse(period.start) && Date.parse(c.first_t) < Date.parse(period.end);
  const keep: Record<ChatsInput['only'], (c: Chat) => boolean> = {
    all: () => true, waiting: (c) => !!c.waiting, unread: (c) => (c.unread_count ?? 0) > 0, cold: (c) => !!c.cold, wholesale: (c) => !!c.wholesale, fresh: isFresh,
    calls: (c) => (numbers(c.metrics)['n_calls'] ?? 0) > 0, missed: (c) => (numbers(c.metrics)['n_calls_missed_in'] ?? 0) > 0, late: (c) => (numbers(c.metrics)['sla_breaches'] ?? 0) > 0,
  };
  const found = read.rows.filter((c) => keep[input.only](c) && (!input.stage || c.stage === input.stage) && (!term || (digits.length > 3 ? (c.contacts?.phone ?? '').includes(digits)
    : text([nameOf(c), c.main_topic, list(c.products), list(c.models), list(c.cities), list(c.payments), list(c.contacts?.tags), c.auto_summary, c.stage, adName(c.metrics)].join(' ')).includes(term))));
  if (input.only === 'waiting') found.sort((a, b) => waited(b, config) - waited(a, config)); // Quien más lleva esperando, primero.
  return {
    total: found.length, partial: read.partial,
    rows: found.slice(0, input.limit).map((c): MonitorChat => {
      const m = numbers(c.metrics), ai = reviewOf(c);
      return { id: c.id, lineId: c.line_id, name: nameOf(c), phone: phoneOf(c.contacts?.phone), stage: c.stage, byAi: c.stage_source === 'IA', evidence: c.stage_evidence ?? '', summary: ai?.resumen || c.auto_summary || '', next: ai?.siguiente_paso ?? '', temperature: c.temperature, lastT: c.last_t, lastOut: c.last_from_me ?? false, unread: c.unread_count ?? 0,
        waiting: c.waiting ?? false, waitingSec: c.waiting ? waited(c, config) : 0, fresh: isFresh(c), wholesale: c.wholesale ?? false, ad: adName(c.metrics), calls: m['n_calls'] ?? 0, missed: m['n_calls_missed_in'] ?? 0, firstReply: m['first_response_sec'] ?? null, reply: m['avg_response_sec'] ?? null, received: m['n_in'] ?? 0, sent: m['n_out'] ?? 0 };
    }),
  };
}

// ---------- Dashboard ----------
export interface Dashboard { report: Report; ads: AdRow[]; partial: boolean; drafts: { approved: number; edited: number; auto: number; silent: number; discarded: number } }
export async function dashboard(s: Session, range: RangeInput): Promise<Dashboard> {
  const { org, manager } = await actor(s); if (!manager) throw new CommerceError('Solo un administrador o supervisor puede ver esto.');
  const period = bounds(range);
  const [config, lines, read, messages, drafts] = await Promise.all([
    loadConfig(s.admin, org), readLines(s),
    readChats(s, range.lineId, period),
    readAll(MAX_MESSAGES, (from, to) => {
      let q = s.mine.from('messages').select('conversation_id,line_id,t,from_me,is_auto,type,source,ack').gte('t', period.start).lt('t', period.end);
      if (range.lineId) q = q.eq('line_id', range.lineId);
      return q.order('t').order('id').range(from, to);
    }),
    readAll(MAX_CHATS, (from, to) => {
      let q = s.mine.from('ai_drafts').select('status,body').gte('created_at', period.start).lt('created_at', period.end);
      if (range.lineId) q = q.eq('line_id', range.lineId);
      return q.order('created_at').order('id').range(from, to);
    }),
  ]);
  // Un chat que sigue activo hoy no cuenta en una semana en la que nadie escribió.
  const active = new Set(messages.rows.map((m) => m.conversation_id));
  const chats = read.rows.filter((c) => messages.partial || active.has(c.id)).map(toReport);
  // Los mensajes con números internos no son de clientes.
  const customers = new Set(read.rows.map((c) => c.id));
  const sent = messages.rows.filter((m) => !(m.from_me && m.ack === -1) && (read.partial || customers.has(m.conversation_id))).map((m) => ({
    chatId: m.conversation_id, lineId: m.line_id, t: m.t, fromMe: m.from_me,
    human: m.from_me && !m.is_auto && m.source !== 'ai_auto_sent' && !['call_log', 'revoked', 'ciphertext'].includes(m.type),
  }));
  const status = (name: string) => drafts.rows.filter((d) => d.status === name).length;
  // Quitar el aviso de «Respi no contesta» no es descartar un borrador.
  const notices = drafts.rows.filter((d) => d.status === 'discarded' && !d.body).length;
  return {
    report: buildReport(chats, sent, lines.filter((l) => !range.lineId || l.id === range.lineId).map((l) => l.id), period.start, period.end),
    ads: adReport(chats, period.start, period.end, config.sla_minutes),
    partial: read.partial || messages.partial || drafts.partial,
    drafts: { approved: status('sent'), edited: status('sent_edited'), auto: status('auto_sent'), silent: status('blocked') + notices, discarded: status('discarded') - notices },
  };
}

/** Resultados por anuncio de los últimos días, para juzgar una pieza por los compradores que trae. */
export async function adsSince(s: Session, org: string, days: number): Promise<AdRow[]> {
  const period = { start: new Date(Date.now() - days * 86_400_000).toISOString(), end: new Date(Date.now() + 60_000).toISOString() };
  const [config, read] = await Promise.all([loadConfig(s.admin, org), readChats(s, null, period)]);
  return adReport(read.rows.map(toReport), period.start, period.end, config.sla_minutes);
}

// ---------- Llamadas ----------
export interface CallsData { calls: CallRow[]; people: Record<string, { name: string; phone: string; doNotContact: boolean }>; toReturn: string[]; partial: boolean }
export async function calls(s: Session, range: RangeInput): Promise<CallsData> {
  if (!(await actor(s)).manager) throw new CommerceError('Solo un administrador o supervisor puede ver esto.');
  const period = bounds(range);
  const read = await readAll(MAX_CHATS, (from, to) => {
    let q = s.mine.from('messages').select('id,conversation_id,line_id,t,from_me,duration,extra').eq('type', 'call_log').gte('t', period.start).lt('t', period.end);
    if (range.lineId) q = q.eq('line_id', range.lineId);
    return q.order('t', { ascending: false }).order('id').range(from, to);
  });
  const rows = read.rows.map((m): CallRow => ({ id: m.id, chatId: m.conversation_id, lineId: m.line_id, t: m.t, out: m.from_me, ...callInfo(m.extra, m.duration) }));
  const ids = [...new Set(rows.map((c) => c.chatId))]; const people: CallsData['people'] = {}; const waiting = new Set<string>();
  for (let i = 0; i < ids.length; i += 80) {
    const r = await s.mine.from('conversations').select('id,waiting,hidden_at,contacts(display_name,phone,do_not_contact)').in('id', ids.slice(i, i + 80));
    if (r.error) throw new Error(r.error.message);
    for (const c of r.data) {
      if (isExcludedChat(c.hidden_at)) continue; // Un número interno no es un cliente.
      people[c.id] = { name: c.contacts?.display_name ?? 'Oculto por WhatsApp', phone: c.contacts?.phone ? phoneOf(c.contacts.phone) : '', doNotContact: c.contacts?.do_not_contact ?? false };
      if (c.waiting) waiting.add(c.id);
    }
  }
  // Por devolver: la última llamada perdida de cada cliente al que nadie le ha respondido todavía.
  const toReturn: string[] = []; const seen = new Set<string>();
  for (const c of rows) if (!c.out && isMissed(c) && waiting.has(c.chatId) && !seen.has(c.chatId)) { seen.add(c.chatId); toReturn.push(c.id); }
  return { calls: rows.filter((c) => people[c.chatId]), people, toReturn, partial: read.partial };
}

// ---------- Exportes ----------
const when = (iso: string | null) => (iso ? new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ') : '');
const list = (values: (string | null)[] | null | undefined) => [...new Set((values ?? []).filter(Boolean))].join(', ');
const yes = (value: boolean | null | undefined) => (value ? 'Sí' : 'No');
const secs = (value: number | null | undefined) => (value == null ? '' : fmtSecs(value));
const money = (values: number[] | null) => (values ?? []).map(fmtCop).join(' / ');
const phoneOf = (phone: string | null | undefined) => (phone ? `+${phone.replace(/\D/g, '').replace(/^(?=3\d{9}$)/, '57')}` : 'Oculto por WhatsApp');
const nameOf = (c: Chat) => c.contacts?.display_name ?? 'Oculto por WhatsApp';
const link = (c: Chat) => (c.contacts?.phone && !c.contacts.do_not_contact ? `https://wa.me/${phoneOf(c.contacts.phone).slice(1)}` : '');
const waited = (c: Chat, config: Required<Config>) => (c.waiting_since ? businessSeconds(Date.parse(c.waiting_since) / 1000, Date.now() / 1000, config) : c.waiting_sec) ?? 0;
const PRIVACY = 'Contiene datos personales. Ley 1581 de 2012: úsalo solo para atender a estos clientes, no lo compartas y bórralo cuando ya no lo necesites.';

/** Una hoja por línea. */
function perLine(chats: Chat[], head: string[], row: (c: Chat) => Cell[], lineName: (id: string) => string, choices: Record<number, string[]>): Sheet[] {
  const ids = [...new Set(chats.map((c) => c.line_id))];
  return ids.length ? ids.map((id) => ({ name: lineName(id), rows: [head, ...chats.filter((c) => c.line_id === id).map(row)], choices })) : [{ name: 'Sin datos', rows: [head] }];
}
/** Los datos con los que se calcula el puntaje: así el motivo del Excel es el mismo de la pantalla. */
const deal = (c: Chat) => ({ stage: c.stage, prices: c.prices ?? [], payments: c.payments ?? [], models: c.models ?? [], cities: c.cities ?? [], n_in: numbers(c.metrics)['n_in'] ?? 0, waiting: c.waiting ?? false });
const kindOf = (c: Chat) => (c.wholesale ? 'Mayorista' : 'Cliente final');

const CHAT_HEAD = ['Línea', 'Número', 'Nombre', 'Etapa', 'Tema', 'Productos', 'Modelos', 'Mayorista', 'Anuncio', 'Forma de pago', 'Ciudad', 'Precios cotizados', 'Sin leer', 'Esperando', 'Espera (horario laboral)', 'Fría', 'Inicio', 'Último mensaje', 'Duración', '1.ª respuesta', 'Respuesta promedio', 'Respuesta máxima', 'Fuera de SLA', 'Mensajes del cliente', 'Mensajes del asesor', 'Automáticos', 'Notas de voz', 'Llamadas del cliente', 'Llamadas del asesor', 'Llamadas perdidas', 'Tiempo en llamada', 'Temperatura', 'Etiquetas', 'Resumen', 'Resumen de la IA', 'Siguiente paso'];
const FOLLOW_HEAD = ['Prioridad', 'Nombre', 'Teléfono', 'Abrir chat', 'Etapa', 'Temperatura', 'Tipo de cliente', 'Esperando (h)', 'Tema', 'Productos', 'Modelos', 'Precio', 'Último contacto', 'Último mensaje de', 'Último mensaje', 'Resumen', '¿Contactado?', 'Fecha de contacto', 'Resultado / notas'];
const BEST_HEAD = ['Puntaje', 'Nivel', 'Nombre', 'Teléfono', 'Abrir chat', 'Etapa', 'Temperatura', 'Tipo de cliente', 'Productos', 'Modelos', 'Forma de pago', 'Ciudad', 'Por qué puede cerrar', 'Acción sugerida', 'Precio', 'Último contacto', 'Último mensaje', '¿Contactado?', 'Resultado / notas'];
const CLIENT_HEAD = ['Nombre', 'Teléfono', 'Correo', 'Lo atendió', 'Responsable', 'Líneas', 'Conversaciones', 'Etapa más reciente', 'Mayorista', 'Productos', 'Modelos', 'Formas de pago', 'Ciudades', 'Etiquetas', 'Primer contacto', 'Último contacto', 'No contactar', 'Autorización de datos'];

export async function exportFile(s: Session, kind: ExportKind, range: RangeInput): Promise<ExportFile> {
  const org = await adminOnly(s);
  const whole = WHOLE.includes(kind);
  const period = bounds(range);
  const [config, lines, read] = await Promise.all([loadConfig(s.admin, org), readLines(s), readChats(s, range.lineId, whole ? undefined : period)]);
  const lineName = (id: string) => { const l = lines.find((x) => x.id === id); return (l?.display_name ?? l?.phone ?? 'Línea').split(' · ')[0]!; };
  const chats = read.rows;
  const open = chats.filter((c) => !['Venta cerrada', 'Perdido'].includes(c.stage));
  let { partial } = read;
  let sheets: Sheet[];

  if (kind === 'conversaciones') {
    const rows = chats.map((c): Cell[] => {
      const m = numbers(c.metrics);
      return [lineName(c.line_id), phoneOf(c.contacts?.phone), nameOf(c), c.stage, c.main_topic, list(c.products), list(c.models), yes(c.wholesale), adName(c.metrics) ?? '', list(c.payments), list(c.cities), money(c.prices), c.unread_count ?? 0, yes(c.waiting), c.waiting ? secs(waited(c, config)) : '', yes(c.cold), when(c.first_t), when(c.last_t),
        secs(m['duration_sec']), secs(m['first_response_sec']), secs(m['avg_response_sec']), secs(m['max_response_sec']), m['sla_breaches'] ?? 0, m['n_in'] ?? 0, m['n_out'] ?? 0, m['n_out_auto'] ?? 0, m['n_audio'] ?? 0, m['n_calls_in'] ?? 0, m['n_calls_out'] ?? 0, m['n_calls_missed_in'] ?? 0, m['call_secs'] ? secs(m['call_secs']) : '', c.temperature, list(c.contacts?.tags), c.auto_summary, reviewOf(c)?.resumen ?? '', reviewOf(c)?.siguiente_paso ?? ''];
    });
    const summary = lines.filter((l) => !range.lineId || l.id === range.lineId).map((l): Cell[] => {
      const own = chats.filter((c) => c.line_id === l.id);
      return [lineName(l.id), own.length, own.filter((c) => c.waiting).length, own.filter((c) => c.unread_count).length, own.filter((c) => c.cold).length, own.reduce((n, c) => n + (numbers(c.metrics)['sla_breaches'] ?? 0), 0)];
    });
    sheets = [{ name: 'Conversaciones', rows: [CHAT_HEAD, ...rows] }, { name: 'Resumen por línea', rows: [['Línea', 'Conversaciones', 'Esperando', 'Sin leer', 'Frías', 'Fuera de SLA'], ...summary] }];
  } else if (kind === 'mensajes') {
    const messages = await readAll(MAX_MESSAGES, (from, to) => s.mine.from('messages').select('conversation_id,t,from_me,type,body,is_auto,source,ack,duration,extra').eq('line_id', range.lineId!).gte('t', period.start).lt('t', period.end).order('t').order('id').range(from, to));
    partial ||= messages.partial;
    const byId = new Map(chats.map((c) => [c.id, c]));
    const own = messages.rows.filter((m) => read.partial || byId.has(m.conversation_id)); // Sin los números internos.
    sheets = [{ name: 'Mensajes', rows: [['Fecha', 'Cliente', 'Número', 'Quién escribe', 'Tipo', 'Mensaje', 'Estado'], ...own.map((m): Cell[] => {
      const c = byId.get(m.conversation_id);
      const who = !m.from_me ? 'Cliente' : m.source === 'ai_auto_sent' ? 'Respi' : m.is_auto ? 'Automático' : lineName(range.lineId!);
      return [when(m.t), c ? nameOf(c) : '', phoneOf(c?.contacts?.phone), who, (TYPE_LABEL[m.type] ?? 'texto').replace(/[[\]]/g, ''), m.type === 'call_log' ? describeCall(callInfo(m.extra, m.duration), m.from_me) : m.body, m.ack === -1 ? 'No enviado' : ''];
    })] }];
  } else if (kind === 'seguimiento') {
    const pending = open.filter((c) => c.follow_up_priority).sort((a, b) => a.follow_up_priority!.localeCompare(b.follow_up_priority!));
    sheets = perLine(pending, FOLLOW_HEAD, (c) => [c.follow_up_priority, nameOf(c), phoneOf(c.contacts?.phone), link(c), c.stage, c.temperature, kindOf(c), c.waiting ? Math.round(waited(c, config) / 360) / 10 : '', c.main_topic, list(c.products), list(c.models), money(c.prices), when(c.last_t), c.last_from_me ? 'Asesor' : 'Cliente', c.last_message_preview, c.auto_summary, '', '', ''], lineName, { 16: [...CONTACTED] });
  } else if (kind === 'oportunidades') {
    const best = open.filter((c) => (c.opportunity_score ?? 0) >= 35 && c.stage !== 'Solo mensaje automatizado').sort((a, b) => b.opportunity_score! - a.opportunity_score!);
    sheets = perLine(best, BEST_HEAD, (c) => [c.opportunity_score, c.opportunity_level, nameOf(c), phoneOf(c.contacts?.phone), link(c), c.stage, c.temperature, kindOf(c), list(c.products), list(c.models), list(c.payments), list(c.cities), opportunityScore(deal(c), reviewOf(c) ?? {}).why.join(', '), opportunityAction(deal(c), reviewOf(c) ?? {}), money(c.prices), when(c.last_t), c.last_message_preview, '', ''], lineName, { 17: [...CONTACTED] });
  } else if (kind === 'anuncios') {
    // Los mismos campos que MonitorWS le enviaba al optimizador de creativos: solo cifras, sin un solo dato de clientes.
    const ads = new Map(config.ads.map((a) => [a.name, a.wholesale]));
    sheets = [{ name: 'Anuncios', rows: [['anuncio', 'anuncio_para_mayoristas', 'semana', 'conversaciones', 'siguieron_escribiendo', 'mayoristas', 'cotizados', 'pasados_a_gerente', 'en_financiacion', 'visitas_agendadas', 'ventas', 'sin_respuesta', 'primera_respuesta_mediana_min', 'primera_respuesta_fuera_de_sla'],
      ...adReport(chats.map(toReport), period.start, period.end, config.sla_minutes).map((r): Cell[] => [r.ad, yes(ads.get(r.ad)), r.week, r.chats, r.kept, r.wholesale, r.quoted, r.manager, r.credit, r.visits, r.sales, r.silent, r.firstReply, r.late])] }];
  } else {
    // Un cliente por ficha, aunque haya escrito a varias líneas. `chats` viene del más reciente al más antiguo.
    const people = new Map<string, Chat[]>();
    for (const c of chats) people.set(c.contact_id, [...(people.get(c.contact_id) ?? []), c]);
    const everyone = [...people.values()];
    const all = (own: Chat[], pick: (c: Chat) => string[] | null) => list(own.flatMap((c) => pick(c) ?? []));
    const linesOf = (own: Chat[]) => [...new Set(own.map((c) => lineName(c.line_id)))];
    if (kind === 'google') {
      const rows = everyone.filter(([c]) => c!.contacts?.phone && !c!.contacts.do_not_contact).map((own): Cell[] => [nameOf(own[0]!), '', [own[0]!.stage, all(own, (c) => c.models)].filter(Boolean).join(' · '), ['Clientes ALVAGARA', ...linesOf(own).map((l) => `Clientes ${l}`)].join(' ::: '), 'Mobile', phoneOf(own[0]!.contacts!.phone)]);
      sheets = [{ name: 'Contactos', rows: [['First Name', 'Last Name', 'Notes', 'Labels', 'Phone 1 - Label', 'Phone 1 - Value'], ...rows] }];
    } else {
      const team = await listPeople(s); const person = (id: string) => team.find((p) => p.id === id)?.name ?? 'Otra persona';
      const served = (own: Chat[]) => attendedBy(own.map((c) => ({ lineId: c.line_id, lastT: c.last_t, served: readServed(c.metrics) })), lineName, person).map((a) => a.name).join(', ');
      const rows = everyone.map((own): Cell[] => {
        const c = own[0]!;
        return [nameOf(c), phoneOf(c.contacts?.phone), c.contacts?.email ?? '', served(own), list(own.map((x) => (x.assigned_to ? person(x.assigned_to) : null))), linesOf(own).join(', '), own.length, c.stage, yes(own.some((x) => x.wholesale)), all(own, (x) => x.products), all(own, (x) => x.models), all(own, (x) => x.payments), list([...(c.contacts?.cities ?? []), ...own.flatMap((x) => x.cities ?? [])]), list(c.contacts?.tags), when(own.flatMap((x) => x.first_t ?? []).sort()[0] ?? null), when(c.last_t), yes(c.contacts?.do_not_contact), CONSENT[(c.contacts?.consent_status ?? 'unknown') as keyof typeof CONSENT] ?? ''];
      });
      sheets = [{ name: 'Clientes', rows: [CLIENT_HEAD, ...rows] }, { name: 'Por línea', rows: [['Línea', 'Clientes'], ...lines.map((l): Cell[] => [lineName(l.id), everyone.filter((own) => own.some((c) => c.line_id === l.id)).length])] }];
    }
  }

  // Sin registro no hay descarga: los datos personales deben dejar rastro.
  const rows = sheets.reduce((n, x) => n + x.rows.length - 1, 0);
  const log = await s.admin.from('audit_log').insert({ org_id: org, user_id: s.userId, action: 'export_created', entity: 'exports', entity_id: kind, meta: { rows, ...range } });
  if (log.error) throw new Error(log.error.message);
  const today = when(new Date().toISOString());
  if (kind !== 'google') sheets.push({ name: 'Aviso', rows: [['Aviso de privacidad'], [PRIVACY], [whole ? `Información completa al ${today}` : `Periodo: ${range.from} a ${range.to}`], ...(partial ? [['Se llegó al límite de filas: faltan datos. Reduce el periodo o elige una línea.']] : [])] });
  return { name: `${EXPORTS[kind].replace(' (CSV)', '')} ${whole ? today.slice(0, 10) : `${range.from} a ${range.to}`}`, sheets, partial };
}

/** Derecho de acceso: todo lo que el CRM guarda de una persona. */
export async function contactFile(s: Session, id: string): Promise<ExportFile> {
  const org = await adminOnly(s);
  const c = await s.mine.from('contacts').select('display_name,phone,email,cities,tags,wholesale,do_not_contact,consent_status,consent_at,consent_source,created_at').eq('id', id).is('deleted_at', null).maybeSingle();
  if (c.error) throw new Error(c.error.message);
  if (!c.data) throw new CommerceError('Este cliente ya no está disponible.');
  const d = c.data;
  const chats = await s.mine.from('conversations').select('id,stage,auto_summary').eq('contact_id', id);
  if (chats.error) throw new Error(chats.error.message);
  const ids = chats.data.map((x) => x.id);
  const [messages, notes] = await Promise.all([
    readAll(MAX_MESSAGES, (from, to) => s.mine.from('messages').select('t,from_me,type,body,duration,extra').in('conversation_id', ids).order('t').order('id').range(from, to)),
    readAll(MAX_CHATS, (from, to) => s.mine.from('notes').select('created_at,body').in('conversation_id', ids).order('created_at').order('id').range(from, to)),
  ]);
  const request = await s.admin.from('data_requests').insert({ contact_id: id, kind: 'access', status: 'closed', closed_at: new Date().toISOString() });
  if (request.error) throw new Error(request.error.message);
  await audit(s, org, 'contact_exported', 'contacts', id, {});
  return {
    name: 'Datos del cliente', partial: messages.partial || notes.partial, sheets: [
      { name: 'Datos', rows: [['Dato', 'Valor'], ['Nombre', d.display_name], ['Teléfono', phoneOf(d.phone)], ['Correo', d.email], ['Ciudades', list(d.cities)], ['Etiquetas', list(d.tags)], ['Mayorista', yes(d.wholesale)], ['No contactar', yes(d.do_not_contact)],
        ['Autorización de datos', CONSENT[(d.consent_status ?? 'unknown') as keyof typeof CONSENT]], ['Fecha de la autorización', when(d.consent_at)], ['Cómo se autorizó', d.consent_source], ['En el CRM desde', when(d.created_at)], ...chats.data.flatMap((x): Cell[][] => [['Etapa', x.stage], ['Resumen', x.auto_summary]])] },
      { name: 'Mensajes', rows: [['Fecha', 'Quién escribe', 'Mensaje'], ...messages.rows.map((m): Cell[] => [when(m.t), m.from_me ? 'ALVAGARA' : 'Cliente', m.type === 'call_log' ? describeCall(callInfo(m.extra, m.duration), m.from_me) : m.body || (TYPE_LABEL[m.type] ?? '[adjunto]')])] },
      { name: 'Notas', rows: [['Fecha', 'Nota'], ...notes.rows.map((n): Cell[] => [when(n.created_at), n.body])] },
    ],
  };
}
