// Análisis para el administrador: todas las cifras se calculan aquí. La IA solo las explica. Sin acceso a datos.
import { z } from 'zod';
import { businessSeconds, type Config } from './analysis/rules';
import { LOST, WON } from './pipeline';

export const PERIODS = { hoy: 'Hoy', ayer: 'Ayer', semana: 'Últimos 7 días', mes: 'Últimos 30 días' } as const;
export type Period = keyof typeof PERIODS;
const period = z.enum(Object.keys(PERIODS) as [Period, ...Period[]]);
const text = (max: number) => z.string().trim().max(max);
export const periodInput = z.object({ period });
export const analystInput = z.object({ question: text(400).min(3, 'Escribe tu pregunta'), period, before: z.array(z.object({ question: text(400), answer: text(3000) })).max(3) });
export const analystKeyInput = z.object({ key: z.string().trim().min(20, 'La clave está incompleta').max(300).nullable() });
export interface Analysis { question: string; period: Period; answer: string; points: { kind: 'bien' | 'atencion' | 'dato'; text: string }[]; actions: string[]; clients: Client[]; note: string; at: string }

const DAY = 86_400_000; const BOGOTA = 5 * 3_600_000; // Colombia: siempre UTC-5.
const midnight = (now: number) => Math.floor((now - BOGOTA) / DAY) * DAY + BOGOTA;
/** El periodo y otro igual justo antes, para comparar. «Hoy» se compara con ayer hasta la misma hora. */
export function spanOf(p: Period, now: number) {
  const today = midnight(now);
  const [start, end, back] = p === 'hoy' ? [today, now, DAY] : p === 'ayer' ? [today - DAY, today, DAY] : p === 'semana' ? [today - 6 * DAY, now, 7 * DAY] : [today - 29 * DAY, now, 30 * DAY];
  return { start, end, before: { start: start - back, end: end - back } };
}
/** La pregunta manda sobre el periodo elegido: «¿cómo fue ayer?». */
export function periodIn(question: string, chosen: Period): Period {
  const q = question.toLowerCase();
  if (/\bayer\b/.test(q)) return 'ayer';
  if (/\b(mes|30 d[ií]as|mensual)\b/.test(q)) return 'mes';
  if (/\b(semana|7 d[ií]as|semanal)\b/.test(q)) return 'semana';
  if (/\b(hoy|ahora|este momento|en vivo|ahorita)\b/.test(q)) return 'hoy';
  return chosen;
}

export interface Msg { chat: string; line: string; t: number; out: boolean; auto: boolean; source: string; type: string; ack: number | null; by: string | null; answered: boolean }
export interface Chat { id: string; name: string; line: string; assigned: string | null; stage: string; waiting: boolean; since: number | null; lastOut: boolean; lastT: number | null; firstT: number | null; interest: string; cold: boolean }
export interface Line { id: string; name: string; advisor: string | null; status: string; sendEnabled: boolean }
export interface Task { assigned: string | null; due: number | null; done: boolean }
export interface Input {
  now: number; period: Period; config: Required<Config>; messages: Msg[]; chats: Chat[]; lines: Line[]; people: { id: string; name: string }[]; tasks: Task[];
  drafts: { status: string; notice: boolean }[]; stages: { chat: string; to: string; by: string | null; t: number }[]; partial: boolean;
}
export interface Client { id: string; name: string; advisor: string; minutes: number; stage: string; interest: string }
export interface Advisor {
  id: string; name: string; sent: number; lastHour: number; perMinute: number; best: number; activeMinutes: number; pace: number; chats: number; first: number | null; last: number | null;
  response: number | null; replies: number; late: number; waiting: number; onRead: number; won: number; callsOut: number; tasksLate: number; tasksOpen: number; line: string;
}
export interface Totals { received: number; sent: number; fresh: number; response: number | null; replies: number; late: number; won: number; lost: number }
export interface Insights {
  at: number; period: Period; partial: boolean; sla: number;
  live: { waiting: number; overdue: number; longest: number; onRead: number; unseen: number; perMinute: number; sentLastHour: number; receivedLastHour: number };
  totals: Totals; previous: Totals; advisors: Advisor[]; respi: { sent: number; approved: number; edited: number; discarded: number; pending: number };
  hours: { hour: number; received: number; sent: number }[]; stages: { stage: string; n: number }[]; lines: { name: string; status: string; sendEnabled: boolean }[];
  tasks: { open: number; late: number }; waitingList: Client[]; onReadList: Client[];
}

