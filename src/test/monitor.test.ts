// Lo que vino de MonitorWS: anuncios de origen, mayoristas, ventas cerradas, números internos, resultados por anuncio y revisión con IA. Datos inventados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFailures } from '@/lib/ai-providers.server';
import { analyze, DEFAULT_CONFIG, opportunityScore, rulesStamp, type Msg } from '@/lib/analysis/rules';
import { ingestMessage, recompute, refreshStale } from '@/lib/ingest.server';
import { cleanExcluded, DEFAULT_ADS, EXCLUDED_AT, isExcluded, monitorInput, readMonitor } from '@/lib/monitor';
import { reviewChat, reviewPending, saveMonitor } from '@/lib/monitor.server';
import { quickBody } from '@/lib/quick-replies';
import { adReport, NO_AD, type ReportChat } from '@/lib/report';
import { memory, type Row } from './memory';

const monday = Date.parse('2026-12-14T15:00:00Z') / 1000; // Lunes, 10:00 a. m. en Colombia.
const config = { ...DEFAULT_CONFIG, ads: DEFAULT_ADS };
const says = (body: string, minute: number, from_me = false): Msg => ({ t: monday + minute * 60, from_me, type: 'chat', body });
const run = (...m: Msg[]) => analyze(m, {}, config, monday + 3600);

describe('de qué anuncio llegó y si es mayorista', () => {
  it('el texto del anuncio dice el origen, pero no prueba que revenda', () => {
    const only = run(says('Hola, compro tecnología para revender y quiero conocer los precios mayoristas.', 0)); expect(only).toMatchObject({ ad: 'Revendedores', wholesale: false });
    expect(run(says('hola compro tecnologia para revender y quiero 1 iphone', 0))).toMatchObject({ ad: 'Revendedores', wholesale: false });
    expect(run(says('Hola, compro tecnología para revender y mas', 0), says('tengo una tienda en Cali, necesito 20 unidades', 1))).toMatchObject({ ad: 'Revendedores', wholesale: true });
  });
  it('lo que dice el asesor no vuelve mayorista al cliente', () => {
    expect(run(says('tienen iphone 15?', 0), says(quickBody('/distribuidormayorista'), 1, true)).wholesale).toBe(false); expect(run(says('me das la lista de precios?', 0)).wholesale).toBe(true);
  });
  it('un chat sin anuncio no inventa uno', () => expect(run(says('hola', 0)).ad).toBeNull());
});
describe('venta cerrada', () => {
  it.each([['ya te transferí', false], ['te envío el comprobante', false], ['ya me llegó el celular, gracias', false], ['¡Pago confirmado! Gracias por tu compra', true], ['Te adjunto la factura', true]] as [string, boolean][])('«%s» la cierra', (t, me) => expect(run(says('quiero el iphone 15', 0), says('Listo', 1, true), says(t, 2, me)).stage).toBe('Venta cerrada'));
  it.each([['ya te llegó el equipo?', true], ['¿me dan comprobante de pago?', false], ['mañana te transfiero', false]] as [string, boolean][])('«%s» no la cierra', (t, me) => expect(run(says('quiero el iphone 15', 0), says('Listo', 1, true), says(t, 2, me)).stage).not.toBe('Venta cerrada'));
  it('deja de ser una oportunidad abierta', () => expect(opportunityScore({ stage: 'Venta cerrada', prices: [1], n_in: 20 })).toMatchObject({ score: 0, level: null }));
  it('una respuesta rápida («¡Te esperamos…!») no es una visita agendada', () => { expect(run(says('donde quedan?', 0), says(quickBody('/ubicacion'), 1, true)).stage).toBe('En conversación'); expect(run(says('voy mañana a la tienda', 0), says('Te esperamos', 1, true)).stage).toBe('Visita agendada'); });
});
describe('números y usuarios internos', () => {
  it('se comparan completos, con o sin indicativo', () => {
    const { items } = cleanExcluded(['+57 311 251 9377', '3112519377', ' @Bodega ', '']); expect(items).toEqual(['3112519377', '@Bodega']);
    expect(isExcluded({ phone: '573112519377' }, items)).toBe(true); expect(isExcluded({ phone: '573112519378' }, items)).toBe(false); expect(isExcluded({ saved_name: '@bodega' }, items)).toBe(true); expect(isExcluded({ saved_name: '@bodega norte' }, items)).toBe(false); expect(isExcluded({}, items)).toBe(false);
  });
  it('un número muy corto se rechaza', () => { expect(cleanExcluded(['311']).error).toMatch(/muy corto/); expect(monitorInput.safeParse({ excluded: ['12'], ads: [], review: false }).success).toBe(false); });
  it('sin ajustes guardados usa los tres anuncios de siempre', () => { expect(readMonitor({})).toEqual({ excluded: [], ads: DEFAULT_ADS, review: false }); expect(readMonitor({ monitor: { ads: [] } }).ads).toEqual([]); });
});
describe('resultados por anuncio', () => {
  const chat = (o: Partial<ReportChat>): ReportChat => ({ lineId: 'a', stage: 'Cotizado', topic: null, firstT: '2026-12-15T15:00:00Z', unread: 0, waiting: false, cold: false, wholesale: false, metrics: { n_in: 3, first_response_sec: 300 }, ...o });
  it('suma por semana y cuenta la venta aunque se cierre después', () => {
    const rows = adReport([chat({ ad: 'Revendedores', stage: 'Venta cerrada' }), chat({ ad: 'Revendedores', stage: 'Sin respuesta', metrics: { n_in: 1, first_response_sec: 1500 } }), chat({}), chat({ firstT: '2026-12-21T04:00:00Z', ad: 'Revendedores' }), chat({ firstT: '2026-11-01T15:00:00Z' })], '2026-12-14T05:00:00Z', '2026-12-22T05:00:00Z', 15);
    // El 21 a las 4:00 UTC todavía es domingo 20 en Colombia: cuenta en la semana del 14.
    expect(rows).toEqual([expect.objectContaining({ week: '2026-12-14', ad: 'Revendedores', chats: 3, kept: 2, sales: 1, quoted: 2, silent: 1, late: 1, firstReply: 5 }), expect.objectContaining({ ad: NO_AD, chats: 1 })]);
  });
});

