// Por qué cada parte sacó su nota y cómo mejorarla. Viene de Andromeda (explanations).
import { formatSteps, zoneReason, type PaceReport, type SoundReport } from './checks';
import { unique } from './signals';
import { CUSTOMER_LABELS, IMPULSE_LABELS, OBJECTIVE_LABELS, OBJECTIVE_WHY, PROFILE_LABELS, RETAIL_TYPE_WHY, TRUST_IMPULSE_WHY, WHOLESALE_WHY, WHY } from './tables';
import { HIGH_PRICE, isMismatch, KEYWORD_TARGET, WORKS, type Context, type Factor } from './score';

/** ok null: es un dato, ni bueno ni malo. */
export interface Evidence { ok: boolean | null; texto: string }
export interface Advice { titulo: string; detectado: string; pasos: string[] }
export const money = (n: number) => `$${Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, '.')}`;
const pct = (v: number) => `${Math.round(v * 100)}%`; const quote = (xs: string[], n = 3) => xs.slice(0, n).map((x) => `«${x}»`).join(', ');
const e = (ok: boolean | null, texto: string): Evidence => ({ ok, texto }); const lower = (k: string) => IMPULSE_LABELS[k]!.toLowerCase(); const bare = (s: string) => s.trim().replace(/\.+$/, '');
const seconds = (xs: number[]) => { const s = xs.slice(0, 6).map(String); return xs.length > 6 ? `${s.join(', ')}…` : s.length === 1 ? s[0]! : `${s.slice(0, -1).join(', ')} y ${s.at(-1)}`; };
const isImage = (c: Context) => c.seen.tipo_medio === 'imagen', isWholesale = (c: Context) => c.form.tipo_cliente === 'mayorista', isBrand = (c: Context) => c.form.objetivo === 'reconocimiento', isLead = (c: Context) => c.form.objetivo === 'clientes_potenciales';
const start = (c: Context) => (isImage(c) ? 'en la imagen' : 'en los primeros 3 segundos');

export function why(f: Factor, c: Context): string {
  return OBJECTIVE_WHY[c.form.objetivo]?.[f] ?? (isWholesale(c) ? WHOLESALE_WHY[f] : undefined) ?? (f === 'impulso' && c.profile === 'confianza' ? TRUST_IMPULSE_WHY : f === 'encaje' ? WHY[f]! + RETAIL_TYPE_WHY : WHY[f]!);
}
function notEvaluated(f: Factor, c: Context): string {
  const shared = 'Su peso se repartió entre los demás factores';
  if (f === 'encaje') return `No se evaluó: la IA no respondió. ${shared}; vuelve a analizar para tenerlo.`;
  if ((f === 'estabilidad' || f === 'duracion') && isImage(c)) return 'No aplica a imágenes: su peso se repartió entre los demás factores.';
  if (f === 'iluminacion') return `No aplica a ilustraciones: la luz se mide como en una foto y un dibujo con fondo de color saldría mal sin estarlo. ${shared}.`;
  if (f === 'entity_id') return 'No se comparó con otras piezas en este análisis: su peso se repartió entre los demás factores.';
  if (f === 'precio' && c.profile === 'confianza') return `No se evalúa: es un anuncio de confianza y no tiene precio, lo cual está bien. ${shared}.`;
  if (f === 'precio') return `No aplica: la campaña es para ${OBJECTIVE_LABELS[c.form.objetivo]} y ${isBrand(c) ? 'Meta no busca compradores inmediatos sino personas que te recuerden y visiten tu perfil' : 'el precio se da después, cuando contactas a quien dejó sus datos'}. ${shared}.`;
  return 'No se pudo evaluar: su peso se repartió entre los demás factores.';
}

