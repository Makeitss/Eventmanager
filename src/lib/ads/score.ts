// La nota de 0 a 100: qué tan listo está el anuncio para que Meta lo lleve a compradores reales. Viene de Andromeda (score_calculator).
// Nada que no se pueda comprobar resta puntos. Lo que no aplica se excluye y su peso se reparte entre lo demás.
import { checkCopy, copyTexts, type CopyReport, type Tip, ORDER } from './copy';
import { checkFile, checkFormat, checkPace, checkPolicies, checkSound, checkText, HOOK, round, textBefore, type CheckedText, type EntityReport, type FileReport, type FormatReport, type PaceReport, type PolicyRisk, type SoundReport } from './checks';
import { advise, evidence, why, type Advice, type Evidence } from './explain';
import { contains, detectSignals, matchKeywords, plain, soundsPresent, unique, type Signals } from './signals';
import { BRAND_KEYWORDS, BRAND_WEIGHTS, DEFAULT_KEYWORDS, FACTOR_NAMES, IMPULSE_SHARES, LEAD_SHARES, OBJECTIVE_AUDIENCE, OBJECTIVE_FACTOR_NAMES, OBJECTIVE_LABELS, THEME_LABELS, THEME_OBJECTIVES, TRUST_SHARES, TRUST_THEMES, WEIGHTS, WHOLESALE_KEYWORDS, WHOLESALE_SHARES } from './tables';
import type { AdForm, Priority, Reading, Seen } from './types';

export const FACTORS = ['estabilidad', 'iluminacion', 'producto', 'texto', 'impulso', 'precio', 'encaje', 'formato', 'entity_id', 'duracion'] as const;
export type Factor = (typeof FACTORS)[number];
export type State = 'funciona' | 'a_medias' | 'no_funciona' | 'no_evaluado';
export const WORKS = 0.7, HIGH_PRICE = 1_000_000, KEYWORD_TARGET = 3;
export const stateOf = (v: number | null): State => (v === null ? 'no_evaluado' : v >= WORKS ? 'funciona' : v >= 0.4 ? 'a_medias' : 'no_funciona');

export interface FactorScore { factor: Factor; nombre: string; peso: number; valor: number | null; puntos: number; puntos_posibles: number; estado: State; por_que_importa: string; evidencia: Evidence[] }
export interface Recommendation extends Advice { factor: Factor; prioridad: Priority; impacto_puntos: number; por_que: string }
export interface Score {
  score: number; es_parcial: boolean; factores: FactorScore[]; recomendaciones: Recommendation[]; avisos: string[]; palabras_clave: { buscadas: string[]; en_pantalla: string[]; en_voz: string[]; en_copy: string[]; faltantes: string[] };
  senales: Signals; formato: FormatReport; archivo: FileReport; textos: CheckedText[]; politicas: PolicyRisk[]; sonido: SoundReport | null; ritmo: PaceReport | null; entity: EntityReport | null; revision_copy: CopyReport | null; tema: string | null; marca: string | null; perfil: 'respuesta_directa' | 'confianza' | null; perfil_automatico: boolean;
}
/** Todo lo que necesitan las explicaciones. */
export interface Context {
  seen: Seen; form: AdForm; reading: Reading | null; signals: Signals; productInHook: boolean; messageInHook: boolean; keywords: string[]; found: string[]; missing: string[]; spoken: string[]; format: FormatReport; presence: number; target: number; labels: string[]; copyMismatch: boolean;
  parts: Record<string, number>; shares: Record<string, number>; aiProduct: number | null; drawn: boolean; brand: string | null; profile: Score['perfil']; profileAuto: boolean; entity: EntityReport | null; sound: SoundReport | null; pace: PaceReport | null; duration: Record<string, number>;
}
export const isMismatch = (c: Pick<Context, 'reading' | 'form'>) => !!c.reading && c.reading.tipo_cliente !== c.form.tipo_cliente;

const sum = (weights: Record<string, number>, parts: Record<string, number>) => Object.entries(parts).reduce((n, [k, v]) => n + weights[k]! * v, 0);
const average = (weights: Record<string, number>, parts: Record<string, number>) => sum(weights, parts) / Object.keys(parts).reduce((n, k) => n + weights[k]!, 0);
const yes = (...x: unknown[][]) => Number(x.some((l) => l.length > 0));