// ---------- Con la base ----------
const ORG = 'org', LINE = { id: 'l1', org_id: ORG };
let t: Record<string, Row[]>;
const NOW = monday + 12 * 3600; // Lunes, 10 p. m.: fuera de horario.
function base(ai: Row = {}) {
  t = {
    org_settings: [{ org_id: ORG, ai, business_hours: DEFAULT_CONFIG.business_hours, sla_minutes: 15, cold_after_hours: 24, no_reply_hours: 3, auto_reply_patterns: [], followup_patterns: [], business_name: 'ALVAGARA', manager_name: null }],
    contacts: [{ id: 'k1', org_id: ORG, phone: '573001112233', wa_ids: ['573001112233@s.whatsapp.net'], saved_name: 'Bodega', push_name: null, custom_fields: { name_locked: true }, deleted_at: null, conversations: [{ id: 'c1' }] }, { id: 'k2', org_id: ORG, phone: '573009998877', wa_ids: [], saved_name: 'Cliente', push_name: null, custom_fields: {}, deleted_at: null, conversations: [{ id: 'c2' }] }],
    conversations: ['1', '2'].map((n) => ({ id: `c${n}`, org_id: ORG, line_id: 'l1', contact_id: `k${n}`, chat_id: n === '1' ? '573001112233@s.whatsapp.net' : 'x', stage: 'En conversación', stage_source: 'reglas', stage_evidence: null, first_t: null, last_t: new Date((monday + 300) * 1000).toISOString(), last_from_me: true, hidden_at: null, temperature: null, ai_summary: null, ai_summary_t: null, metrics: { n_out: 1, n_out_auto: 0 } })),
    messages: ['1', '2'].flatMap((n) => [{ id: `a${n}`, conversation_id: `c${n}`, line_id: 'l1', t: new Date(monday * 1000).toISOString(), from_me: false, type: 'chat', body: 'busco un iphone 15', ack: null }, { id: `b${n}`, conversation_id: `c${n}`, line_id: 'l1', t: new Date((monday + 300) * 1000).toISOString(), from_me: true, type: 'chat', body: 'Claro, ¿de qué color?', ack: 3 }]),
    whatsapp_lines: [{ id: 'l1', org_id: ORG, status: 'online', deleted_at: null, advisor_id: null }], stage_history: [], audit_log: [], profiles: [{ id: 'u', org_id: ORG, active: true }], ai_training_profiles: [], outbound_queue: [], ai_drafts: [], line_members: [],
  };
  for (const c of t['conversations']!) c['contacts'] = t['contacts']!.find((k) => k['id'] === c['contact_id']);
  const db = memory(t) as Row; db['rpc'] = async (name: string) => ({ data: name === 'current_org' ? ORG : true, error: null });
  return db as never;
}
const chat = (id: string) => t['conversations']!.find((c) => c['id'] === id)!;
const ANSWER = { cotizado: false, paso_a_gerente: false, financiacion_iniciada: true, visita_agendada: false, venta_cerrada: false, cliente_dejo_de_responder: false, mayorista: false, tema: 'iPhone', modelo: 'iPhone 15', resumen: 'Quiere un iPhone 15 a crédito.', siguiente_paso: 'Pedir el recibo del gas.', temperatura: 'caliente', evidencia: 'busco un iphone 15' };
let sent: string[] = [];
beforeEach(() => { sent = []; forgetFailures(); process.env['GROQ_API_KEY'] = 'prueba'; process.env['SUPABASE_SERVICE_ROLE_KEY'] ??= 'prueba'; vi.useFakeTimers({ now: NOW * 1000, toFake: ['Date'] }); vi.stubGlobal('fetch', async (_: string, i: { body: string }) => { sent.push(i.body); return Response.json({ choices: [{ message: { content: JSON.stringify(ANSWER) } }] }); }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete process.env['GROQ_API_KEY']; });

describe('excluir un número', () => {
  it('oculta su chat, no borra nada y lo devuelve al quitarlo', async () => {
    const db = base({ paused_lines: ['l9'] }); const s = { admin: db, mine: db, userId: 'u' } as never;
    await saveMonitor(s, { excluded: ['300 111 2233'], ads: DEFAULT_ADS, review: false });
    expect(chat('c1')['hidden_at']).toBe(EXCLUDED_AT); expect(chat('c2')['hidden_at']).toBeNull(); expect(t['messages']).toHaveLength(4);
    expect(t['org_settings']![0]!['ai']).toMatchObject({ paused_lines: ['l9'], monitor: { excluded: ['3001112233'] } }); // Conserva las demás claves.
    expect(t['contacts']![0]!['custom_fields']).toEqual({ name_locked: true, internal: true }); expect(JSON.stringify(t['audit_log'])).not.toContain('3001112233');
    // Un mensaje nuevo no lo devuelve a la Bandeja.
    await ingestMessage(db, LINE, { chat_id: '573001112233@s.whatsapp.net', wa_ids: [], phone: '573001112233', message: { id: 'n1', t: NOW, from_me: false, type: 'chat', body: 'hola' } });
    expect(chat('c1')['hidden_at']).toBe(EXCLUDED_AT);
    await saveMonitor(s, { excluded: [], ads: DEFAULT_ADS, review: false }); expect(chat('c1')['hidden_at']).toBeNull(); expect(t['contacts']![0]!['custom_fields']).toEqual({ name_locked: true });
  });
});
describe('revisión con IA', () => {
  it('guarda resumen, siguiente paso y temperatura, y el código calcula la etapa', async () => {
    const db = base(); const r = await reviewChat(db, 'c2', { groq: 'k' }, config); expect(r).toMatchObject({ temperatura: 'caliente', evidencia: 'busco un iphone 15' });
    expect(chat('c2')).toMatchObject({ stage: 'En financiación', stage_source: 'IA', temperature: 'caliente', follow_up_priority: '2 Alta' }); expect(chat('c2')['ai_summary']).toMatchObject({ siguiente_paso: 'Pedir el recibo del gas.' });
  });
  it('con mensajes nuevos vuelven a mandar las reglas; una venta con prueba manda siempre', async () => {
    const db = base(); await reviewChat(db, 'c2', { groq: 'k' }, config);
    t['messages']!.push({ id: 'z', conversation_id: 'c2', line_id: 'l1', t: new Date((monday + 600) * 1000).toISOString(), from_me: false, type: 'chat', body: 'ya te transferí', ack: null });
    await recompute(db, 'c2', config, {}, monday + 700); expect(chat('c2')).toMatchObject({ stage: 'Venta cerrada', stage_source: 'reglas' });
  });
  it('una etapa puesta a mano no la cambia la IA', async () => { const db = base(); Object.assign(chat('c2'), { stage: 'Perdido', stage_source: 'manual' }); await reviewChat(db, 'c2', { groq: 'k' }, config); expect(chat('c2')).toMatchObject({ stage: 'Perdido', stage_source: 'manual' }); });
  it('no muestra como prueba una frase que no está en el chat, ni le envía datos personales', async () => {
    const db = base(); ANSWER.evidencia = 'quiero pagar ya mismo'; t['messages']![2]!['body'] = 'busco un iphone 15, mi correo es ana@correo.com'; const r = await reviewChat(db, 'c2', { groq: 'k' }, config); ANSWER.evidencia = 'busco un iphone 15';
    expect(r!.evidencia).toBe(''); expect(sent.join()).not.toContain('ana@correo.com');
  });
  it('sola, revisa un chat por pulso, solo encendida, fuera de horario y sin tocar los internos', async () => {
    let db = base(); expect(await reviewPending(db, LINE, NOW * 1000 + 80_000, NOW * 1000)).toBe(false); expect(sent).toHaveLength(0);
    db = base({ monitor: { review: true } }); chat('c1')['hidden_at'] = EXCLUDED_AT;
    expect(await reviewPending(db, LINE, NOW * 1000 + 80_000, (monday + 3600) * 1000)).toBe(false); // Horario laboral.
    expect(await reviewPending(db, LINE, NOW * 1000 + 80_000, NOW * 1000)).toBe(true); expect(chat('c2')['ai_summary']).not.toBeNull(); expect(chat('c1')['ai_summary']).toBeNull();
    expect(await reviewPending(db, LINE, NOW * 1000 + 80_000, NOW * 1000)).toBe(false); expect(sent).toHaveLength(1); // Ya no queda nada por revisar.
  });
});
it('los chats analizados con reglas anteriores se ponen al día solos', async () => {
  const db = base(); await refreshStale(db, LINE, NOW); expect(chat('c2')['metrics']).toMatchObject({ rules: rulesStamp(DEFAULT_ADS), n_in: 1 });
});
