// Lo que se sabe de un anuncio. Los nombres de los campos son los de Andromeda: así un informe se entiende igual en los dos.
import { z } from 'zod';
import { ANGLES, META_BUTTONS, STYLES, THEME_LABELS } from './tables';

export const OBJECTIVES = ['ventas', 'reconocimiento', 'clientes_potenciales'] as const;
export const CUSTOMERS = ['cliente_final', 'mayorista'] as const;
export const PLACEMENTS = ['reels', 'stories', 'feed'] as const;
export const SOURCES = ['master_upload', 'downloaded_copy', 'forwarded_chat'] as const;
export const STAGES = ['descubrimiento', 'consideracion', 'objeciones', 'compra'] as const;
export type Objective = (typeof OBJECTIVES)[number];
export type Customer = (typeof CUSTOMERS)[number];
export type Placement = (typeof PLACEMENTS)[number];
export type Source = (typeof SOURCES)[number];
export type Priority = 'alta' | 'media' | 'baja';

// ---------- Lo que escribe la persona ----------
const text = (max: number) => z.string().trim().max(max);
export const adForm = z.object({
  objetivo: z.enum(OBJECTIVES), perfil: z.enum(['auto', 'respuesta_directa', 'confianza']), tipo_cliente: z.enum(CUSTOMERS), marca: text(60), producto: text(200), perfil_comprador: text(500),
  texto_principal: text(2200), titulo: text(255), boton: text(40), keywords: z.array(text(40).min(1)).max(20), ubicaciones: z.array(z.enum(PLACEMENTS)).min(1, 'Elige al menos una ubicación'), origen: z.enum(SOURCES).nullable(),
});
export type AdForm = z.infer<typeof adForm>;

// ---------- Lo que mide el navegador ----------
const share = z.number().min(0).max(1); const seconds = z.number().min(0).max(400);
const hash = z.string().regex(/^[0-9a-f]{36}$/);
export const measured = z.object({
  tipo_medio: z.enum(['video', 'imagen']), nombre: text(200).min(1), resolucion: z.tuple([z.number().int().min(1).max(20_000), z.number().int().min(1).max(20_000)]), duracion_segundos: seconds, bitrate_kbps: z.number().min(0).max(1e6).nullable(),
  calidad_iluminacion: share, estabilidad_camara: share.nullable(),
  camara: z.object({ momentos: z.number().int().min(0).max(400), momentos_en_movimiento: z.number().int().min(0).max(400), momentos_con_temblor: z.number().int().min(0).max(400), segundos_con_temblor: z.array(seconds).max(400) }).nullable(),
  cambios_visuales: z.array(z.object({ segundo: seconds, diferencia: z.number().min(0).max(255) })).max(400),
  huella: z.object({ hashes: z.array(z.array(hash).length(5)).max(8), baja_textura: z.boolean() }).nullable(),
  tiene_audio: z.boolean().nullable(), /** Medio segundo por casilla: si suena algo. Sirve para saber si hay música cuando nadie habla. */ sonido: z.array(z.boolean()).max(800),
});
export type Measured = z.infer<typeof measured>;

// ---------- Lo que ve y oye la IA ----------
export type Box = [number, number, number, number];
export interface SeenText { texto: string; segundo: number; confianza: number | null; caja: Box | null }
export interface SeenProduct { nombre: string; /** Parte de los momentos vistos en que aparece. */ presencia: number; primera: number }
export interface Segment { inicio: number; fin: number; texto: string }
export interface Transcript { texto: string; segmentos: Segment[]; tiene_audio: boolean | null; recortada: boolean; sonido_de_fondo: number | null }
/** Todo lo medido y visto, listo para calificar. */
export interface Seen extends Measured {
  productos: SeenProduct[]; textos: SeenText[]; /** Qué se leía en cada momento. */ lecturas: { segundo: number; textos: string[] }[]; voz: Transcript;
}

const score10 = z.number().transform((n) => Math.max(0, Math.min(10, Math.round(n)))); const three = z.array(z.string()).transform((xs) => xs.map((x) => x.trim()).filter(Boolean).slice(0, 3));
const oneOf = (values: Record<string, string>) => z.string().transform((v) => (v in values ? v : null));
export const readingShape = z.object({
  resumen: z.string(), avatar_detectado: z.string(), problema_o_deseo: z.string(), beneficio_principal: z.string(), emocion_principal: z.string(), intencion: z.string(), etapa_embudo: z.enum(STAGES), percepcion_precio: z.string(),
  tipo_cliente: z.enum(['cliente_final', 'mayorista', 'mixto']), angulo: oneOf(ANGLES), estilo: oneOf(STYLES), gancho: z.object({ descripcion: z.string(), nombra_avatar_o_problema: z.boolean(), menciona_beneficio: z.boolean() }),
  producto_reconocible: score10, tipo_visual: z.enum(['fotografia', 'ilustracion', 'mixto']), tema: oneOf(THEME_LABELS), marca: z.string().transform((m) => m.trim().slice(0, 60) || null), marca_en_gancho: z.boolean(), marca_en_pantalla: z.boolean(),
  encaje_perfil: score10, encaje_poder_adquisitivo: score10, encaje_compra_impulso: score10, senales_tipo_cliente: three, motivos_encaje: z.object({ perfil: z.string(), poder_adquisitivo: z.string(), compra_impulso: z.string() }),
  razones: three, desajustes: three, recomendaciones: three,
  copy_anuncio: z.object({ mismo_comprador: z.boolean(), primera_linea_engancha: z.boolean(), contradicciones: three, recomendaciones: three }).nullish().transform((c) => c ?? null),
});
export type Reading = z.infer<typeof readingShape>;

// ---------- Un informe guardado ----------
export const button = z.enum(META_BUTTONS as [string, ...string[]]);
/** Lo que se necesita de un anuncio para compararlo con otros. */
export interface Summary { id: string; archivo: string; score: number; tipo_medio: 'video' | 'imagen'; aspecto: string; huella: Measured['huella']; textos: string[]; lectura: Pick<Reading, 'tema' | 'angulo' | 'estilo' | 'etapa_embudo' | 'emocion_principal' | 'avatar_detectado' | 'tipo_cliente'> | null; tipo_cliente: Customer; objetivo: Objective; marca: string | null }