/** Los componentes del factor que más pesa: cambian con el objetivo, el cliente y el perfil. */
function impulse(s: Signals, f: AdForm, profile: Score['perfil'], r: Reading | null, o: { product: boolean; message: boolean; brandHook: boolean; brandSeen: boolean; sells: boolean }): [Record<string, number>, Record<string, number>] {
  const hook = { producto_inicio: Number(o.product), mensaje_inicio: Number(o.message) };
  if (f.objetivo === 'reconocimiento') return [{ marca_inicio: Number(o.brandHook), marca_en_pantalla: Number(o.brandSeen), que_vende: Number(o.sells), por_que_elegirte: yes(s.confianza), donde_encontrarte: yes(s.presencia), invitacion: yes(s.seguir, s.llamada_accion) }, BRAND_WEIGHTS];
  if (f.objetivo === 'clientes_potenciales') return [{ ...hook, para_quien: Number((f.tipo_cliente === 'mayorista' && !!yes(s.mayorista, s.margen)) || !!r?.gancho.nombra_avatar_o_problema), que_recibe: yes(s.beneficio_contacto, s.lista_precios), respaldo: yes(s.confianza), llamada_formulario: s.formulario.length ? 1 : s.llamada_accion.length ? 0.5 : 0 }, LEAD_SHARES];
  if (profile === 'confianza') return [{ ...hook, confianza: yes(s.confianza), presencia: yes(s.presencia), prueba_social: Number(!!s.prueba_social.length || r?.angulo === 'prueba_social' || r?.estilo === 'testimonio_o_resena'), llamada_accion: yes(s.llamada_accion) }, TRUST_SHARES];
  if (f.tipo_cliente === 'mayorista') return [{ ...hook, condiciones_mayoristas: yes(s.mayorista), margen: yes(s.margen), respaldo: yes(s.confianza), logistica: yes(s.facilidad_compra), llamada_accion: yes(s.llamada_accion) }, WHOLESALE_SHARES];
  return [{ ...hook, facilidad_compra: yes(s.facilidad_compra), confianza: yes(s.confianza), llamada_accion: yes(s.llamada_accion), oferta: yes(s.oferta) }, IMPULSE_SHARES];
}
function price(s: Signals, wholesale: boolean) {
  if (wholesale) return s.precios.length ? (s.mayorista.length ? 1 : 0.6) : s.lista_precios.length ? 0.8 : s.mayorista.length ? 0.5 : 0;
  return !s.precios.length ? 0 : s.precios[0]! >= HIGH_PRICE && !s.financiacion.length ? 0.6 : 1;
}
function fit(r: Reading, f: AdForm) {
  const base = (0.4 * r.encaje_perfil + 0.3 * r.encaje_poder_adquisitivo + 0.3 * r.encaje_compra_impulso) / 10;
  return base * (r.copy_anuncio && !r.copy_anuncio.mismo_comprador ? 0.6 : 1) * (r.tipo_cliente === 'mixto' ? 0.75 : r.tipo_cliente === f.tipo_cliente ? 1 : 0.5);
}
const lengthValue = (s: number) => (s < 15 ? s / 15 : s > 30 ? Math.max(0, 1 - (s - 30) / 60) : 1);
/** El perfil mueve 5 puntos de peso: vender ya mira más el precio; confianza, las señales de respaldo. */
export function weightsFor(profile: Score['perfil']) {
  const w = { ...WEIGHTS }; const move = (from: string, to: string) => { w[from] = round(w[from]! - 0.05, 4); w[to] = round(w[to]! + 0.05, 4); };
  if (profile === 'respuesta_directa') move('encaje', 'precio'); else if (profile === 'confianza') move('precio', 'impulso');
  return w;
}
function nameOf(f: Factor, c: Context) {
  if (f === 'texto' && c.sound && c.sound.sin_sonido !== null) return 'Texto en pantalla y sin sonido';
  if (f === 'duracion' && Object.keys(c.duration).length > 1) return 'sonido' in c.duration ? 'Duración, ritmo y sonido' : 'Duración y ritmo';
  return OBJECTIVE_FACTOR_NAMES[c.form.objetivo]?.[f] ?? (f === 'impulso' && c.form.tipo_cliente === 'mayorista' ? 'Señales de compra mayorista' : f === 'impulso' && c.profile === 'confianza' ? 'Señales de confianza' : FACTOR_NAMES[f]!);
}