// ---------- Lo que se encontró y lo que faltó ----------
function partRows(c: Context): Evidence[] {
  const s = c.signals, brand = c.brand ? `«${c.brand}»` : '';
  const found: Record<string, [string, string]> = {
    producto_inicio: [` (${start(c)})`, ''], mensaje_inicio: [` (texto o voz ${start(c)})`, ''], marca_inicio: [` (${start(c)})`, brand], marca_en_pantalla: ['', brand], por_que_elegirte: ['', quote(s.confianza)], donde_encontrarte: ['', quote(s.presencia)], invitacion: ['', quote([...s.seguir, ...s.llamada_accion])],
    para_quien: ['', quote([...s.mayorista, ...s.margen])], que_recibe: ['', quote([...s.beneficio_contacto, ...s.lista_precios])], respaldo: ['', quote(s.confianza)], llamada_formulario: ['', quote(s.formulario.length ? s.formulario : s.llamada_accion)], confianza: ['', quote(s.confianza)], presencia: ['', quote(s.presencia)], prueba_social: ['', quote(s.prueba_social)],
    llamada_accion: ['', quote(s.llamada_accion)], condiciones_mayoristas: ['', quote(s.mayorista)], margen: ['', quote(s.margen)], logistica: ['', quote(s.facilidad_compra)], facilidad_compra: ['', quote(unique([...s.facilidad_compra, ...s.financiacion]))], oferta: ['', quote(s.oferta)],
  };
  const rows = Object.entries(c.parts).map(([k, v]) => { const [where, what] = found[k] ?? ['', '']; return e(v >= 1, `${IMPULSE_LABELS[k]}${where}${v > 0 && what ? `: ${what}` : ''}${v > 0 && v < 1 ? ' (no es al formulario: cuenta la mitad)' : ''} — vale ${pct(c.shares[k]!)} del factor.`); });
  if (isBrand(c) && !c.brand) rows.push(e(null, 'No se sabe el nombre de la marca: escríbelo en el formulario para buscarlo en pantalla y en la voz.'));
  if (c.profile) rows.push(e(null, `Perfil de evaluación: ${PROFILE_LABELS[c.profile]} (${c.profileAuto ? 'elegido solo según el tema del anuncio; cámbialo en el formulario si no es así' : 'el que elegiste'}).`));
  return rows;
}
function silentRows(s: SoundReport | null): Evidence[] {
  if (!s || s.sin_sonido === null) return [];
  const share = s.momentos_con_voz ? s.momentos_subtitulados / s.momentos_con_voz : s.sin_sonido;
  return [e(share >= WORKS, `${s.momentos_con_voz ? `Sin sonido (30% del factor): en ${s.momentos_subtitulados} de ${s.momentos_con_voz} momentos en que se habla, la pantalla repite lo que se dice` : 'Sin sonido (30% del factor): parte de lo que se dice que también se lee'} (${pct(share)}).`),
    ...(s.gancho_sin_subtitulo ? [e(false, 'En los primeros segundos se habla sin texto en pantalla: quien ve sin sonido no sabe de qué trata el anuncio.')] : []), ...(s.frases_solo_en_voz.length ? [e(false, `Se dice sin subtítulo: ${quote(s.frases_solo_en_voz)}.`)] : []),
    ...(s.datos_solo_en_voz.length ? [e(false, `Solo en la voz (quien ve sin sonido no se entera): ${s.datos_solo_en_voz.slice(0, 4).join(', ')}.`)] : [])];
}
const places = (s: SoundReport) => s.ubicaciones_con_sonido.map((p) => p[0]!.toUpperCase() + p.slice(1)).join(' y ');
const soundText = (s: SoundReport) => (s.tiene_audio === false ? `El video no tiene sonido: en ${places(s)} casi todos escuchan.` : s.con_sonido! >= WORKS ? `Tiene voz o música para ${places(s)}.` : `Tiene pista de audio, pero casi no suena nada fuera de la voz para ${places(s)}.`);

