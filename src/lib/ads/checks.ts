// Revisiones del anuncio: textos leídos, archivo, formato, políticas de Meta, sonido, ritmo y repetidos. Sin IA ni base de datos.
import { detectSignals, hasContact, plain, soundsPresent, unique, words } from './signals';
import { FEED_ZONE_REASONS, POLICY_NAMES, POLICY_RULES, SHORT_WORDS, STORIES_ZONE_REASONS, ZONE_REASONS } from './tables';
import { PLACEMENTS, type Box, type Placement, type Seen, type SeenText, type Source, type Summary, type Transcript } from './types';

const pct = (v: number) => `${Math.round(v * 100)}%`;
export const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

// ---------- Textos leídos: solo cuenta como hecho lo que se puede respaldar ----------
export interface CheckedText extends SeenText { verificado: boolean; motivo: string }
const SHORT = new Set(SHORT_WORDS); const tokens = (s: string) => plain(s).match(/\w+/g) ?? [];
function backed(text: string, source: string) { const w = tokens(text).filter((x) => x.length >= 3); return !!w.length && !!source && w.filter((x) => soundsPresent(source, x)).length / w.length >= 0.6; }
export function checkText(t: SeenText, voice: string, brand: string | null, copy: string): CheckedText {
  const is = (verificado: boolean, motivo: string) => ({ ...t, verificado, motivo });
  if (brand && soundsPresent(t.texto, brand)) return is(true, 'contiene el nombre de la marca');
  if (hasContact(t.texto)) return is(true, 'es un dato de contacto, dirección o precio');
  if (backed(t.texto, voice)) return is(true, 'coincide con lo que se dice en la voz');
  if (backed(t.texto, copy)) return is(true, 'coincide con el copy del anuncio');
  const all = tokens(t.texto), broken = all.filter((w) => /^[a-z]{1,2}$/.test(w) && !SHORT.has(w));
  if (broken.length) return is(false, `tiene palabras partidas (${broken.join(', ')})${t.confianza === null ? '' : ' y no coincide con la voz, la marca ni el copy'}`);
  if (t.confianza === null) return is(true, 'la IA lo leyó con claridad');
  if (all.length === 1 && !(t.confianza >= 0.95 && /^[a-z]{5,}$/.test(all[0]!))) return is(false, `palabra suelta (${pct(t.confianza)}) que no coincide con la voz, la marca ni el copy`);
  return t.confianza >= 0.8 ? is(true, `leído con confianza ${pct(t.confianza)}`) : is(false, `confianza baja (${pct(t.confianza)}) y no coincide con la voz, la marca ni el copy`);
}
/** Quita lo que la IA cita entre comillas y no está en el anuncio, la voz ni el texto. */
export function dropUnbacked(items: string[], sources: string[]) {
  const corpus = plain(sources.join(' \n '));
  return items.filter((item) => [...item.matchAll(/«([^»]{3,80})»|"([^"]{3,80})"|“([^”]{3,80})”/g)].map((m) => m[1] ?? m[2] ?? m[3]!).every((q) => corpus.includes(plain(q)) || backed(q, corpus)));
}

// ---------- Archivo ----------
export interface Alert { nivel: 'alta' | 'media' | 'info'; titulo: string; detalle: string }
export interface FileReport { origen: Source; origen_declarado: boolean; motivo_origen: string; master_verificado: boolean; alertas: Alert[] }
const SHORT_SIDE = 1080;
const SOURCE_NAMES: Record<Source, string> = { master_upload: 'archivo original (master)', downloaded_copy: 'copia descargada de una red social', forwarded_chat: 'copia reenviada por chat (WhatsApp u otro)' };
export function detectSource(name: string, declared: Source | null): [Source, boolean, string] {
  if (declared) return [declared, true, 'lo indicaste al subirlo'];
  if (/whatsapp|(?:^|[^a-z])(?:vid|img)-\d{8}-wa\d+|telegram/i.test(name)) return ['forwarded_chat', false, 'el nombre del archivo es el que pone WhatsApp'];
  if (/snaptik|ssstik|savefrom|snapinsta|igram|fdown|fbdown|getfvid|y2mate|tiktok|instagram|facebook|download|descarga/i.test(name)) return ['downloaded_copy', false, 'el nombre del archivo es el de una descarga'];
  return ['master_upload', false, 'no hay señales de que sea una copia'];
}
export function checkFile(seen: Seen, declared: Source | null, texts: CheckedText[]): FileReport {
  const [origen, said, motivo] = detectSource(seen.nombre, declared); const [w, h] = seen.resolucion, low = Math.min(w, h) < SHORT_SIDE; const master = origen === 'master_upload' && !low; const alertas: Alert[] = [];
  if (!master) alertas.push({ nivel: origen === 'master_upload' ? 'alta' : 'media', titulo: 'Archivo no verificado como master', detalle: `${origen === 'master_upload' ? `Su resolución (${w}x${h}) es menor que la de un original exportado` : `Parece una ${SOURCE_NAMES[origen]} (${motivo})`}. La resolución y la compresión de este archivo no restan puntos al anuncio, pero si subes ESTE archivo a Meta se verá peor: sube el original exportado a 1080x1920 (9:16) o más.` });
  if (low) alertas.push({ nivel: 'media', titulo: 'Resolución baja', detalle: `${w}x${h}: Meta recomienda al menos 1080 px en el lado corto (1080x1920 en 9:16).` });
  if (seen.bitrate_kbps && seen.bitrate_kbps < 1500) alertas.push({ nivel: 'info', titulo: 'Compresión alta', detalle: `${seen.bitrate_kbps} kbps: el video parece recomprimido (los chats y las descargas bajan la calidad).` });
  const doubtful = texts.filter((t) => !t.verificado);
  if (doubtful.length) alertas.push({ nivel: 'info', titulo: `${doubtful.length} texto(s) sin verificar`, detalle: `No se usan como hechos ni restan puntos: ${doubtful.slice(0, 4).map((t) => `«${t.texto}» (s ${t.segundo}, ${t.motivo})`).join('; ')}.` });
  return { origen, origen_declarado: said, motivo_origen: motivo, master_verificado: master, alertas };
}

// ---------- Formato y zonas que tapa Meta ----------
export type Zone = 'arriba' | 'abajo' | 'izquierda' | 'derecha';
type Margins = Partial<Record<Zone, number>>;
export interface FormatReport {
  relacion_aspecto: string; proporcion: number; tipo_medio: 'video' | 'imagen'; ubicaciones_optimas: string[]; resolucion: [number, number]; resolucion_suficiente: boolean; resolucion_evaluada: boolean; zona_segura_evaluada: boolean; zona_evaluada_en: string | null;
  textos_tapados: { texto: string; zona: Zone }[]; riesgos_hipoteticos: { texto: string; zona: Zone; formato_forzado: string }[]; componentes: { relacion_aspecto: number; zona_segura: number | null; resolucion: number | null }; ubicaciones: Placement[];
}
const ASPECTS: Record<string, number> = { '9:16': 9 / 16, '4:5': 4 / 5, '1:1': 1, '16:9': 16 / 9 };
const VIDEO_VALUE: Record<string, number> = { '9:16': 1, '4:5': 0.7, '1:1': 0.5, '16:9': 0.2, otro: 0.3 }, IMAGE_VALUE: Record<string, number> = { '9:16': 1, '4:5': 1, '1:1': 0.6, '16:9': 0.2, otro: 0.3 };
const VIDEO_PLACES: Record<string, string[]> = { '9:16': ['Reels', 'Stories', 'Feed de Instagram'], '4:5': ['Feed de Facebook'] }, IMAGE_PLACES: Record<string, string[]> = { '9:16': ['Stories de Facebook', 'Stories de Instagram'], '4:5': ['Feed de Facebook', 'Feed de Instagram'] };
export const REELS: Margins = { arriba: 0.14, abajo: 0.35, izquierda: 0.06, derecha: 0.06 }, STORIES: Margins = { arriba: 0.14, abajo: 0.14 };
const FORMAT_WEIGHTS = { relacion_aspecto: 0.5, zona_segura: 0.35, resolucion: 0.15 };
export function aspectOf(w: number, h: number): [string, number] {
  if (w <= 0 || h <= 0) return ['otro', 0];
  const r = w / h; return [Object.keys(ASPECTS).find((k) => Math.abs(r - ASPECTS[k]!) / ASPECTS[k]! <= 0.03) ?? 'otro', round(r, 4)];
}
/** La zona que tapa más del 30 % del texto, o null si está a salvo. */
export function zoneOf([x0, y0, x1, y1]: Box, margins: Margins): Zone | null {
  const w = Math.max(x1 - x0, 1e-6), h = Math.max(y1 - y0, 1e-6); let best: Zone | null = null, most = -1;
  for (const [zone, m] of Object.entries(margins) as [Zone, number][]) {
    const out = zone === 'arriba' ? Math.max(0, Math.min(y1, m) - y0) / h : zone === 'abajo' ? Math.max(0, y1 - Math.max(y0, 1 - m)) / h : zone === 'izquierda' ? Math.max(0, Math.min(x1, m) - x0) / w : Math.max(0, x1 - Math.max(x0, 1 - m)) / w;
    if (out > most) { most = out; best = zone; }
  }
  return most > 0.3 ? best : null;
}
export function checkFormat(seen: Seen, active: Placement[], texts: SeenText[], resolutionCounts: boolean): { report: FormatReport; value: number } {
  const [w, h] = seen.resolucion, [aspect, ratio] = aspectOf(w, h), image = seen.tipo_medio === 'imagen', places = active.length ? active : [...PLACEMENTS]; const located = texts.flatMap((t) => (t.caja ? [{ texto: t.texto, caja: t.caja }] : []));
  // Lo que la interfaz tapa siempre en las ubicaciones activas. Lo demás es un riesgo que no resta puntos.
  const [where, margins]: [string | null, Margins] = aspect !== '9:16' ? [null, {}] : places.includes('reels') && !image ? ['Reels', REELS] : places.includes('stories') || (places.includes('reels') && image) ? ['Stories', STORIES] : [null, {}];
  const real = !!where && located.length > 0; const under = (m: Margins) => located.flatMap((t) => { const zona = zoneOf(t.caja, m); return zona ? [{ texto: t.texto, zona }] : []; });
  const covered = real ? under(margins) : []; const known = new Set(covered.map((c) => c.texto)); const feed = round((1 - 9 / 16 / (4 / 5)) / 2, 4);
  const forced: [string, Margins][] = [...(aspect === '4:5' ? [['1:1', { arriba: 0.1, abajo: 0.1 }] as [string, Margins]] : []), ...(aspect === '9:16' && places.includes('feed') ? [['4:5 (feed)', { arriba: feed, abajo: feed }] as [string, Margins]] : []), ...(aspect === '9:16' && !real ? [['9:16 (Reels)', REELS] as [string, Margins]] : [])];
  const componentes = { relacion_aspecto: (image ? IMAGE_VALUE : VIDEO_VALUE)[aspect]!, zona_segura: real ? round(1 - covered.length / located.length) : null, resolucion: resolutionCounts ? round(Math.min(1, Math.min(w, h) / SHORT_SIDE)) : null };
  const parts = (Object.keys(componentes) as (keyof typeof componentes)[]).filter((k) => componentes[k] !== null);
  return {
    value: parts.reduce((n, k) => n + FORMAT_WEIGHTS[k] * componentes[k]!, 0) / parts.reduce((n, k) => n + FORMAT_WEIGHTS[k], 0),
    report: {
      relacion_aspecto: aspect, proporcion: ratio, tipo_medio: seen.tipo_medio, ubicaciones_optimas: (image ? IMAGE_PLACES : VIDEO_PLACES)[aspect] ?? [], resolucion: [w, h], resolucion_suficiente: Math.min(w, h) >= SHORT_SIDE, resolucion_evaluada: resolutionCounts, zona_segura_evaluada: real, zona_evaluada_en: real ? where : null,
      textos_tapados: covered, componentes, ubicaciones: places, riesgos_hipoteticos: forced.flatMap(([formato_forzado, m]) => under(m).filter((t) => !known.has(t.texto)).map((t) => ({ ...t, formato_forzado }))),
    },
  };
}
export const zoneReason = (zone: Zone, where: string | null) => (where === 'Stories' ? STORIES_ZONE_REASONS : ZONE_REASONS)[zone] ?? FEED_ZONE_REASONS[zone] ?? zone;
export function riskMessage(r: FormatReport['riesgos_hipoteticos'][number]) {
  const where = r.zona === 'arriba' || r.zona === 'abajo' ? r.zona : `en el borde ${r.zona}`;
  return r.formato_forzado.startsWith('9:16') ? `Riesgo hipotético si activas Reels: «${r.texto}» quedaría ${where}, bajo los botones de la aplicación.` : `Riesgo hipotético si se fuerza a ${r.formato_forzado}: «${r.texto}» quedaría fuera (${where}).`;
}
export function formatSteps(r: FormatReport): string[] {
  const image = r.tipo_medio === 'imagen', now = r.relacion_aspecto === 'otro' ? `proporción ${r.proporcion}` : r.relacion_aspecto; const steps: string[] = [];
  if (image && !['4:5', '9:16'].includes(r.relacion_aspecto)) steps.push(`La imagen está en ${now}. Expórtala en 4:5 (feeds de Facebook e Instagram) y en 9:16 (Stories) para que ocupe toda la pantalla en cada ubicación`);
  else if (!image && r.relacion_aspecto !== '9:16') steps.push(`El creativo está en ${now}. Expórtalo en 9:16 (Reels, Stories y feed de Instagram) y en 4:5 (feed de Facebook) para que Meta lo muestre completo en cada ubicación sin recortes ni bandas`);
  if (!r.resolucion_suficiente && r.resolucion_evaluada) steps.push(`La resolución es baja (${r.resolucion.join('x')}). Usa al menos 1080 px en el lado corto; Meta recomienda ${image ? '1440x1800 en 4:5 y 1440x2560 en 9:16' : '1440x2560 en 9:16'}`);
  if (r.textos_tapados.length) steps.push(`En ${r.zona_evaluada_en ?? 'Reels'} la interfaz de Meta tapa parte del texto: ${r.textos_tapados.slice(0, 3).map((t) => `«${t.texto}» está en ${zoneReason(t.zona, r.zona_evaluada_en)}`).join('; ')}. Muévelo al centro (deja libres ${r.zona_evaluada_en === 'Stories' ? 'el 14% superior y el 14% inferior' : 'el 14% superior, el 35% inferior y el 6% de cada lado'})`);
  return steps;
}

// ---------- Riesgo de rechazo por las políticas de Meta: se avisa, no cambia la nota ----------
export interface PolicyRisk { categoria: string; nombre: string; nivel: 'alta' | 'media'; frase: string; fuente: 'pantalla' | 'voz' | 'copy'; segundo: number | null; regla: string; arreglo: string }
export function checkPolicies(texts: CheckedText[], voice: Transcript, copy: string[]): PolicyRisk[] {
  const all: { texto: string; fuente: PolicyRisk['fuente']; segundo: number | null }[] = [
    ...texts.filter((t) => t.verificado).map((t) => ({ texto: t.texto, fuente: 'pantalla' as const, segundo: t.segundo })),
    ...(voice.segmentos.length ? voice.segmentos.map((s) => ({ texto: s.texto, fuente: 'voz' as const, segundo: s.inicio })) : voice.texto ? [{ texto: voice.texto, fuente: 'voz' as const, segundo: null }] : []),
    ...copy.filter(Boolean).map((t) => ({ texto: t, fuente: 'copy' as const, segundo: null })),
  ];
  const seen = new Set<string>(); const risks: PolicyRisk[] = [];
  for (const item of all) for (const r of POLICY_RULES) {
    const key = `${r.categoria}|${item.fuente}`; if (seen.has(key) || !r.patron.test(plain(item.texto))) continue;
    seen.add(key); const frase = (item.texto.match(/[^.!?\n]+[.!?]*/g) ?? []).find((s) => r.patron.test(plain(s)))?.trim() ?? item.texto;
    risks.push({ categoria: r.categoria, nombre: POLICY_NAMES[r.categoria]!, nivel: r.nivel, frase, fuente: item.fuente, segundo: item.segundo, regla: r.regla, arreglo: r.arreglo });
  }
  return risks.sort((a, b) => Number(a.nivel !== 'alta') - Number(b.nivel !== 'alta') || (a.segundo ?? 1e9) - (b.segundo ?? 1e9));
}

// ---------- Sin sonido y con sonido ----------
export interface SoundReport { tiene_audio: boolean | null; voz_segundos: number; sin_sonido: number | null; con_sonido: number | null; momentos_con_voz: number; momentos_subtitulados: number; frases_solo_en_voz: string[]; datos_solo_en_voz: string[]; gancho_sin_subtitulo: boolean; ubicaciones_con_sonido: Placement[] }
export const HOOK = 3;
export const textBefore = (v: Transcript, s: number) => v.segmentos.filter((x) => x.inicio < s).map((x) => x.texto).join(' ');
const repeats = (line: string, speech: string) => { const l = [...words([line])], s = words([speech]); return !!l.length && l.filter((w) => s.has(w) || soundsPresent(speech, w)).length / l.length >= 0.5; };
function shows(lines: string[], speech: string) {
  if (lines.some((l) => repeats(l, speech))) return true;
  const said = detectSignals([speech]); return !!(said.llamada_accion.length || said.presencia.length || said.precios.length) && lines.some(hasContact);
}
export function checkSound(seen: Seen, verified: Set<string>, places: Placement[], spokenKeywords: string[]): SoundReport | null {
  if (seen.tipo_medio !== 'video') return null;
  const v = seen.voz, screen = unique(seen.textos.map((t) => t.texto)).filter((t) => verified.has(t)); const spoken = v.segmentos.reduce((n, s) => n + Math.max(0, s.fin - s.inicio), 0), speaks = !!v.texto && spoken >= 1;
  let sin: number | null = null, moments = 0, covered = 0, hook = false; const only: string[] = [], data: string[] = [];
  if (speaks) {
    for (const r of seen.lecturas) {
      if (!v.segmentos.some((s) => s.inicio - 0.5 <= r.segundo && r.segundo <= s.fin + 0.5)) continue;
      const lines = r.textos.filter((t) => verified.has(t)); if (r.textos.length && !lines.length) continue; // Solo texto dudoso: no se sabe qué había.
      moments++; const near = v.segmentos.filter((s) => s.inicio - 3 <= r.segundo && r.segundo <= s.fin + 3);
      if (shows(lines, near.map((s) => s.texto).join(' '))) { covered++; continue; }
      hook ||= r.segundo < HOOK; const now = near.find((s) => s.inicio <= r.segundo && r.segundo <= s.fin)?.texto || near[0]?.texto || ''; if (now && !only.includes(now)) only.push(now);
    }
    const said = words([v.texto]), shown = words(screen); const part = moments ? covered / moments : said.size ? [...said].filter((w) => shown.has(w)).length / said.size : 0;
    const a = detectSignals(screen), b = detectSignals([v.texto]);
    if (b.precios.length && !a.precios.length) data.push('el precio');
    if (b.llamada_accion.length && !a.llamada_accion.length && !screen.some(hasContact)) data.push('cómo escribirte o comprar');
    data.push(...spokenKeywords.filter((k) => !data.includes(k))); sin = round(0.7 * part + 0.3 * Number(!data.length));
  }
  const on = places.filter((p) => p !== 'feed'), bg = v.sonido_de_fondo, audio = seen.tiene_audio ?? (v.texto || bg !== null ? true : null);
  const con = !on.length || audio === null ? null : !audio ? 0 : (!v.texto && bg === null) || speaks || (bg ?? 0) >= 0.3 ? 1 : 0.3;
  return { tiene_audio: audio, voz_segundos: round(spoken, 1), sin_sonido: sin, con_sonido: con, momentos_con_voz: moments, momentos_subtitulados: covered, frases_solo_en_voz: only.slice(0, 3), datos_solo_en_voz: data, gancho_sin_subtitulo: hook, ubicaciones_con_sonido: on };
}

// ---------- Ritmo ----------
export interface PaceReport { valor: number; cambios: number; cambios_por_10s: number; tramo_quieto_max: number; tramo_quieto_desde: number; primer_segundo: boolean }
export function checkPace(seen: Seen): PaceReport | null {
  const d = seen.duracion_segundos; if (seen.tipo_medio !== 'video' || d < 3 || !seen.cambios_visuales.length) return null;
  const texts = seen.lecturas.flatMap((r, i) => { const before = seen.lecturas[i - 1]; return before && r.textos.length && (new Set(r.textos).size !== new Set(before.textos).size || r.textos.some((t) => !before.textos.includes(t))) ? [r.segundo] : []; });
  const changes = unique([...seen.cambios_visuales.filter((c) => c.diferencia >= 8).map((c) => c.segundo), ...texts]).sort((a, b) => a - b); const marks = [0, ...changes, d]; let longest = 0, from = 0;
  for (let i = 1; i < marks.length; i++) if (marks[i]! - marks[i - 1]! > longest) { longest = marks[i]! - marks[i - 1]!; from = marks[i - 1]!; }
  const still = Math.min(1, Math.max(0, (12 - longest) / 8)), first = changes.some((c) => c <= 1.5);
  return { valor: round(0.7 * still + 0.3 * Number(first)), cambios: changes.length, cambios_por_10s: round((10 * changes.length) / d, 1), tramo_quieto_max: round(longest, 1), tramo_quieto_desde: round(from, 1), primer_segundo: first };
}

// ---------- Parecido con otros anuncios: Meta agrupa los que se parecen y los trata como uno ----------
export const SAME_CONCEPT = 0.72, SAME_MESSAGE = 0.6;
const BITS = Array.from({ length: 16 }, (_, i) => i.toString(2).replace(/0/g, '').length);
const distance = (a: string, b: string) => { let n = 0; for (let i = 0; i < a.length; i++) n += BITS[parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16)]!; return n; };
export function visualSimilarity(a: string[][], b: string[][]) {
  if (!a.length || !b.length) return 0;
  const best = (x: string[], ys: string[][]) => Math.max(...ys.map((y) => 1 - Math.min(...x.flatMap((p) => y.map((q) => distance(p, q)))) / 144)); const one = (xs: string[][], ys: string[][]) => xs.reduce((n, x) => n + best(x, ys), 0) / xs.length;
  return (one(a, b) + one(b, a)) / 2;
}
export function messageSimilarity(a: string[], b: string[]) { const x = words(a), y = words(b); if (!x.size || !y.size) return null; const both = [...x].filter((w) => y.has(w)).length; return both / (x.size + y.size - both); }
export const visualOf = (a: Summary, b: Summary) => (a.huella && b.huella && !a.huella.baja_textura && !b.huella.baja_textura ? visualSimilarity(a.huella.hashes, b.huella.hashes) : null);
export interface EntityReport { valor: number; comparadas: number; mas_parecida: { id: string; archivo: string; parecido: number; visual: number | null; mensaje: number | null; concepto: number; otro_formato: boolean } | null }
export function checkEntity(now: Summary, recent: Summary[]): EntityReport {
  const matches = recent.map((r) => {
    const visual = visualOf(now, r), mensaje = messageSimilarity(now.textos, r.textos), a = now.lectura, b = r.lectura; const theme = !!a?.tema && a.tema === b?.tema && a.tema !== 'otro', angle = !!a?.angulo && a.angulo === b?.angulo;
    const concepto = theme && angle ? 1 : theme || angle ? 0.5 : 0, otro_formato = now.aspecto !== r.aspecto;
    const parecido = otro_formato && (visual ?? 0) >= SAME_CONCEPT ? 0 : Math.max(Math.min(1, (visual ?? 0) / SAME_CONCEPT), Math.min(1, (mensaje ?? 0) / SAME_MESSAGE), concepto);
    return { id: r.id, archivo: r.archivo, parecido: round(parecido), visual: visual === null ? null : round(visual), mensaje: mensaje === null ? null : round(mensaje), concepto, otro_formato };
  }).sort((a, b) => b.parecido - a.parecido);
  return { valor: matches.length ? round(1 - matches[0]!.parecido) : 1, comparadas: matches.length, mas_parecida: matches[0] ?? null };
}