function warnings(seen: Seen, s: Signals, r: Reading | null, f: AdForm): string[] {
  const out: string[] = []; const quote = (xs: string[]) => xs.map((x) => `«${x}»`).join(', ');
  const files = unique([...unique(seen.textos.map((t) => t.texto)).join(' ').matchAll(/[\w-]+\s?\.(?:png|jpe?g|webp|gif|psd|svg|pdf|mp4|mov)\b/gi)].map((m) => m[0]));
  if (files.length) out.push(`En el anuncio se lee ${quote(files.slice(0, 3))}: parece el nombre de un archivo que quedó en el diseño. Bórralo antes de publicar; se ve descuidado y resta confianza.`);
  const trade = [...s.mayorista, ...s.margen];
  if (f.tipo_cliente === 'cliente_final' && trade.length) out.push(`El anuncio dice ${quote(trade.slice(0, 4))}: suena a venta para mayoristas o revendedores. Si buscas clientes finales, quítalo; si vendes a negocios, elige «Distribuidor o mayorista» como tipo de cliente.`);
  if (s.urgencia.length) out.push(`Se detectó urgencia (${quote(s.urgencia)}). Úsala solo si es real: la urgencia falsa es publicidad engañosa y va contra las políticas de publicidad de Meta.`);
  const fits = r?.tema ? THEME_OBJECTIVES[r.tema]! : null;
  if (fits && !fits.includes(f.objetivo)) out.push(`El anuncio es de «${THEME_LABELS[r!.tema!]}», un tema que suele funcionar mejor en una campaña para ${fits.map((o) => `«${OBJECTIVE_LABELS[o]}»`).join(' o ')}. En una campaña para «${OBJECTIVE_LABELS[f.objetivo]}», Meta lo muestra ${OBJECTIVE_AUDIENCE[f.objetivo]}, y este anuncio no le da a esa persona lo que busca. Cámbialo de campaña o ajusta el anuncio al objetivo.`);
  return out;
}
function withAiCopy(report: CopyReport, r: Reading | null): CopyReport {
  const ai = r?.copy_anuncio; if (!ai) return report;
  const join = (xs: string[]) => { const t = `${xs.map((x) => x.trim().replace(/[.;\s]+$/, '')).join('; ')}.`; return t[0]!.toUpperCase() + t.slice(1); }; const tips: Tip[] = [];
  if (!ai.mismo_comprador) tips.push({ prioridad: 'alta', mensaje: `Según la lectura con IA, el copy le habla a otro comprador que el creativo: Andromeda recibe señales contradictorias y el encaje baja.${ai.contradicciones.length ? ` ${join(ai.contradicciones)}` : ''}` });
  if (!ai.primera_linea_engancha) tips.push({ prioridad: 'media', mensaje: 'La primera línea del copy no nombra a tu comprador, su deseo ni la oferta: es lo único que se lee sin tocar «más».' });
  if (ai.recomendaciones.length) tips.push({ prioridad: tips.length ? 'media' : 'baja', mensaje: `Sugerencias de la IA para el copy: ${join(ai.recomendaciones)}` });
  return { ...report, recomendaciones: [...tips, ...report.recomendaciones].sort((a, b) => ORDER[a.prioridad] - ORDER[b.prioridad]) };
}