const EVIDENCE: Record<Factor, (v: number, c: Context) => Evidence[]> = {
  estabilidad(v, c) {
    const k = c.seen.camara; if (!k) return [e(v >= WORKS, `Estabilidad medida: ${pct(v)} ${v >= WORKS ? '(la cámara está firme).' : '(la imagen salta o se mueve mucho).'}`)];
    return [e(k.momentos_con_temblor * 10 < k.momentos, `La imagen tiembla en ${k.momentos_con_temblor} de ${k.momentos} momentos medidos (uno por segundo)${k.segundos_con_temblor.length ? `: segundos ${seconds(k.segundos_con_temblor)}.` : '.'} Estabilidad ${pct(v)}; llega a 0% si tiembla en la mitad del video.`),
      ...(k.momentos_en_movimiento ? [e(null, `La cámara se desplaza en ${k.momentos_en_movimiento} de ${k.momentos} momentos (en mano, paneo o siguiendo a alguien). Eso no resta: en Reels la cámara en mano se ve natural y cercana. Lo que resta es el temblor: sacudidas que cambian de dirección y cansan la vista.`)] : [])];
  },
  iluminacion: (v) => [e(v >= WORKS, `Iluminación medida: ${pct(v)} ${v >= WORKS ? '(buen brillo y contraste).' : '(zonas muy oscuras, quemadas o con poco contraste).'}`)],
  producto(_, c) {
    const names = c.labels.join(', '); const rows: Evidence[] = isBrand(c) && !isImage(c) ? [e(null, 'Para dar a conocer la marca no hace falta que el producto llene el video: se mide si se ve qué vendes. Meta lo usa para saber de qué categoría es tu marca y a quién le interesa.')] : [];
    rows.push(!names ? e(false, `No se reconoció ningún producto ${isImage(c) ? 'en la imagen.' : 'en el video.'}`) : isImage(c) ? e(true, `Se reconoce el producto (${names}).`) : e(c.presence >= c.target * WORKS, `El producto (${names}) se ve en el ${pct(c.presence)} de los momentos revisados; la meta es el ${pct(c.target)} (100% del factor).`));
    if (c.aiProduct !== null) rows.push(e(c.aiProduct >= WORKS, `Según la IA, ${isBrand(c) ? 'se entiende qué vende la marca (productos, vitrinas o la tienda)' : `se reconoce el producto${c.drawn ? ' (está dibujado)' : ''}`}: ${Math.round(c.aiProduct * 10)}/10. Cuenta el mayor entre esto y el tiempo que se ve.`));
    return rows;
  },
  texto(_, c) {
    const texts = unique(c.seen.textos.map((t) => t.texto)); if (!texts.length) return [e(false, 'No se leyó texto en pantalla (vale 0%).')];
    const target = Math.min(KEYWORD_TARGET, c.keywords.length) || 1, absent = c.missing.filter((k) => !c.spoken.includes(k));
    return [e(true, `Hay texto legible (30% del factor): ${quote(texts)}.`), ...(c.found.length ? [e(true, `Palabras clave encontradas: ${quote(c.found, 6)} (${c.found.length} de ${target} para el 100%).`)] : []),
      ...(c.spoken.length ? [e(null, `Se dicen en la voz pero no se ven en pantalla: ${quote(c.spoken)} (cada una cuenta la mitad: Meta la escucha, pero quien ve sin sonido no).`)] : []), ...(absent.length && c.found.length < target ? [e(false, `Palabras clave que no aparecen: ${quote(absent, 6)}.`)] : []), ...silentRows(c.sound)];
  },
  impulso: (_, c) => partRows(c),
  precio(_, c) {
    const s = c.signals, prices = s.precios.slice(0, 3).map(money).join(', ');
    if (isWholesale(c)) return [e(!!prices, prices ? `Precio visible: ${prices}.` : 'No se ve ningún precio.'), e(!!s.mayorista.length, s.mayorista.length ? `Condiciones al por mayor: ${quote(s.mayorista)}.` : 'No se ven condiciones al por mayor (pedido mínimo, precio por cantidad).'), e(prices ? null : !!s.lista_precios.length, s.lista_precios.length ? `Ofrece la lista de precios: ${quote(s.lista_precios)}.` : 'No ofrece lista de precios ni cotización.'), e(null, 'Precio y condiciones: 100%. Sin precio pero con lista de precios: 80%. Solo precio: 60% (parece de venta al público). Solo condiciones: 50%. Ninguno: 0%.')];
    if (!prices) return [e(false, 'No se encontró ningún precio en pantalla, en la voz ni en el texto del anuncio (vale 0%).')];
    return [e(true, `Precio visible: ${prices}.`), ...(s.precios[0]! >= HIGH_PRICE ? [s.financiacion.length ? e(true, `Es un precio alto y se ofrecen cuotas: ${quote(s.financiacion)}.`) : e(false, `Es un precio alto (desde ${money(HIGH_PRICE)}) y no se mencionan cuotas ni financiación: el factor queda en 60%.`)] : [])];
  },
  encaje(_, c) {
    const r = c.reading!, m = r.motivos_encaje, because = (t: string) => (bare(t) ? ` Por qué: ${bare(t)}.` : ''); const goal = CUSTOMER_LABELS[c.form.tipo_cliente]; const rows = [e(null, `Según la IA, el anuncio le habla a: ${r.avatar_detectado}`)];
    rows.push(!isMismatch(c) ? e(true, `Le habla al tipo de cliente que buscas: ${goal}.`) : e(false, `Le habla a ${CUSTOMER_LABELS[r.tipo_cliente]}, pero buscas ${goal}: el factor se multiplica por ${r.tipo_cliente === 'mixto' ? '0.75' : '0.5'}.${r.senales_tipo_cliente.length ? ` Lo que lo muestra: ${r.senales_tipo_cliente.map(bare).join('; ')}.` : ''} Andromeda se lo muestra a quien se parece a lo que el video dice y muestra: si también le habla a ${isWholesale(c) ? 'clientes finales (compran una unidad para ellos)' : 'negocios que buscan proveedor'}, parte del presupuesto se va en ellos.`));
    rows.push(e(r.encaje_perfil >= 7, `Encaje con tu comprador: ${r.encaje_perfil}/10 (40% del factor).${because(m.perfil)}`), e(r.encaje_poder_adquisitivo >= 7, `${isWholesale(c) ? 'Atrae a negocios que compran por volumen' : 'Atrae a quien tiene poder adquisitivo'}: ${r.encaje_poder_adquisitivo}/10 (30% del factor).${because(m.poder_adquisitivo)}`),
      e(r.encaje_compra_impulso >= 7, `${isBrand(c) ? 'Se recuerda la marca' : isLead(c) ? 'Invita a dejar sus datos' : isWholesale(c) ? 'Invita a pedir o cotizar ya' : 'Invita a comprar por impulso'}: ${r.encaje_compra_impulso}/10 (30% del factor).${because(m.compra_impulso)}`), ...r.razones.map((x) => e(true, x)), ...r.desajustes.map((x) => e(false, x)));
    if (c.copyMismatch) rows.push(e(false, 'El texto del anuncio le habla a otro comprador que la imagen o el video: el factor se multiplica por 0.6.'));
    return rows;
  },
  formato(_, c) {
    const r = c.format, size = r.resolucion.join('x'), where = r.zona_evaluada_en;
    return [e(!!r.ubicaciones_optimas.length, `Formato ${r.relacion_aspecto}: ${r.ubicaciones_optimas.length ? `se ve completo en ${r.ubicaciones_optimas.join(', ')} (50% del factor).` : 'no se ve completo en ninguna ubicación (50% del factor).'}`),
      r.resolucion_evaluada ? e(r.resolucion_suficiente, `Resolución ${size}: ${r.resolucion_suficiente ? 'suficiente' : 'baja (mínimo 1080 px en el lado corto)'} (15% del factor).`) : e(null, `Resolución ${size}: no se evalúa porque el archivo no es el original que subirás a Meta (ver alertas técnicas del archivo).`),
      r.textos_tapados.length ? e(false, `Texto tapado por la interfaz de ${where} — vale 35% del factor: ${r.textos_tapados.slice(0, 3).map((t) => `«${t.texto}» está en ${zoneReason(t.zona, where)}`).join('; ')}.`) : r.zona_segura_evaluada ? e(true, `Ningún texto verificado queda bajo la interfaz de ${where} (35% del factor).`) : e(null, 'Zonas seguras: solo se penalizan en 9:16 con Reels o Stories activos y texto verificado en pantalla.'),
      ...(r.riesgos_hipoteticos.length ? [e(null, `${r.riesgos_hipoteticos.length} riesgo(s) hipotético(s) si se fuerza otro formato: no restan puntos (ver riesgos de formato).`)] : [])];
  },
  entity_id(_, c) {
    const x = c.entity, b = x?.mas_parecida; if (!x?.comparadas || !b) return [e(true, 'Es la primera pieza de esta marca y este objetivo: no compite con otra.')];
    const parts = [b.visual !== null ? `imagen ${pct(b.visual)}` : '', b.mensaje !== null ? `mensaje ${pct(b.mensaje)}` : '', b.concepto ? (b.concepto >= 1 ? 'mismo tema y ángulo' : 'mismo tema o ángulo') : ''].filter(Boolean);
    return [e(null, `Se comparó con las últimas ${x.comparadas} pieza(s) de la misma marca y el mismo objetivo.`), e(b.parecido < 0.5, `La más parecida es «${b.archivo}»: ${pct(b.parecido)} de parecido${parts.length ? ` (${parts.join(', ')})` : ''}.${b.otro_formato && b.parecido === 0 ? ' Es otro formato del mismo concepto: no cuenta como repetido.' : ''}`)];
  },
  duracion(_, c) {
    const d = c.seen.duracion_segundos, p = c.pace;
    return [e(d >= 15 && d <= 30, `Dura ${Math.round(d)} s; lo ideal es entre 15 y 30 s.`), ...(p ? [e(p.tramo_quieto_max <= 4, `Ritmo: ${p.cambios_por_10s} cambios de imagen o texto cada 10 s; el tramo quieto más largo dura ${Math.round(p.tramo_quieto_max)} s (desde el segundo ${Math.round(p.tramo_quieto_desde)}; hasta 4 s está bien).`), e(p.primer_segundo, p.primer_segundo ? 'La imagen o el texto cambian en el primer segundo.' : 'El primer segundo está quieto: nada cambia hasta después del segundo 1.')] : []), ...(c.sound && c.sound.con_sonido !== null ? [e(c.sound.con_sonido >= WORKS, soundText(c.sound))] : [])];
  },
};
export const evidence = (f: Factor, v: number | null, c: Context): Evidence[] => (v === null ? [e(null, notEvaluated(f, c))] : EVIDENCE[f](v, c));