const median = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const within = (t: number, s: { start: number; end: number }) => t >= s.start && t < s.end;
/** Escribió una persona: ni los avisos automáticos, ni Respi sola, ni un envío que falló. */
const human = (m: Msg) => m.out && !m.auto && m.source !== 'ai_auto_sent' && m.ack !== -1 && m.type !== 'call_log' && m.type !== 'revoked';

export function buildInsights(x: Input): Insights {
  const { now, config } = x; const span = spanOf(x.period, now); const sla = config.sla_minutes * 60;
  const lineOf = new Map(x.lines.map((l) => [l.id, l])); const known = new Set(x.people.map((p) => p.id));
  const messages = [...x.messages].sort((a, b) => a.t - b.t);
  // Desde el celular de la línea no se sabe quién escribió: cuenta para la persona dueña de esa línea.
  const owner = (line: string) => lineOf.get(line)?.advisor ?? `linea:${line}`;
  const author = (m: Msg) => (m.by && known.has(m.by) ? m.by : owner(m.line));
  const keeper = (c: Chat) => (c.assigned && known.has(c.assigned) ? c.assigned : owner(c.line));
  const nameOf = (id: string) => x.people.find((p) => p.id === id)?.name ?? (id.startsWith('linea:') ? `Línea ${lineOf.get(id.slice(6))?.name ?? 'sin nombre'}` : 'Sin asignar');

  // Respuestas: desde el primer mensaje sin contestar hasta que alguien atiende, en horario laboral.
  const replies: { t: number; by: string; seconds: number }[] = []; const asked = new Map<string, number>(); const last = new Map<string, Msg>();
  for (const m of messages) {
    if (m.ack === -1 || m.type === 'revoked') continue;
    last.set(m.chat, m);
    if (!m.out) { if (m.type === 'call_log' && m.answered) asked.delete(m.chat); else if (!asked.has(m.chat)) asked.set(m.chat, m.t); continue; }
    const since = asked.get(m.chat);
    if (since === undefined || m.auto || (m.type === 'call_log' && !m.answered)) continue;
    asked.delete(m.chat);
    if (human(m) || m.type === 'call_log') replies.push({ t: m.t, by: author(m), seconds: businessSeconds(since / 1000, m.t / 1000, config) });
  }
  const totals = (s: { start: number; end: number }): Totals => {
    const r = replies.filter((y) => within(y.t, s));
    return {
      received: messages.filter((m) => !m.out && m.type !== 'call_log' && within(m.t, s)).length, sent: messages.filter((m) => human(m) && within(m.t, s)).length,
      fresh: x.chats.filter((c) => c.firstT !== null && within(c.firstT, s)).length, response: median(r.map((y) => y.seconds)), replies: r.length, late: r.filter((y) => y.seconds > sla).length,
      won: new Set(x.stages.filter((y) => y.to === WON && within(y.t, s)).map((y) => y.chat)).size, lost: new Set(x.stages.filter((y) => y.to === LOST && within(y.t, s)).map((y) => y.chat)).size,
    };
  };
  const client = (c: Chat, from: number): Client => ({ id: c.id, name: c.name, advisor: nameOf(keeper(c)), minutes: Math.max(0, Math.floor((now - from) / 60_000)), stage: c.stage, interest: c.interest });
  const open = x.chats.filter((c) => c.stage !== WON && c.stage !== LOST);
  const waiting = x.chats.filter((c) => c.waiting && c.since !== null).sort((a, b) => a.since! - b.since!);
  // «Nos dejó en visto»: el último mensaje es nuestro, WhatsApp lo marcó leído y no contestó. Solo la última semana.
  const ended = (ok: (ack: number) => boolean) => open.filter((c) => { const m = last.get(c.id); return c.lastOut && m?.out && m.type !== 'call_log' && now - m.t < 7 * DAY && m.ack !== null && ok(m.ack); });
  const onRead = ended((a) => a >= 3).sort((a, b) => (b.lastT ?? 0) - (a.lastT ?? 0));
  const inPeriod = messages.filter((m) => within(m.t, span)); const sent = inPeriod.filter(human);
  const hourAgo = { start: now - 3_600_000, end: now + 60_000 }; const recent = messages.filter((m) => human(m) && within(m.t, hourAgo));

  const ids = new Set([...x.lines.map((l) => owner(l.id)), ...messages.filter((m) => human(m) && within(m.t, span)).map(author), ...waiting.map(keeper)]);
  const advisors = [...ids].map((id): Advisor => {
    const mine = sent.filter((m) => author(m) === id); const r = replies.filter((y) => y.by === id && within(y.t, span)); const minutes = new Map<number, number>();
    for (const m of mine) { const k = Math.floor(m.t / 60_000); minutes.set(k, (minutes.get(k) ?? 0) + 1); }
    const hour = recent.filter((m) => author(m) === id).length; const tasks = x.tasks.filter((t) => !t.done && t.assigned === id);
    return {
      id, name: nameOf(id), sent: mine.length, lastHour: hour, perMinute: round(hour / 60, 2), best: Math.max(0, ...minutes.values()), activeMinutes: minutes.size, pace: minutes.size ? round(mine.length / minutes.size) : 0,
      chats: new Set(mine.map((m) => m.chat)).size, first: mine[0]?.t ?? null, last: mine.at(-1)?.t ?? null, response: median(r.map((y) => y.seconds)), replies: r.length, late: r.filter((y) => y.seconds > sla).length,
      waiting: waiting.filter((c) => keeper(c) === id).length, onRead: onRead.filter((c) => keeper(c) === id).length,
      won: new Set(x.stages.filter((y) => y.to === WON && within(y.t, span) && (y.by ?? (() => { const c = x.chats.find((z) => z.id === y.chat); return c ? keeper(c) : null; })()) === id).map((y) => y.chat)).size,
      callsOut: inPeriod.filter((m) => m.out && m.type === 'call_log' && author(m) === id).length, tasksLate: tasks.filter((t) => t.due !== null && t.due < now).length, tasksOpen: tasks.length,
      line: x.lines.filter((l) => l.advisor === id || `linea:${l.id}` === id).map((l) => (l.status === 'online' ? 'conectada' : 'sin conexión')).join(', ') || 'sin línea',
    };
  }).sort((a, b) => b.sent - a.sent || b.waiting - a.waiting || a.name.localeCompare(b.name));
  const hourOf = (t: number) => new Date(t - BOGOTA).getUTCHours();
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, received: inPeriod.filter((m) => !m.out && m.type !== 'call_log' && hourOf(m.t) === hour).length, sent: sent.filter((m) => hourOf(m.t) === hour).length })).filter((h) => h.received || h.sent);
  const stages = new Map<string, number>(); for (const c of x.chats) stages.set(c.stage, (stages.get(c.stage) ?? 0) + 1);
  const status = (...s: string[]) => x.drafts.filter((d) => s.includes(d.status) && !d.notice).length; const todo = x.tasks.filter((t) => !t.done);
  return {
    at: now, period: x.period, partial: x.partial, sla: config.sla_minutes,
    live: {
      waiting: waiting.length, overdue: waiting.filter((c) => businessSeconds(c.since! / 1000, now / 1000, config) > sla).length, longest: waiting[0] ? Math.floor((now - waiting[0].since!) / 60_000) : 0,
      onRead: onRead.length, unseen: ended((a) => a === 2).length, perMinute: round(recent.length / 60, 2), sentLastHour: recent.length, receivedLastHour: messages.filter((m) => !m.out && m.type !== 'call_log' && within(m.t, hourAgo)).length,
    },
    totals: totals(span), previous: totals(span.before), advisors,
    respi: { sent: inPeriod.filter((m) => m.source === 'ai_auto_sent' && m.ack !== -1).length, approved: status('sent'), edited: status('sent_edited'), discarded: status('discarded'), pending: status('pending') },
    hours, stages: [...stages].map(([stage, n]) => ({ stage, n })).sort((a, b) => b.n - a.n), lines: x.lines.map((l) => ({ name: l.name, status: l.status, sendEnabled: l.sendEnabled })),
    tasks: { open: todo.length, late: todo.filter((t) => t.due !== null && t.due < now).length },
    waitingList: waiting.slice(0, 12).map((c) => client(c, c.since!)), onReadList: onRead.slice(0, 12).map((c) => client(c, c.lastT ?? now)),
  };
}

