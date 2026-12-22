// Sección Anuncios: la nota, la lectura de la IA, el historial y los permisos. Todo con datos inventados y Gemini simulado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze, compare, dropPeriod, linkAd, removeReview, review, reviews, savePeriod, saveKey, suggest, writeVariants } from '@/lib/ads.server';
import { decryptKeys } from '@/lib/ai-writer.server';
import { checkEntity } from '@/lib/ads/checks';
import { unverifiedClaims } from '@/lib/ads/copy';
import type { AnalyzeInput } from '@/lib/ads/input';
import { cameraShift, fingerprint, frameTimes, shakeOf, type Gray } from '@/lib/ads/measure';
import { toSeen } from '@/lib/ads/perceive';
import { fatigueOf, periodInput } from '@/lib/ads/results';
import { calculate } from '@/lib/ads/score';
import type { AdForm, Reading, Seen, Summary } from '@/lib/ads/types';
import golden from './fixtures/ads-scores.json';
import { memory, type Row } from './memory';

const form: AdForm = { objetivo: 'ventas', perfil: 'auto', tipo_cliente: 'cliente_final', marca: 'ALVAGARA', producto: 'iPhone 15', perfil_comprador: '', texto_principal: 'Estrena iPhone 15 con garantía', titulo: 'iPhone 15', boton: 'Enviar mensaje de WhatsApp', keywords: ['iPhone 15'], ubicaciones: ['reels'], origen: null };
const HASH = (c: string) => Array<string>(5).fill(c.repeat(36));
const ask = (over: Partial<AnalyzeInput> = {}): AnalyzeInput => ({ form, audio: 'A'.repeat(40), frames: [0, 1, 2, 5].map((segundo) => ({ segundo, data: 'A'.repeat(40) })), vistas: [0, 1, 2, 5].map((segundo) => ({ segundo, data: 'B'.repeat(40) })),
  medido: { tipo_medio: 'video', nombre: 'reel.mp4', resolucion: [1080, 1920], duracion_segundos: 8, bitrate_kbps: 5000, calidad_iluminacion: 0.8, estabilidad_camara: 0.9, camara: null, cambios_visuales: [], huella: { hashes: [HASH('a')], baja_textura: false }, tiene_audio: true, sonido: Array(16).fill(true) }, ...over });
const SEEN = { textos: [{ texto: 'iPhone 15 con garantía', imagen: 1, box_2d: [450, 200, 520, 800], seguro: true }, { texto: 'Escríbenos', imagen: 4, box_2d: [900, 200, 950, 800], seguro: true }], productos: [{ nombre: 'celular', imagenes: [1, 2] }], voz: [{ inicio: 0, fin: 3, texto: 'Estrena tu iPhone 15 hoy' }] };
const READING = { resumen: 'Un iPhone 15 en la tienda.', avatar_detectado: 'Quien quiere estrenar', problema_o_deseo: 'estrenar', beneficio_principal: 'garantía', emocion_principal: 'aspiracion', intencion: 'mixta', etapa_embudo: 'compra', percepcion_precio: 'medio', tipo_cliente: 'cliente_final', angulo: 'estatus_aspiracion', estilo: 'producto_solo', gancho: { descripcion: 'Se ve el equipo', nombra_avatar_o_problema: true, menciona_beneficio: true }, producto_reconocible: 9, tipo_visual: 'fotografia', tema: 'garantia_calidad', marca: 'ALVAGARA', marca_en_gancho: false, marca_en_pantalla: false, encaje_perfil: 8, encaje_poder_adquisitivo: 8, encaje_compra_impulso: 7, senales_tipo_cliente: [], motivos_encaje: { perfil: 'ok', poder_adquisitivo: 'ok', compra_impulso: 'ok' }, razones: ['Se lee «iPhone 15 con garantía»', 'Dice «70% de descuento»'], desajustes: [], recomendaciones: [], copy_anuncio: { mismo_comprador: true, primera_linea_engancha: true, contradicciones: [], recomendaciones: [] } };

let t: Record<string, Row[]>, admin = true, queue: (object | number)[], sent: { model: string; store: boolean; input: { type: string; text?: string }[] }[];
const session = () => { const db = memory(t) as Row; db['rpc'] = async (name: string) => ({ data: name === 'current_org' ? 'org' : admin, error: null }); return { admin: db, mine: db, userId: 'u' } as never; };
beforeEach(async () => {
  process.env['SUPABASE_SERVICE_ROLE_KEY'] ??= 'prueba'; admin = true; queue = [{}]; sent = [];
  t = { org_settings: [], profiles: [{ id: 'u', org_id: 'org', active: true }], ai_training_profiles: [{ id: 'p', org_id: 'org', owner_id: null, user_id: null, line_id: null, api_key_secret_ref: null }], audit_log: [], ad_reviews: [], conversations: [], whatsapp_lines: [] };
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => { sent.push(JSON.parse(init.body as string)); const next = queue.shift() ?? 500; return typeof next === 'number' ? new Response('{}', { status: next }) : Response.json({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: JSON.stringify(next) }] }] }); });
  await saveKey(session(), 'clave-de-prueba-0123456789'); sent = [];
});
afterEach(() => vi.unstubAllGlobals());