// ---------- Qué cambiar y cómo ----------
const show = (c: Context, what = 'el producto') => (isImage(c) ? 'Muestra el producto con claridad en la imagen' : `Muestra ${what} en los primeros 3 segundos`);
function impulseSteps(c: Context): { titulo: string; que: string; pasos: Record<string, string> } {
  const brand = c.brand ?? 'tu marca', image = isImage(c);
  if (isBrand(c)) return { titulo: 'Que te recuerden', que: 'señales de marca', pasos: { marca_inicio: image ? `Pon el nombre o el logo de «${brand}» grande, que se lea de un vistazo` : `Que «${brand}» se vea y se diga en los primeros 3 segundos (logo grande o el nombre dicho a cámara)`, marca_en_pantalla: `Escribe «${brand}» en pantalla (logo o texto): quien ve sin sonido no lo oye`, que_vende: 'Muestra lo que vendes (los equipos, la vitrina): así Meta sabe de qué categoría eres y a quién mostrarte', por_que_elegirte: 'Di por qué elegirte con un dato real: años en el mercado, garantía, equipos testeados, asesoría', donde_encontrarte: 'Di dónde encontrarte: barrio o centro comercial, y la dirección en pantalla', invitacion: 'Cierra invitando a conocerte: «Síguenos en Instagram» o «Visítanos en la tienda»' } };
  if (isLead(c)) return { titulo: 'Que deje sus datos quien te sirve', que: 'señales para dejar sus datos', pasos: { producto_inicio: show(c), mensaje_inicio: isWholesale(c) ? 'Di desde el inicio a quién le hablas: «¿Tienes una tienda de celulares?»' : 'Di desde el inicio a quién le hablas y qué necesita', para_quien: isWholesale(c) ? 'Di el requisito para que se filtren solos: «para tiendas y distribuidores, desde 3 unidades»' : 'Nombra a quién va dirigido para que se reconozca de entrada', que_recibe: 'Di qué recibe al dejar sus datos: catálogo, lista de precios, asesoría o una cotización', respaldo: 'Agrega respaldo: distribuidor directo, años en el mercado, garantía, tienda física', llamada_formulario: 'Cierra invitando al formulario: «Déjanos tus datos y un asesor te contacta»' } };
  if (c.profile === 'confianza') return { titulo: 'Que confíen en ti', que: 'señales de confianza', pasos: { producto_inicio: show(c, 'los equipos'), mensaje_inicio: 'Di desde el inicio qué miedo quitas: «¿Te da miedo comprar usado?»', confianza: 'Di la garantía con un dato verificable: «equipos testeados», «garantía de 3 meses», «partes originales»', presencia: 'Muestra la tienda y di dónde está: la dirección en pantalla', prueba_social: 'Agrega prueba social real: un cliente contándolo o una cifra cierta («más de 500 equipos vendidos»)', llamada_accion: 'Cierra con cómo dar el paso: «Escríbenos por WhatsApp» o «Visítanos»' } };
  if (isWholesale(c)) return { titulo: 'Dale al revendedor razones para pedir ya', que: 'señales para mayoristas', pasos: { producto_inicio: show(c), mensaje_inicio: 'Di desde el inicio que es para negocios: «Precio mayorista para tiendas y revendedores»', condiciones_mayoristas: 'Di las condiciones: pedido mínimo y precio por cantidad (por docena, por caja)', margen: 'Muestra cuánto gana el revendedor (precio sugerido de venta o margen), solo si es real', respaldo: 'Muestra respaldo: importador directo, factura, garantía, stock disponible', logistica: 'Explica despacho y pago: envíos a todo el país, crédito a negocios', llamada_accion: 'Cierra con cómo pedir: «Escríbenos por WhatsApp y recibe el catálogo mayorista»' } };
  return { titulo: 'Dale razones para comprar ya', que: 'señales', pasos: { producto_inicio: show(c), mensaje_inicio: image ? 'Pon en la imagen un texto corto que diga qué vendes' : 'Di o pon en pantalla qué vendes desde el primer segundo', facilidad_compra: `${image ? 'Muestra' : 'Di'} lo fácil que es comprar: solo lo que de verdad ofreces (cuotas, envío, medios de pago)`, confianza: 'Agrega una señal de confianza: garantía, producto original, tienda física', llamada_accion: `${image ? 'Agrega' : 'Cierra con'} una llamada a la acción clara: «Escríbenos por WhatsApp»`, oferta: 'Si tienes una oferta real, muéstrala (descuento o precio especial)' } };
}
function paceAdvice(p: PaceReport): Advice {
  const first = p.primer_segundo ? [] : ['Empieza con acción: el producto en la mano, un movimiento o el texto apareciendo; deja el logo fijo para el final'];
  return { titulo: 'Dale ritmo al video', detectado: `La imagen se queda quieta ${Math.round(p.tramo_quieto_max)} s seguidos (desde el segundo ${Math.round(p.tramo_quieto_desde)}).${p.primer_segundo ? '' : ' El primer segundo no tiene movimiento.'}`, pasos: [...first, 'Cambia algo cada 2-4 s: otro plano, un acercamiento al producto o un texto nuevo', 'Corta las pausas y los silencios largos'] };
}
const silentAdvice = (s: SoundReport): Advice => ({
  titulo: 'Que se entienda sin sonido', detectado: `Lo que se dice en la voz no siempre se lee en pantalla.${s.frases_solo_en_voz.length ? ` Por ejemplo: ${quote(s.frases_solo_en_voz, 2)}.` : ''}${s.gancho_sin_subtitulo ? ' En los primeros segundos se habla sin texto en pantalla.' : ''}`,
  pasos: [...(s.datos_solo_en_voz.length ? [`Escribe en pantalla lo que hoy solo se dice: ${s.datos_solo_en_voz.slice(0, 4).join(', ')}`] : []), ...(s.gancho_sin_subtitulo ? ['Pon texto desde el segundo 0: la primera frase que dices, escrita'] : []), 'Subtitula la voz completa (CapCut o el editor de Instagram lo hacen solos) y revisa que el texto quede bien escrito', 'Pon los subtítulos en el centro de la pantalla, no abajo, para que Reels no los tape'],
});

