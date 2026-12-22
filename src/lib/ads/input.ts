// Contratos de la sección Anuncios entre la pantalla y el servidor.
import { z } from 'zod';
import type { Tip } from './copy';
import type { Portfolio } from './portfolio';
import { periodInput, type AdPeriod, type Buyers } from './results';
import type { Score } from './score';
import { adForm, measured, type AdForm, type Box, type Reading, type Transcript } from './types';

const id = z.string().uuid(); const base64 = (max: number) => z.string().min(20).max(max).regex(/^[A-Za-z0-9+/]+=*$/, 'Imagen inválida');
const frame = z.object({ segundo: z.number().min(0).max(400), data: base64(900_000) });
/** Hasta 12 imágenes y dos minutos de audio: siempre por debajo del límite de 20 MB de Gemini. */
export const suggestInput = z.object({ video: z.boolean(), frames: z.array(frame).min(1).max(4) });
export const analyzeInput = z.object({ medido: measured, form: adForm, frames: z.array(frame).min(1).max(12), audio: base64(5_300_000).nullable(), vistas: z.array(z.object({ segundo: z.number().min(0).max(400), data: base64(120_000) })).max(12) });
export type AnalyzeInput = z.infer<typeof analyzeInput>;
export const variantsInput = z.object({ id, cantidad: z.number().int().min(1).max(5), datos: z.string().trim().max(1000) });
export const compareInput = z.object({ ids: z.array(id).min(2, 'Elige al menos dos anuncios').max(20, 'Máximo 20 anuncios').refine((x) => new Set(x).size === x.length, 'Hay anuncios repetidos') });
export const reviewId = z.object({ id });
export const listInput = z.object({ limit: z.number().int().min(1).max(200) });
export const resultInput = z.object({ id, periodo: periodInput });
export const dropPeriodInput = z.object({ id, fecha: z.string().max(10) });
export const linkInput = z.object({ id, anuncio: z.string().trim().max(60).nullable() });
export const geminiKeyInput = z.object({ key: z.string().trim().min(20, 'La clave está incompleta').max(300).nullable() });

export interface Suggestion extends Pick<AdForm, 'producto' | 'perfil_comprador' | 'texto_principal' | 'titulo' | 'boton' | 'keywords' | 'tipo_cliente' | 'objetivo' | 'marca'> { datos_no_verificados: string[] }
export interface Variant { angulo: string; etapa: string; texto_principal: string; titulo: string; boton: string; por_que: string; revision: Tip[]; datos_no_verificados: string[] }
/** Un momento con texto tapado: la imagen y dónde está cada texto. */
export interface Covered { segundo: number; data: string; cajas: { texto: string; caja: Box }[] }
export interface Report { score: Score; reading: Reading | null; voz: Transcript; tapados: Covered[] }
export interface Review extends Report { id: string | null; archivo: string; creado: string; tipo_medio: 'video' | 'imagen'; duracion: number; miniatura: string | null; form: AdForm; periodos: AdPeriod[]; anuncio: string | null; compradores: Buyers | null }
export interface ReviewRow { id: string; archivo: string; creado: string; tipo_medio: 'video' | 'imagen'; score: number; parcial: boolean; producto: string; miniatura: string | null; aspecto: string; etapa: string | null; fatiga: string }
export interface ReviewList { /** Falta crear la tabla en la base: se puede analizar, pero no guardar. */ guardar: boolean; clave: boolean; filas: ReviewRow[]; total: number; calibracion: string[]; anuncios: string[] }
export type Comparison = Portfolio;
