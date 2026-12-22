// Comparar anuncios de una campaña: cuántos conceptos distintos ve Meta y qué falta. Viene de Andromeda (portfolio).
import { ORDER, type Tip } from './copy';
import { messageSimilarity, SAME_CONCEPT, SAME_MESSAGE, visualOf } from './checks';
import { unique } from './signals';
import { ANGLES, FUNNEL_STAGES, KEY_FORMATS, OBJECTIVE_LABELS, STYLES, SUGGESTED_ANGLES, SUGGESTED_STYLES, THEME_LABELS, WHOLESALE_SUGGESTED_ANGLES } from './tables';
import type { Summary } from './types';

export interface Portfolio {
  total: number; conceptos: number; grupos: { archivos: string[]; formatos: string[]; variaciones: string[][] }[]; embudo: Record<string, string[]>; etapas_faltantes: string[]; formatos: Record<string, string[]>; formatos_faltantes: string[]; angulos: Record<string, string[]>; angulos_faltantes: string[]; estilos: Record<string, string[]>;
  compradores: { archivo: string; a_quien: string }[]; recomendaciones: Tip[]; avisos: string[];
}
const names = (xs: string[]) => { const q = xs.map((x) => `«${x}»`); return q.length === 1 ? q[0]! : `${q.slice(0, -1).join(', ')} y ${q.at(-1)}`; };
const groupBy = <T>(xs: T[], key: (x: T) => string | null | undefined) => { const m = new Map<string, T[]>(); for (const x of xs) { const k = key(x); if (k) m.set(k, [...(m.get(k) ?? []), x]); } return m; };
const files = (m: Map<string, Summary[]>) => Object.fromEntries([...m].map(([k, v]) => [k, v.map((x) => x.archivo)]));