export const spell = (minutes: number) => (minutes < 60 ? `${Math.round(minutes)} min` : minutes < 2880 ? `${Math.floor(minutes / 60)} h${Math.round(minutes % 60) ? ` ${Math.round(minutes % 60)} min` : ''}` : `${Math.floor(minutes / 1440)} días`);
export const spellSeconds = (s: number | null) => (s === null ? 'sin datos' : s < 60 ? `${Math.round(s)} s` : spell(s / 60));
export const clock = (t: number | null) => (t === null ? 'sin actividad' : new Date(t - BOGOTA).toISOString().slice(11, 16));
const LINE_STATUS: Record<string, string> = { online: 'conectada', offline: 'sin conexión', pending_qr: 'falta vincular el QR', connecting: 'conectando', logged_out: 'sesión cerrada', banned: 'bloqueada por WhatsApp', error: 'con error' };

/** Lo que lee la IA. Los clientes van con etiqueta ([C1]): su nombre nunca sale del CRM; el código lo pone en la respuesta. */
export function factsFor(i: Insights) {
  const clients = [...new Map([...i.waitingList, ...i.onReadList].map((c) => [c.id, c])).values()]; const tag = (c: Client) => `[C${clients.findIndex((y) => y.id === c.id) + 1}]`;
  const total = (t: Totals) => ({ mensajes_recibidos: t.received, mensajes_enviados_por_personas: t.sent, clientes_nuevos: t.fresh, tiempo_de_respuesta_tipico: spellSeconds(t.response), respuestas: t.replies, respuestas_tarde: t.late, ventas_cerradas: t.won, ventas_perdidas: t.lost });
  const list = (l: Client[]) => l.map((c) => `${tag(c)} ${spell(c.minutes)} · ${c.advisor} · ${c.stage}${c.interest ? ` · ${c.interest}` : ''}`);
  const top = (key: 'received' | 'sent') => [...i.hours].sort((a, b) => b[key] - a[key]).filter((h) => h[key]).slice(0, 3).map((h) => `${h.hour}:00 (${h[key]})`).join(', ') || 'sin datos';
  const facts = {
    fecha_y_hora: `${new Date(i.at - BOGOTA).toISOString().slice(0, 10)} ${clock(i.at)}`, periodo: PERIODS[i.period], meta_de_respuesta: `${i.sla} min en horario laboral`,
    EN_ESTE_MOMENTO: {
      clientes_esperando_que_les_respondamos: i.live.waiting, de_esos_pasaron_la_meta: i.live.overdue, espera_mas_larga: spell(i.live.longest),
      clientes_que_nos_dejaron_en_visto: i.live.onRead, clientes_que_aun_no_leen_nuestro_mensaje: i.live.unseen,
      mensajes_del_equipo_por_minuto: i.live.perMinute, mensajes_del_equipo_ultima_hora: i.live.sentLastHour, mensajes_de_clientes_ultima_hora: i.live.receivedLastHour,
    },
    ASESORES: i.advisors.map((a) => ({
      nombre: a.name, linea: a.line, mensajes: a.sent, ultima_hora: a.lastHour, por_minuto_ultima_hora: a.perMinute, por_minuto_cuando_esta_escribiendo: a.pace, maximo_en_un_minuto: a.best, clientes_atendidos: a.chats,
      primer_mensaje: clock(a.first), ultimo_mensaje: clock(a.last), tiempo_de_respuesta_tipico: spellSeconds(a.response), respuestas: a.replies, respuestas_tarde: a.late, clientes_esperandole: a.waiting, lo_dejaron_en_visto: a.onRead, ventas_cerradas: a.won, llamadas_hechas: a.callsOut, tareas_abiertas: a.tasksOpen, tareas_vencidas: a.tasksLate,
    })),
    PERIODO: total(i.totals), PERIODO_ANTERIOR: total(i.previous), horas_con_mas_mensajes_de_clientes: top('received'), horas_con_mas_respuestas: top('sent'),
    RESPI: { respuestas_enviadas_sola: i.respi.sent, borradores_enviados_sin_cambios: i.respi.approved, borradores_editados: i.respi.edited, borradores_descartados: i.respi.discarded, borradores_pendientes: i.respi.pending },
    ETAPAS: Object.fromEntries(i.stages.map((s) => [s.stage, s.n])), TAREAS: { abiertas: i.tasks.open, vencidas: i.tasks.late },
    LINEAS: i.lines.map((l) => `${l.name}: ${LINE_STATUS[l.status] ?? l.status}, envíos ${l.sendEnabled ? 'activados' : 'desactivados'}`),
    CLIENTES_ESPERANDO_mas_antiguos: list(i.waitingList), CLIENTES_QUE_NOS_DEJARON_EN_VISTO_recientes: list(i.onReadList),
  };
  return { facts: JSON.stringify(facts), clients };
}