export function calculate(seen: Seen, form: AdForm, reading: Reading | null, entity: EntityReport | null, notes: string[] = []): Score {
  const f = form, video = seen.tipo_medio === 'video', wholesale = f.tipo_cliente === 'mayorista', brand = f.marca || reading?.marca || null; const voice = seen.voz.texto; const screen = unique(seen.textos.map((t) => t.texto)); const copy = copyTexts(f);
  const keywords = f.keywords.length ? f.keywords : f.objetivo === 'reconocimiento' ? [...(brand ? [brand] : []), ...BRAND_KEYWORDS] : wholesale ? WHOLESALE_KEYWORDS : DEFAULT_KEYWORDS;
  const { found, missing } = matchKeywords(screen, keywords); const spoken = missing.filter((k) => !!voice && (matchKeywords([voice], [k]).found.length > 0 || soundsPresent(voice, k))); const inCopy = missing.filter((k) => !spoken.includes(k) && matchKeywords(copy, [k]).found.length > 0);
  const signals = detectSignals([...screen, ...(voice ? [voice] : []), ...copy]); const texts = seen.textos.map((t) => checkText(t, voice, brand, copy.join(' '))); const verified = new Set(texts.filter((t) => t.verificado).map((t) => t.texto));
  const file = checkFile(seen, f.origen, texts); const { report: format, value: formatValue } = checkFormat(seen, f.ubicaciones, texts.filter((t) => t.verificado), file.master_verificado);
  const sound = checkSound(seen, verified, format.ubicaciones, spoken), pace = checkPace(seen); const drawn = reading?.tipo_visual === 'ilustracion', aiProduct = reading ? reading.producto_reconocible / 10 : null;

  const hookTexts = video ? unique(seen.textos.filter((t) => t.segundo < HOOK).map((t) => t.texto)) : screen, opening = textBefore(seen.voz, HOOK); const says = (xs: string[]) => !!brand && contains(plain(xs.join(' ')), brand);
  const brandSeen = says(screen) || !!reading?.marca_en_pantalla, brandHook = says(hookTexts) || (!!brand && soundsPresent(opening, brand)) || !!reading?.marca_en_gancho || (!video && brandSeen);
  const presence = Math.max(0, ...seen.productos.map((p) => p.presencia)), target = f.objetivo === 'reconocimiento' ? 0.2 : 0.5; const productInHook = seen.productos.some((p) => p.primera < HOOK) || (!video && (reading?.producto_reconocible ?? 0) >= 7), messageInHook = hookTexts.length > 0 || !!opening;
  const profileAuto = f.objetivo === 'ventas' && !wholesale && f.perfil === 'auto'; const profile: Score['perfil'] = f.objetivo !== 'ventas' || wholesale ? null : f.perfil !== 'auto' ? f.perfil : reading?.tema && TRUST_THEMES.includes(reading.tema) ? 'confianza' : 'respuesta_directa';
  const [parts, shares] = impulse(signals, f, profile, reading, { product: productInHook, message: messageInHook, brandHook, brandSeen, sells: presence > 0 || (aiProduct ?? 0) >= 0.5 });
  const duration: Record<string, number> = video ? { duracion: lengthValue(seen.duracion_segundos), ...(pace ? { ritmo: pace.valor } : {}), ...(sound && sound.con_sonido !== null ? { sonido: sound.con_sonido } : {}) } : {};
  const read = !screen.length ? 0 : 0.3 + 0.7 * (keywords.length ? Math.min(1, (found.length + 0.5 * spoken.length) / Math.min(KEYWORD_TARGET, keywords.length)) : 1);

  const values: Record<Factor, number | null> = {
    estabilidad: seen.estabilidad_camara, iluminacion: drawn ? null : seen.calidad_iluminacion, producto: Math.max(Math.min(1, presence / target), aiProduct ?? 0), texto: sound && sound.sin_sonido !== null ? 0.7 * read + 0.3 * sound.sin_sonido : read, impulso: sum(shares, parts),
    // Si la campaña no es para vender ya, o es de confianza y no trae precio, no tenerlo no es un error.
    precio: f.objetivo === 'ventas' && !(profile === 'confianza' && !signals.precios.length) ? price(signals, wholesale) : null,
    encaje: reading ? fit(reading, f) : null, formato: formatValue, entity_id: entity ? entity.valor : null, duracion: video ? average({ duracion: 0.4, ritmo: 0.4, sonido: 0.2 }, duration) : null,
  };
  const c: Context = { seen, form: f, reading, signals, productInHook, messageInHook, keywords, found, missing, spoken, format, presence, target, labels: unique(seen.productos.map((p) => p.nombre)), copyMismatch: !!reading?.copy_anuncio && !reading.copy_anuncio.mismo_comprador, parts, shares, aiProduct, drawn, brand, profile, profileAuto, entity, sound, pace, duration };
  const weights = weightsFor(profile), available = FACTORS.reduce((n, k) => n + (values[k] === null ? 0 : weights[k]!), 0);
  const factores = FACTORS.map((k): FactorScore => {
    const v = values[k], possible = v === null ? 0 : (100 * weights[k]!) / available;
    return { factor: k, nombre: nameOf(k, c), peso: weights[k]!, valor: v === null ? null : round(v), puntos: round(possible * (v ?? 0), 2), puntos_posibles: round(possible, 2), estado: stateOf(v), por_que_importa: why(k, c), evidencia: evidence(k, v, c) };
  });
  const recomendaciones = FACTORS.flatMap((k): Recommendation[] => {
    // Un texto tapado y hablarle a otro tipo de cliente se avisan siempre, aunque el factor salga alto.
    const v = values[k], other = k === 'encaje' && isMismatch(c), forced = other || (k === 'formato' && format.textos_tapados.length > 0); if (v === null || (v >= WORKS && !forced)) return [];
    const impacto_puntos = round((100 * weights[k]! * (1 - v)) / available, 1); if (impacto_puntos <= 0) return [];
    const base: Priority = impacto_puntos >= 10 ? 'alta' : impacto_puntos >= 5 ? 'media' : 'baja';
    return [{ factor: k, prioridad: other && reading!.tipo_cliente !== 'mixto' ? 'alta' : forced && base === 'baja' ? 'media' : base, impacto_puntos, por_que: why(k, c), ...advise(k, v, c) }];
  }).sort((a, b) => b.impacto_puntos - a.impacto_puntos);
  return {
    score: round(factores.reduce((n, x) => n + x.puntos, 0), 1), es_parcial: factores.some((x) => x.valor === null), factores, recomendaciones, avisos: [...notes, ...warnings(seen, signals, reading, f)], palabras_clave: { buscadas: keywords, en_pantalla: found, en_voz: spoken, en_copy: inCopy, faltantes: missing.filter((k) => !spoken.includes(k) && !inCopy.includes(k)) },
    senales: signals, formato: format, archivo: file, textos: texts, politicas: checkPolicies(texts, seen.voz, copy), sonido: sound, ritmo: pace, entity, revision_copy: copy.length ? withAiCopy(checkCopy(f, video, screen, f.tipo_cliente, f.objetivo), reading) : null, tema: reading?.tema ?? null, marca: brand, perfil: profile, perfil_automatico: profileAuto,
  };
}