const ADVICE: Record<Factor, (v: number, c: Context) => Advice> = {
  estabilidad(v, c) {
    const k = c.seen.camara;
    return { titulo: 'Estabiliza el video', detectado: k?.segundos_con_temblor.length ? `La imagen tiembla en ${k.momentos_con_temblor} de ${k.momentos} momentos (segundos ${seconds(k.segundos_con_temblor)}): estabilidad ${pct(v)} (funciona desde 70%). Moverse con la cámara está bien; sacudirla, no.` : `La cámara se mueve demasiado: estabilidad ${pct(v)} (funciona desde 70%).`, pasos: ['Graba con trípode, gimbal o apoyando el celular en una superficie', 'Si ya está grabado, aplica «Estabilizar» en el editor (CapCut, Premiere, etc.)', 'Evita caminar o girar rápido mientras muestras el producto'] };
  },
  iluminacion: (v) => ({ titulo: 'Mejora la iluminación', detectado: `Iluminación ${pct(v)} (funciona desde 70%): hay zonas muy oscuras, quemadas o con poco contraste.`, pasos: ['Pon una luz suave de frente al producto (una ventana o un aro de luz)', 'Evita tener ventanas o lámparas detrás (contraluz)', 'Si quedó oscuro, sube exposición y contraste en la edición'] }),
  producto(v, c) {
    const presenter = c.reading?.estilo === 'presentador_o_vendedor' || c.reading?.estilo === 'testimonio_o_resena';
    const steps = isImage(c) ? ['Pon el producto grande y al centro, ocupando buena parte de la imagen', 'Usa un fondo limpio que no compita con el producto'] : !presenter ? ['Abre el video con el producto en primer plano', 'Que ocupe al menos un tercio de la pantalla', `Mantenlo visible al menos el ${pct(c.target)} del video`]
      : ['Que quien habla muestre o sostenga el producto en los primeros 3 segundos', `Intercala tomas cortas ${isWholesale(c) ? 'del surtido (cajas, vitrina, los modelos más pedidos)' : isBrand(c) ? 'de la tienda y los equipos que vendes' : 'del producto de cerca'} mientras habla`, 'No hace falta un plano fijo del producto todo el video: basta con que se vea claro varias veces'];
    const ai = c.aiProduct !== null && c.aiProduct > 0 && c.aiProduct >= v - 1e-9;
    return { titulo: isBrand(c) ? 'Muestra lo que vendes' : 'Muestra más el producto', detectado: ai ? `La IA ve el producto, pero poco claro (${Math.round(c.aiProduct! * 10)}/10).${c.drawn ? ' Está dibujado: quien hace scroll no ve el modelo real que se lleva.' : ''}` : !c.labels.length ? `No se reconoció el producto ${isImage(c) ? 'en la imagen.' : 'en el video.'}` : `El producto se ve en el ${pct(c.presence)} de los momentos revisados; la meta es el ${pct(c.target)}.`,
      pasos: [...steps, ...(c.drawn ? ['Si quieres conservar el dibujo, agrega una foto real del producto (o de los más vendidos) grande y a color'] : []), 'Bien iluminado y sin objetos que lo tapen'] };
  },
  texto(_, c) {
    if (!c.seen.textos.length) return { titulo: 'Agrega texto en pantalla', detectado: 'No se leyó ningún texto en pantalla.', pasos: ['Agrega un texto grande y corto con el producto y su beneficio', `Incluye palabras como: ${c.keywords.slice(0, 4).join(', ')}`, 'Ponlo al centro y con buen contraste (letra clara sobre fondo oscuro o al revés)'] };
    const s = c.sound; if (s && s.sin_sonido !== null && c.found.length >= Math.min(KEYWORD_TARGET, c.keywords.length || 1)) return silentAdvice(s);
    const absent = c.missing.filter((k) => !c.spoken.includes(k)).slice(0, 4);
    return { titulo: 'Incluye tus palabras clave en pantalla', detectado: `El texto en pantalla solo tiene ${c.found.length} de tus palabras clave.${c.spoken.length ? ` Dices en la voz ${quote(c.spoken)}, pero no se ve escrito.` : ''}`, pasos: [...(c.spoken.length ? [`Pon en pantalla lo que ya dices: ${c.spoken.slice(0, 4).join(', ')} (como subtítulo o texto grande)`] : []), ...(absent.length || !c.spoken.length ? [`Agrega al texto: ${(absent.length ? absent : c.keywords.slice(0, 4)).join(', ')}`] : []), 'Frases cortas (6-8 palabras por línea) para que se lean de un vistazo', ...(s && s.sin_sonido !== null && s.sin_sonido < WORKS ? ['Subtitula la voz: en el feed casi todos lo ven sin sonido'] : [])] };
  },
  impulso(_, c) {
    const { titulo, que, pasos } = impulseSteps(c), all = Object.entries(c.parts), have = all.filter(([, v]) => v >= 1).map(([k]) => k), lack = all.filter(([, v]) => v < 1).map(([k]) => k);
    return { titulo, detectado: `Tiene ${have.length} de ${all.length} ${que}${have.length ? `: ${have.map(lower).join(', ')}.` : '.'}${lack.length ? ` Le falta: ${lack.map(lower).join(', ')}.` : ''}`, pasos: lack.flatMap((k) => pasos[k] ?? []) };
  },
  precio(_, c) {
    const s = c.signals;
    if (isWholesale(c)) return s.precios.length ? { titulo: 'Aclara que es precio mayorista', detectado: 'Se ve un precio, pero no condiciones al por mayor: parece precio de venta al público.', pasos: ['Junto al precio, di el pedido mínimo o el precio por cantidad', 'Si tienes precio sugerido de venta, muéstralo para que se vea el margen'] }
      : { titulo: 'Muestra precio o condiciones mayoristas', detectado: `No se ve precio${s.mayorista.length ? '; solo condiciones al por mayor.' : ' ni condiciones al por mayor.'}`, pasos: ['Muestra el precio mayorista con su pedido mínimo, o al menos ofrece la lista: «precios por cantidad: pide la lista mayorista por WhatsApp»'] };
    if (!s.precios.length && s.financiacion.length) return { titulo: 'Di cuánto paga', detectado: `Ofrece ${quote(s.financiacion)}, pero no dice cuánto cuesta ni cuánto se paga al mes: quien lo ve no sabe si le alcanza.`, pasos: ['Pon la cifra que paga: «desde $X al mes» o el precio del equipo, junto a la financiación', 'Usa solo valores reales y vigentes; si dependen de la aprobación, di «desde»'] };
    if (!s.precios.length) return { titulo: 'Muestra el precio', detectado: 'No se encontró ningún precio en pantalla, en la voz ni en el texto del anuncio.', pasos: ['Pon el precio grande, junto al producto', 'Si es alto, acompáñalo de las cuotas si las ofreces'] };
    return { titulo: 'Acompaña el precio con cuotas', detectado: `El precio es alto (${money(s.precios[0]!)}) y no se mencionan cuotas ni financiación.`, pasos: ['Si ofreces cuotas, dilo junto al precio con el valor real de la cuota', 'Si no hay financiación, destaca otra facilidad real'] };
  },
  encaje(_, c) {
    const r = c.reading!, other = isMismatch(c); const [power, now] = isWholesale(c) ? ['compra por volumen', 'pedir ya'] : ['poder adquisitivo', 'compra por impulso']; const third = isBrand(c) ? 'recordación de marca' : isLead(c) ? 'invita a dejar sus datos' : now;
    return {
      titulo: other ? 'Que le hable a tu tipo de cliente' : 'Que le hable a tu comprador',
      detectado: `${other ? `El anuncio le habla a ${CUSTOMER_LABELS[r.tipo_cliente]}, pero buscas ${CUSTOMER_LABELS[c.form.tipo_cliente]}. ` : ''}Según la IA, el anuncio le habla a: ${bare(r.avatar_detectado)}. Encaje con tu comprador ${r.encaje_perfil}/10, ${power} ${r.encaje_poder_adquisitivo}/10, ${third} ${r.encaje_compra_impulso}/10.${c.copyMismatch ? ' Además, el texto del anuncio le habla a otro comprador.' : ''}${r.desajustes.length ? ` Podría atraer a quien no compra: ${r.desajustes.map(bare).join('; ')}.` : ''}`,
      pasos: [...(other ? [isWholesale(c) ? 'Habla como proveedor de negocios: condiciones por volumen, margen y cómo hacer el pedido; quita el lenguaje de venta al público' : 'Habla a quien lo usará: beneficios, deseo y facilidad de pago; quita «al por mayor», pedidos mínimos y lenguaje de reventa', ...(r.tipo_cliente === 'mixto' ? ['Si vendes a los dos, haz un anuncio para cada uno y ponlos en campañas separadas'] : [])] : []), ...(r.gancho.nombra_avatar_o_problema ? [] : [`Nombra a tu comprador o su deseo ${isImage(c) ? 'en el texto principal de la imagen, que se lea de un vistazo' : 'en los primeros segundos'}`]), ...r.recomendaciones.map(bare)],
    };
  },
  formato(_, c) {
    const r = c.format, best = r.ubicaciones_optimas;
    return { titulo: r.textos_tapados.length && best.length ? 'Saca el texto de las zonas que tapa Meta' : !best.length ? 'Cambia el formato' : 'Mejora el formato', detectado: `Está en ${r.relacion_aspecto} (${r.resolucion.join('x')})${best.length ? ` y se ve completo en ${best.join(', ')}.` : ' y no se ve completo en ninguna ubicación.'}${r.textos_tapados.length ? ` Texto tapado en ${r.zona_evaluada_en}: ${quote(r.textos_tapados.map((t) => t.texto))}.` : ''}`, pasos: formatSteps(r) };
  },
  entity_id(_, c) {
    const b = c.entity?.mas_parecida, name = b ? `«${b.archivo}»` : 'otra pieza';
    return { titulo: 'Que sea un anuncio distinto', detectado: b ? `Se parece ${pct(b.parecido)} a ${name}: Meta puede agruparlas y mostrarlas como un solo anuncio.` : 'Se parece a otra pieza reciente.', pasos: ['Cambia el tema o el ángulo (p. ej. de «Quiénes somos» a «Financiación» o a un testimonio)', 'Cambia la escena y la primera imagen: otro lugar, otra persona, otro producto', `Si es una versión de ${name}, reemplázala en vez de sumarla`] };
  },
  duracion(_, c) {
    const [weak, value] = Object.entries(c.duration).sort((a, b) => a[1] - b[1])[0] ?? ['duracion', 1]; const d = Math.round(c.seen.duracion_segundos), detectado = `Dura ${d} s; lo ideal es entre 15 y 30 s.`;
    if (weak === 'ritmo' && value < WORKS) return paceAdvice(c.pace!);
    if (weak === 'sonido' && value < WORKS) return { titulo: `Ponle sonido para ${places(c.sound!)}`, detectado: soundText(c.sound!), pasos: ['Agrega una voz que explique el producto o música de la biblioteca de Meta o de CapCut (con licencia para anuncios)', 'Mantén el volumen de la música por debajo de la voz'] };
    if (c.seen.duracion_segundos < 15) return { titulo: 'Alarga el video', detectado, pasos: ['Alárgalo a 15-30 s: muestra el producto en uso, el precio y la llamada a la acción'] };
    return { titulo: 'Acorta el video', detectado, pasos: ['Recórtalo a 15-30 s', isBrand(c) ? 'Deja el nombre de la marca, qué vendes y por qué elegirte antes del segundo 15' : 'Deja el precio, la facilidad de pago y la llamada a la acción antes del segundo 15'] };
  },
};
export const advise = (f: Factor, v: number, c: Context): Advice => ADVICE[f](v, c);