export function comparePieces(ads: Summary[]): Portfolio {
  // Los que Meta agruparía: se juntan los pares parecidos, y los parecidos de sus parecidos.
  const parent = new Map(ads.map((a) => [a.id, a.id])); const root = (id: string): string => (parent.get(id) === id ? id : root(parent.get(id)!)); const repeated: [string, string][] = [];
  ads.forEach((a, i) => ads.slice(i + 1).forEach((b) => { const v = visualOf(a, b); if (v !== null && v >= SAME_CONCEPT) parent.set(root(b.id), root(a.id)); else if ((messageSimilarity(a.textos, b.textos) ?? 0) >= SAME_MESSAGE) repeated.push([a.archivo, b.archivo]); }));
  const grupos = [...groupBy(ads, (a) => root(a.id)).values()].map((g) => { const by = groupBy(g, (a) => a.aspecto); return { archivos: g.map((a) => a.archivo), formatos: [...by.keys()].sort(), variaciones: [...by.values()].filter((x) => x.length > 1).map((x) => x.map((a) => a.archivo)) }; });
  const read = ads.filter((a) => a.lectura), unread = ads.filter((a) => !a.lectura).map((a) => a.archivo); const stages = groupBy(read, (a) => a.lectura!.etapa_embudo), emotions = groupBy(read, (a) => a.lectura!.emocion_principal), angles = groupBy(read, (a) => a.lectura!.angulo), styles = groupBy(read, (a) => a.lectura!.estilo), themes = groupBy(read, (a) => a.lectura!.tema);
  const approaches = [...groupBy(read, (a) => (a.lectura!.angulo && a.lectura!.estilo ? `${a.lectura!.angulo}|${a.lectura!.estilo}` : null)).values()].filter((x) => x.length > 1); const formats = groupBy(ads, (a) => a.aspecto), media = groupBy(ads, (a) => a.tipo_medio), customers = groupBy(ads, (a) => a.lectura?.tipo_cliente ?? a.tipo_cliente), goals = groupBy(ads, (a) => a.objetivo);
  const n = (k: string) => customers.get(k)?.length ?? 0; const missing = read.length ? Object.keys(FUNNEL_STAGES).filter((s) => !stages.has(s)) : [], wanted = angles.size ? (n('mayorista') > n('cliente_final') ? WHOLESALE_SUGGESTED_ANGLES : SUGGESTED_ANGLES).filter((a) => !angles.has(a)) : [], noFormat = Object.keys(KEY_FORMATS).filter((f) => !formats.has(f));

  const tips: Tip[] = []; const tip = (prioridad: Tip['prioridad'], mensaje: string) => { tips.push({ prioridad, mensaje }); };
  if (n('cliente_final') && n('mayorista')) tip('alta', `Mezclas anuncios para clientes finales (${n('cliente_final')}) y para mayoristas o distribuidores (${n('mayorista')}). Son poblaciones distintas: ponlos en campañas separadas (o al menos en conjuntos de anuncios distintos) para que Meta no los muestre a la misma gente y aprenda quién compra cada uno.`);
  if (n('mixto')) tip('media', `${n('mixto')} ${n('mixto') > 1 ? 'anuncios le hablan' : 'anuncio le habla'} a clientes finales y a mayoristas a la vez: Meta no sabrá a quién mostrarlo. Haz una versión para cada uno.`);
  if (goals.size > 1) tip('media', `Comparas anuncios de campañas con objetivos distintos: ${[...goals].map(([o, x]) => `${OBJECTIVE_LABELS[o]} (${x.length})`).join(', ')}. Cada objetivo va en su propia campaña, porque Meta busca a gente distinta para cada uno; compara entre sí los anuncios de una misma campaña para ver si se repiten.`);
  const sameTheme = [...themes].filter(([t, x]) => t !== 'otro' && x.length > 1);
  if (sameTheme.length) tip('media', `Hay anuncios que cuentan lo mismo: ${sameTheme.map(([t, x]) => `${THEME_LABELS[t]} (${x.length} anuncios)`).join('; ')}. Andromeda agrupa los anuncios del mismo tema y los muestra a la misma gente. Dale a cada anuncio de la campaña un tema distinto (quiénes somos, asesoría, garantía, financiación, la tienda…).`);
  const variations = grupos.flatMap((g) => g.variaciones), extra = variations.reduce((t, v) => t + v.length - 1, 0);
  if (extra) tip('alta', `${extra === 1 ? 'Hay 1 creativo que Meta trataría como una variación de otro' : `Hay ${extra} creativos que Meta trataría como variaciones de otro`} (${variations.map(names).join('; ')}): compiten por la misma audiencia en vez de abrir nuevas. Cambiar color, texto o hacer zoom no basta; cambia la escena, la persona que aparece, el escenario o el ángulo de venta.`);
  if (repeated.length) tip('media', `Estos creativos se ven distintos pero dicen casi lo mismo: ${repeated.map(names).join('; ')}. Dale a cada uno otro ángulo (otro beneficio, otra objeción, otro comprador) para que Andromeda encuentre perfiles distintos.`);
  if (missing.length) tip(missing.length >= 2 ? 'alta' : 'media', `Faltan creativos para estas etapas del embudo: ${missing.map((s) => `${s.replace(/cion$/, 'ción')} (${FUNNEL_STAGES[s]})`).join('; ')}. Con todas las etapas, Meta puede mostrar a cada persona el mensaje que la lleva a comprar.`);
  else if (!read.length) tip('baja', 'Ningún creativo tiene lectura con IA, así que no se pudo revisar el embudo. Vuelve a analizarlos con la IA conectada.');
  for (const f of noFormat) tip('media', `Ningún creativo está en ${f} (${KEY_FORMATS[f]}). Exporta tus mejores conceptos también en ${f} para que se vean completos en esa ubicación.`);
  const angled = [...angles.values()].flat().length, styled = [...styles.values()].flat().length;
  if (angles.size === 1 && angled >= 2) tip('alta', `Todos los anuncios dan la misma razón para comprar (${ANGLES[[...angles.keys()][0]!]!.split(':')[0]}). Aunque se vean distintos, Andromeda los agrupa como un solo mensaje y los muestra a la misma gente. Haz anuncios con otros ángulos: ${wanted.slice(0, 3).map((a) => ANGLES[a]).join('; ')}.`);
  else if (approaches.length) tip('media', `Estos anuncios usan el mismo ángulo y el mismo estilo: ${approaches.map((x) => names(x.map((a) => a.archivo))).join('; ')}. Meta probablemente los vea como el mismo concepto. Cambia el ángulo de uno de ellos o cuéntalo de otra forma (por ejemplo, con un testimonio o una demostración de uso).`);
  if (styles.size === 1 && styled >= 2) { const only = [...styles.keys()][0]!, others = SUGGESTED_STYLES.filter((s) => s !== only).map((s) => STYLES[s]!); tip('media', `Todos los anuncios tienen el mismo estilo (${STYLES[only]}). Prueba también ${others.slice(0, -1).join(', ')} o ${others.at(-1)}: otras personas y otras escenas le abren a Meta nuevos grupos de compradores.`); }
  if (media.size === 1) { const image = media.has('imagen'); tip('media', `Todos son ${image ? 'imágenes' : 'videos'}. Agrega ${image ? 'videos' : 'imágenes'} (y un carrusel, que esta herramienta todavía no analiza): cada tipo llega a personas que consumen Facebook e Instagram de forma distinta.`); }
  if (grupos.length < 5) tip('baja', `Hay ${grupos.length} anuncio${grupos.length === 1 ? '' : 's'} distinto${grupos.length === 1 ? '' : 's'}. Se recomiendan al menos 5 por conjunto de anuncios para que Andromeda tenga variedad que probar (si comparas solo una parte de la campaña, ignora este punto).`);
  if (emotions.size === 1 && read.length >= 3) tip('baja', `Todos los creativos transmiten la misma emoción (${[...emotions.keys()][0]!.replace(/_/g, ' ')}). Prueba otra (aspiración, confianza, urgencia, alivio) para llegar a otros compradores.`);

  const flat = ads.filter((a) => a.huella?.baja_textura).map((a) => a.archivo);
  return {
    total: ads.length, conceptos: grupos.length, grupos, embudo: Object.fromEntries(Object.keys(FUNNEL_STAGES).map((s) => [s, (stages.get(s) ?? []).map((a) => a.archivo)])), etapas_faltantes: missing, formatos: files(formats), formatos_faltantes: noFormat, angulos: files(angles), angulos_faltantes: wanted, estilos: files(styles), compradores: read.map((a) => ({ archivo: a.archivo, a_quien: a.lectura!.avatar_detectado })),
    recomendaciones: tips.sort((a, b) => ORDER[a.prioridad] - ORDER[b.prioridad]),
    avisos: unique([...(flat.length ? [`${names(flat)} es casi liso (poca textura): la comparación visual no es fiable y solo se compara el texto.`] : []), ...(unread.length ? [`${names(unread)} no tiene lectura con IA: no cuenta para la cobertura del embudo ni para los ángulos de venta.`] : [])]),
  };
}