describe('la nota', () => {
  it.each(golden.map((c, i) => [i, c] as const))('coincide con Andromeda en el caso %i', (_, c) => {
    const s = calculate(c.seen as unknown as Seen, c.form as AdForm, c.reading as unknown as Reading, c.hasEntity ? checkEntity(c.current as unknown as Summary, c.recent as unknown as Summary[]) : null);
    expect(Math.abs(s.score - c.score)).toBeLessThanOrEqual(0.11);
  });
  it('un dato que no está en el anuncio ni en el formulario queda señalado', () => { expect(unverifiedClaims(['Garantía de 24 meses por $3.000.000'], ['Garantía de 12 meses'])).not.toEqual([]); expect(unverifiedClaims(['Garantía de 12 meses'], ['Garantía de 12 meses'])).toEqual([]); });
});
describe('lo que se mide del video', () => {
  const picture = (dx: number): Gray => { const w = 160, h = 200, d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = 128 + 50 * Math.sin((x - dx) / 7) * Math.cos(y / 9) + 40 * Math.sin((x - dx + y) / 13); return { w, h, d }; };
  it('un paneo parejo no es temblor; una sacudida sí', () => {
    expect(cameraShift(picture(0), picture(2))![0] * Math.hypot(160, 200)).toBeCloseTo(2, 1); const at = (xs: number[]) => shakeOf(xs.map((x, i) => ({ t: i / 30, g: picture(x) })))!;
    expect(at([0, 2, 4]).shake).toBeLessThan(0.0005); expect(at([0, 3, 0]).shake).toBeGreaterThan(at([0, 2, 4]).shake * 10);
  });
  it('la huella reconoce la misma imagen y los momentos caben en el video', () => { expect(fingerprint(picture(0)).hashes[0]).toMatch(/^[0-9a-f]{36}$/); for (const d of [0.4, 2.5, 3.2, 15, 300]) { const f = frameTimes(d); expect(f.length).toBeLessThanOrEqual(12); expect(f.every((x) => x < d)).toBe(true); } });
});
describe('lo que lee la IA', () => {
  it('descarta cajas imposibles e imágenes que no existen', () => {
    const s = toSeen(ask().medido, [0, 1], { textos: [{ texto: 'Oferta', imagen: 1, box_2d: [900, 10, 100, 20], seguro: false }, { texto: 'oferta', imagen: 2, box_2d: [100, 100, 200, 5000], seguro: true }, { texto: 'fantasma', imagen: 9, box_2d: [], seguro: true }], productos: [{ nombre: 'celular', imagenes: [9] }], voz: [{ inicio: 5, fin: 99, texto: 'hola' }] }, 120);
    expect(s.textos).toEqual([{ texto: 'Oferta', segundo: 0, confianza: null, caja: [0.1, 0.1, 1, 0.2] }]); expect(s.productos).toEqual([]); expect(s.voz.segmentos[0]!.fin).toBe(8); expect(s.voz.sonido_de_fondo).toBe(1);
  });
});
describe('analizar', () => {
  it('guarda el informe, descarta lo que la IA inventó y no guarda la consulta en Google', async () => {
    queue = [SEEN, READING]; const r = await analyze(session(), ask()); expect(t['ad_reviews']).toHaveLength(1); expect(r.id).toBe(t['ad_reviews']![0]!['id']);
    expect(r.reading!.razones).toEqual(['Se lee «iPhone 15 con garantía»']); expect(r.score.avisos.join()).toMatch(/descartaron/); expect(r.score.score).toBeGreaterThan(40); expect(r.tapados[0]!.cajas[0]!.texto).toBe('Escríbenos');
    expect(sent.every((x) => x.store === false)).toBe(true); expect(sent[0]!.input.map((x) => x.type)).toEqual(['text', 'image', 'image', 'image', 'image', 'audio']); expect(sent[1]!.input[0]!.text).not.toMatch(/\{\w+\}/);
    expect(await review(session(), r.id!)).toMatchObject({ archivo: 'reel.mp4', score: { score: r.score.score } });
  });
  it('sin la segunda lectura da una nota parcial y lo dice', async () => { queue = [SEEN, 429, 429]; const r = await analyze(session(), ask()); expect(r.reading).toBeNull(); expect(r.score.avisos.join()).toMatch(/Sin lectura con IA.*límite/); expect(t['ad_reviews']![0]!['is_partial']).toBe(true); });
  it('si el primer modelo no tiene cupo, usa el otro', async () => { queue = [429, SEEN, READING]; await analyze(session(), ask()); expect(sent[0]!.model).not.toBe(sent[1]!.model); });
  it('la misma pieza otra vez no cuenta como repetida; otra igual sí', async () => {
    queue = [SEEN, READING, SEEN, READING, SEEN, READING]; const factor = (r: Awaited<ReturnType<typeof analyze>>) => r.score.factores.find((f) => f.factor.includes('entid') || f.factor.includes('entity'))?.valor;
    await analyze(session(), ask()); const same = await analyze(session(), ask()); const twin = await analyze(session(), ask({ medido: { ...ask().medido, huella: { hashes: [HASH('a'), HASH('a')], baja_textura: false } } })); expect(factor(twin) ?? 0).toBeLessThan(factor(same) ?? 1);
  });
  it('solo un administrador, con clave y hasta 40 al día', async () => {
    admin = false; await expect(analyze(session(), ask())).rejects.toThrow(/administrador/); await expect(reviews(session(), 30)).rejects.toThrow(/administrador/); admin = true;
    await saveKey(session(), null); await expect(analyze(session(), ask())).rejects.toThrow(/Falta conectar Gemini/); expect(sent).toHaveLength(0);
  });
  it('sin la tabla analiza igual y avisa que no guarda', async () => {
    const s = session() as unknown as { mine: Row; admin: Row }; const real = s.mine['from'] as (n: string) => object; const missing: Row = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: (x: object) => void) => ok({ data: null, count: null, error: { code: 'PGRST205', message: 'x' } }) : () => missing) });
    s.mine['from'] = (n: string) => (n === 'ad_reviews' ? missing : real(n)); queue = [SEEN, READING]; expect((await analyze(s as never, ask())).id).toBeNull(); expect(await reviews(s as never, 30)).toMatchObject({ guardar: false, clave: true });
  });
});
describe('después de analizar', () => {
  const one = async (over: Partial<AnalyzeInput> = {}) => { queue = [SEEN, READING]; return (await analyze(session(), ask(over))).id!; };
  const period = (fecha: string, x: Row = {}) => periodInput.parse({ fecha, dias: 7, impresiones: 10000, alcance: 8000, reproducciones_3s: 3000, thruplays: 900, clics_enlace: 200, resultados: 20, gasto: 100000, clasificacion_calidad: null, clasificacion_interaccion: null, clasificacion_conversion: null, ...x });
  it('una fecha repetida se corrige y se puede quitar', async () => { const id = await one(); await savePeriod(session(), id, period('2026-12-10')); const r = await savePeriod(session(), id, period('2026-12-10', { resultados: 30 })); expect(r.periodos).toHaveLength(1); expect(r.periodos[0]!.resultados).toBe(30); expect((await dropPeriod(session(), id, '2026-12-10')).periodos).toEqual([]); });
  it('nota el cansancio cuando baja la atención', () => expect(fatigueOf([period('2026-12-01'), period('2026-12-08', { reproducciones_3s: 1200, clics_enlace: 70, resultados: 5, alcance: 2500 })]).estado).toBe('fatiga'));
  it('solo se vincula a un anuncio que existe', async () => { const id = await one(); await expect(linkAd(session(), id, 'Inventado')).rejects.toThrow(/Monitoreo/); expect((await linkAd(session(), id, 'Revendedores')).anuncio).toBe('Revendedores'); });
  it('dos piezas iguales son un solo anuncio para Meta', async () => { const a = await one(), b = await one(); expect(await compare(session(), [a, b])).toMatchObject({ total: 2, conceptos: 1 }); });
  it('los textos con datos que nadie dio quedan marcados', async () => {
    const id = await one(); queue = [{ variantes: [{ angulo: 'confianza', etapa_embudo: 'compra', texto_principal: 'iPhone 15 con 36 meses de garantía', titulo: 'iPhone 15', boton: 'enviar mensaje', por_que: 'x' }] }];
    const [v] = await writeVariants(session(), { id, cantidad: 3, datos: '' }); expect(v!.datos_no_verificados.join()).toMatch(/36/);
  });
  it('eliminar borra solo ese y queda registrado', async () => { const a = await one(), b = await one(); await removeReview(session(), a); expect(t['ad_reviews']!.map((x) => x['id'])).toEqual([b]); expect(t['audit_log']!.at(-1)!['action']).toBe('ad_review_removed'); });
});
it('sugiere los campos y avisa lo que no se ve', async () => {
  queue = [{ texto_visible: 'iPhone 15', tipo_cliente: 'cliente_final', objetivo: 'ventas', marca: 'ALVAGARA', producto: 'iPhone 15', perfil_comprador: 'x', texto_principal: 'Llévalo con 24 meses de garantía', titulo: 'iPhone 15', boton: 'Inventado', palabras_clave: ['iPhone 15', 'iphone 15'] }];
  const r = await suggest(session(), { video: true, frames: [{ data: 'A'.repeat(40) }] }); expect(r).toMatchObject({ boton: '', keywords: ['iPhone 15'] }); expect(r.datos_no_verificados.join()).toMatch(/24/);
});
it('la clave se guarda cifrada, junto a las otras, y una mala se rechaza', async () => {
  const ref = t['ai_training_profiles']![0]!['api_key_secret_ref'] as string; expect(ref).not.toContain('clave-de-prueba'); expect((await decryptKeys(ref)).gemini).toBe('clave-de-prueba-0123456789');
  queue = [403]; await expect(saveKey(session(), 'otra-clave-de-prueba-999')).rejects.toThrow(/rechazó la clave/);
});
