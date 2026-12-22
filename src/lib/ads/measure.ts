// Lo que se mide del archivo en el navegador, sin subirlo: luz, temblor, cambios de imagen, huella para comparar y audio.
// Reemplaza a OpenCV y FFmpeg de Andromeda. Los umbrales son los mismos.
import type { Measured } from './types';

const HASH = 12, SHAKE = 0.003, MOVING = 0.002, CUT = 0.05, MOTION_SIDE = 320, FRAME_SIDE = 768, MAX_MOTION = 60, AUDIO_RATE = 16_000;
export const MAX_AUDIO = 120, MAX_SECONDS = 300, MAX_VIDEO = 100 * 1024 * 1024, MAX_IMAGE = 30 * 1024 * 1024;
export interface Gray { w: number; h: number; d: Float32Array }

// ---------- Cuentas sobre una imagen (sin navegador: se pueden probar) ----------
export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Gray { const d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = Math.round(0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!); return { w, h, d }; }
/** Exposición, zonas quemadas o negras, y contraste. */
export function lighting({ d }: Gray) {
  let sum = 0, sq = 0, clipped = 0; for (const v of d) { sum += v; sq += v * v; if (v <= 10 || v >= 245) clipped++; }
  const n = d.length, mean = sum / n / 255, std = Math.sqrt(Math.max(0, sq / n / 65025 - mean * mean));
  return 0.5 * (1 - Math.min(1, Math.abs(mean - 0.5) / 0.4)) + 0.25 * (1 - Math.min(1, clipped / n / 0.3)) + 0.25 * Math.min(1, std / 0.18);
}
export function difference(a: Gray, b: Gray) { let s = 0; for (let i = 0; i < a.d.length; i++) s += Math.abs(a.d[i]! - b.d[i]!); return s / a.d.length; }
/** Promedia un recorte en una cuadrícula de 13 x 12. */
function thumb(g: Gray, x0: number, y0: number, w: number, h: number) {
  const out = new Float32Array((HASH + 1) * HASH);
  for (let r = 0; r < HASH; r++) for (let c = 0; c <= HASH; c++) {
    const xa = x0 + (c * w) / (HASH + 1), xb = x0 + ((c + 1) * w) / (HASH + 1), ya = y0 + (r * h) / HASH, yb = y0 + ((r + 1) * h) / HASH; let s = 0, t = 0;
    for (let y = Math.floor(ya); y < yb; y++) for (let x = Math.floor(xa); x < xb; x++) { const k = (Math.min(xb, x + 1) - Math.max(xa, x)) * (Math.min(yb, y + 1) - Math.max(ya, y)); s += k * g.d[Math.min(g.h - 1, y) * g.w + Math.min(g.w - 1, x)]!; t += k; }
    out[r * (HASH + 1) + c] = s / t;
  }
  return out;
}
function bits(t: Float32Array) { let out = '', n = 0; for (let r = 0; r < HASH; r++) for (let c = 0; c < HASH; c++) { n = (n << 1) | Number(t[r * (HASH + 1) + c + 1]! > t[r * (HASH + 1) + c]!); if ((c & 3) === 3) { out += n.toString(16); n = 0; } } return out; }
/** Cinco huellas por imagen: completa y cuatro recortes centrales, para reconocer un zoom u otro formato. `flat`: casi lisa, no sirve para comparar. */
export function fingerprint(g: Gray) {
  const whole = thumb(g, 0, 0, g.w, g.h); let texture = 0; for (let r = 0; r < HASH; r++) for (let c = 0; c < HASH; c++) texture += Math.abs(whole[r * (HASH + 1) + c + 1]! - whole[r * (HASH + 1) + c]!);
  const short = Math.min(g.w, g.h); return { flat: texture / (HASH * HASH) < 4, hashes: [bits(whole), ...[1, 0.8, 0.64, 0.51].map((k) => { const s = Math.max(HASH + 1, Math.floor(short * k)); return bits(thumb(g, Math.floor((g.w - s) / 2), Math.floor((g.h - s) / 2), s, s)); })] };
}

const half = (g: Gray): Gray => { const w = g.w >> 1, h = g.h >> 1, d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2 * y * g.w + 2 * x; d[y * w + x] = (g.d[i]! + g.d[i + 1]! + g.d[i + g.w]! + g.d[i + g.w + 1]!) / 4; } return { w, h, d }; };
const at = (g: Gray, x: number, y: number) => { const xi = Math.max(0, Math.min(g.w - 2, Math.floor(x))), yi = Math.max(0, Math.min(g.h - 2, Math.floor(y))), fx = Math.max(0, Math.min(1, x - xi)), fy = Math.max(0, Math.min(1, y - yi)), i = yi * g.w + xi; return (g.d[i]! * (1 - fx) + g.d[i + 1]! * fx) * (1 - fy) + (g.d[i + g.w]! * (1 - fx) + g.d[i + g.w + 1]! * fx) * fy; };
/** Sigue un punto de una imagen a la siguiente (Lucas-Kanade por niveles). null si no tiene textura o se pierde. */
function track(a: Gray[], b: Gray[], px: number, py: number): [number, number] | null {
  let dx = 0, dy = 0; const R = 7;
  for (let l = a.length - 1; l >= 0; l--) {
    const A = a[l]!, B = b[l]!, x = px / 2 ** l, y = py / 2 ** l; dx *= 2; dy *= 2; let xx = 0, xy = 0, yy = 0; const gx: number[] = [], gy: number[] = [], v: number[] = [];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const p = (at(A, x + i + 1, y + j) - at(A, x + i - 1, y + j)) / 2, q = (at(A, x + i, y + j + 1) - at(A, x + i, y + j - 1)) / 2; gx.push(p); gy.push(q); v.push(at(A, x + i, y + j)); xx += p * p; xy += p * q; yy += q * q; }
    const det = xx * yy - xy * xy, weakest = (xx + yy - Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2 / v.length; if (weakest < 4) { if (l) continue; return null; }
    for (let it = 0; it < 12; it++) { let ex = 0, ey = 0, n = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, n++) { const e = v[n]! - at(B, x + i + dx, y + j + dy); ex += e * gx[n]!; ey += e * gy[n]!; } const ux = (yy * ex - xy * ey) / det, uy = (xx * ey - xy * ex) / det; dx += ux; dy += uy; if (Math.hypot(ux, uy) < 0.01) break; }
    if (!Number.isFinite(dx + dy) || Math.hypot(dx, dy) > Math.max(A.w, A.h) / 3) return null;
  }
  return [dx, dy];
}
const median = (xs: number[]) => { const s = [...xs].sort((p, q) => p - q), k = s.length >> 1; return s.length % 2 ? s[k]! : (s[k - 1]! + s[k]!) / 2; };
/** Movimiento de la cámara entre dos imágenes: [dx, dy, giro] en partes de la diagonal. La mediana ignora lo que se mueve dentro de la escena. */
export function cameraShift(first: Gray, second: Gray): [number, number, number] | null {
  const a = [first], b = [second]; while (Math.min(a.at(-1)!.w, a.at(-1)!.h) >= 64 && a.length < 4) { a.push(half(a.at(-1)!)); b.push(half(b.at(-1)!)); }
  const moves: [number, number, number, number][] = []; const cx = first.w / 2, cy = first.h / 2;
  for (let r = 1; r <= 9; r++) for (let c = 1; c <= 9; c++) { const x = (c * first.w) / 10, y = (r * first.h) / 10, m = track(a, b, x, y); if (m) moves.push([x - cx, y - cy, ...m]); }
  if (moves.length < 8) return null;
  // El giro sale de comparar pares de puntos lejanos; después se descuenta para hallar el desplazamiento.
  const turns: number[] = []; for (let i = 0; i < moves.length; i++) for (let j = i + 1; j < moves.length; j++) { const p = moves[i]!, q = moves[j]!, ux = q[0] - p[0], uy = q[1] - p[1], d2 = ux * ux + uy * uy; if (d2 > (first.w * first.w) / 9) turns.push((ux * (q[3] - p[3]) - uy * (q[2] - p[2])) / d2); }
  const turn = turns.length ? median(turns) : 0, diagonal = Math.hypot(first.w, first.h);
  return [median(moves.map((m) => m[2] + turn * m[1])) / diagonal, median(moves.map((m) => m[3] - turn * m[0])) / diagonal, turn / 2];
}
const size = (s: readonly number[]) => Math.hypot(s[0]!, s[1]!) + Math.abs(s[2]!);
/** Tres imágenes seguidas con su hora real. El temblor es cuánto cambia el movimiento, no cuánto se mueve: un paneo parejo da casi cero. */
export function shakeOf(frames: { t: number; g: Gray }[]): { moving: number; shake: number } | null {
  const [a, b, c] = frames; if (!a || !b || !c) return null; const d1 = b.t - a.t, d2 = c.t - b.t; if (d1 <= 0 || d2 <= 0 || d1 > 0.2 || d2 > 0.2) return null;
  const s1 = cameraShift(a.g, b.g), s2 = s1 && cameraShift(b.g, c.g); if (!s1 || !s2 || Math.max(size(s1), size(s2)) > CUT) return null; // Un salto así es un corte de escena.
  const change = s1.map((v, i) => s2[i]! / d2 - v / d1); return { moving: (size(s1) / d1 + size(s2) / d2) / 60, shake: size(change) / ((d1 + d2) / 2) / 900 };
}

// ---------- Navegador ----------
export interface Frame { segundo: number; /** JPEG en base64, sin encabezado. */ data: string }
export interface Capture { medido: Measured; frames: Frame[]; audio: string | null }
export class MediaError extends Error {}
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const fit = (w: number, h: number, side: number): [number, number] => { const k = Math.min(1, side / Math.max(w, h)); return [w * k, h * k]; };
type Source = HTMLVideoElement | ImageBitmap; const dims = (s: Source): [number, number] => ('videoWidth' in s ? [s.videoWidth, s.videoHeight] : [s.width, s.height]);
function grayOf(s: Source, side: number) { const c = canvas(...fit(...dims(s), side)), x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(s, 0, 0, c.width, c.height); return toGray(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); }
function jpeg(s: Source, side = FRAME_SIDE, quality = 0.8) { const c = canvas(...fit(...dims(s), side)), x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(s, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', quality).split(',')[1]!; }
export const isImage = (f: File) => /\.(?:jpe?g|png|webp)$/i.test(f.name) || /^image\//.test(f.type);
/** Lo que no se puede analizar, antes de intentarlo. */
export function fileProblem(f: File) {
  if (!isImage(f) && !/\.(?:mp4|mov|webm|m4v)$/i.test(f.name) && !/^video\//.test(f.type)) return 'Sube un video MP4, MOV o WebM, o una imagen JPG, PNG o WebP.';
  return f.size > (isImage(f) ? MAX_IMAGE : MAX_VIDEO) ? `El archivo pesa demasiado: máximo ${isImage(f) ? '30 MB para imágenes' : '100 MB para videos'}.` : f.size ? '' : 'El archivo está vacío.';
}
const wait = (el: HTMLElement, ok: string, ms: number) => new Promise<void>((yes, no) => { const end = (e?: Error) => { clearTimeout(t); el.removeEventListener(ok, good); el.removeEventListener('error', bad); if (e) no(e); else yes(); }; const good = () => end(), bad = () => end(new MediaError('Este navegador no pudo abrir el video. Expórtalo en MP4 (H.264) e intenta de nuevo.')); const t = setTimeout(() => end(new MediaError('El video tardó demasiado en abrir. Intenta de nuevo o expórtalo en MP4 (H.264).')), ms); el.addEventListener(ok, good); el.addEventListener('error', bad); });
async function open(file: File) {
  const url = URL.createObjectURL(file), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; const close = () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); };
  try { const ready = wait(v, 'loadeddata', 30_000); v.src = url; await ready; if (!Number.isFinite(v.duration)) { const seeked = wait(v, 'seeked', 15_000); v.currentTime = 1e7; await seeked; } if (!v.videoWidth || !Number.isFinite(v.duration)) throw new MediaError('El archivo no tiene imagen de video.'); return { v, close }; } catch (e) { close(); throw e; }
}
/** Va a un momento y devuelve la hora real de la imagen que quedó, o null si el navegador no la dice. */
async function seek(v: HTMLVideoElement, t: number): Promise<number | null> {
  const goal = Math.min(Math.max(0, t), Math.max(0, v.duration - 0.05)); if (Math.abs(v.currentTime - goal) < 1e-4 && goal === 0) return 0;
  const shown = 'requestVideoFrameCallback' in v ? new Promise<number | null>((ok) => { const stop = setTimeout(() => ok(null), 400); v.requestVideoFrameCallback((_, m) => { clearTimeout(stop); ok(m.mediaTime); }); }) : null; const done = wait(v, 'seeked', 15_000); v.currentTime = goal; await done; return shown;
}
/** Los momentos que ve la IA: los tres primeros segundos y el resto repartido. */
export const frameTimes = (d: number, count = 12) => { const hook = [0, 1, 2].filter((t) => t < d), rest = d > 3 ? Math.min(count - hook.length, Math.max(1, Math.floor(d - 3))) : 0; return [...hook, ...Array.from({ length: rest }, (_, i) => Math.round((3 + ((d - 3) * (i + 0.5)) / rest) * 10) / 10)]; };

async function soundOf(file: File, duration: number): Promise<Pick<Measured, 'tiene_audio' | 'sonido'> & { audio: string | null }> {
  const bytes = await file.arrayBuffer(); let pcm: Float32Array;
  // El buscador de pistas distingue un video mudo de uno con un audio que el navegador no sabe leer.
  const head = new Uint8Array(bytes.slice(0)); const has = (mark: string) => { const m = [...mark].map((c) => c.charCodeAt(0)); for (let i = head.indexOf(m[0]!); i >= 0; i = head.indexOf(m[0]!, i + 1)) if (m.every((x, k) => head[i + k] === x)) return true; return false; };
  try { pcm = (await new OfflineAudioContext(1, 1, AUDIO_RATE).decodeAudioData(bytes)).getChannelData(0); } catch { return { tiene_audio: ['soun', 'A_OPUS', 'A_VORBIS', 'A_AAC'].some(has) ? null : false, sonido: [], audio: null }; }
  const window = AUDIO_RATE / 2, sonido: boolean[] = []; for (let i = 0; i + window <= pcm.length && i < duration * AUDIO_RATE; i += window) { let s = 0; for (let k = 0; k < window; k++) s += pcm[i + k]! ** 2; sonido.push(10 * Math.log10(s / window + 1e-12) > -45); }
  if (!sonido.some(Boolean)) return { tiene_audio: true, sonido, audio: null }; // Pista en silencio: no hay nada que transcribir.
  const n = Math.min(pcm.length, MAX_AUDIO * AUDIO_RATE), wav = new DataView(new ArrayBuffer(44 + n * 2)); const text = (o: number, s: string) => [...s].forEach((c, i) => wav.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); wav.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, AUDIO_RATE, true); wav.setUint32(28, AUDIO_RATE * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); text(36, 'data'); wav.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i]!)) * 32767, true);
  const raw = new Uint8Array(wav.buffer); let bin = ''; for (let i = 0; i < raw.length; i += 32768) bin += String.fromCharCode(...raw.subarray(i, i + 32768)); return { tiene_audio: true, sonido, audio: btoa(bin) };
}

/** Un vistazo rápido para sugerir los campos del formulario. */
export async function glimpse(file: File): Promise<Frame[]> {
  if (isImage(file)) { const img = await createImageBitmap(file).catch(() => { throw new MediaError('No se pudo abrir la imagen. Guárdala como JPG o PNG e intenta de nuevo.'); }); const data = jpeg(img); img.close(); return [{ segundo: 0, data }]; }
  const { v, close } = await open(file); // La marca y la oferta suelen salir entre el segundo 1 y el 3, no en la primera imagen.
  try { const out: Frame[] = []; for (const t of [...new Set([0, 1.5, 3, v.duration * 0.6].filter((x) => x < v.duration).map((x) => Math.round(x * 10) / 10))]) { await seek(v, t); out.push({ segundo: t, data: jpeg(v) }); } return out; } finally { close(); }
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** Mide el archivo. `tell` recibe de 0 a 1. */
export async function capture(file: File, tell: (done: number) => void): Promise<Capture> {
  const base = { nombre: file.name.slice(0, 200) };
  if (isImage(file)) {
    const img = await createImageBitmap(file).catch(() => { throw new MediaError('No se pudo abrir la imagen. Guárdala como JPG o PNG e intenta de nuevo.'); }); const g = grayOf(img, 640), f = fingerprint(g); const frame = { segundo: 0, data: jpeg(img, 1024) }; const resolucion: [number, number] = [img.width, img.height]; img.close(); tell(1);
    return { frames: [frame], audio: null, medido: { ...base, tipo_medio: 'imagen', resolucion, duracion_segundos: 0, bitrate_kbps: null, calidad_iluminacion: r3(lighting(g)), estabilidad_camara: null, camara: null, cambios_visuales: [], huella: { hashes: [f.hashes], baja_textura: f.flat }, tiene_audio: null, sonido: [] } };
  }
  const { v, close } = await open(file);
  try {
    const d = v.duration; if (d > MAX_SECONDS) throw new MediaError(`El video dura ${Math.round(d)} s; el máximo es ${MAX_SECONDS / 60} minutos.`);
    const sound = soundOf(file, d), moments = Math.max(1, Math.ceil(d)), every = Math.ceil(moments / MAX_MOTION), stamp = Math.max(1, Math.ceil(moments / 8)); const light: number[] = [], prints: ReturnType<typeof fingerprint>[] = [], changes: Measured['cambios_visuales'] = [], shakes: { t: number; moving: number; shake: number }[] = []; let last: Gray | null = null;
    for (let i = 0; i < moments; i++) {
      const t = await seek(v, i), g = grayOf(v, 640); light.push(lighting(g)); if (last) changes.push({ segundo: i, diferencia: Math.round(difference(last, g) * 100) / 100 }); last = g; if (i % stamp === 0) prints.push(fingerprint(g));
      if (t !== null && i % every === 0) { const three = [{ t, g: grayOf(v, MOTION_SIDE) }]; for (let k = 1; k < 8 && three.length < 3 && i + k / 30 < d - 0.05; k++) { const x = await seek(v, t + k / 30 + 0.004); if (x === null) break; if (x > three.at(-1)!.t + 1e-4) three.push({ t: x, g: grayOf(v, MOTION_SIDE) }); } const s = shakeOf(three); if (s) shakes.push({ t: i, ...s }); }
      tell((0.8 * (i + 1)) / moments);
    }
    const frames: Frame[] = []; for (const t of frameTimes(d)) { await seek(v, t); frames.push({ segundo: t, data: jpeg(v) }); } tell(0.9);
    const { audio, ...heard } = await sound; tell(1); const shaky = shakes.filter((s) => s.shake > SHAKE), good = prints.filter((p) => !p.flat);
    return { frames, audio, medido: {
      ...base, ...heard, tipo_medio: 'video', resolucion: [v.videoWidth, v.videoHeight], duracion_segundos: r3(d), bitrate_kbps: Math.round((file.size * 8) / d / 1000), calidad_iluminacion: r3(light.reduce((a, b) => a + b, 0) / light.length), estabilidad_camara: shakes.length ? r3(Math.max(0, 1 - shaky.length / shakes.length / 0.5)) : null,
      camara: shakes.length ? { momentos: shakes.length, momentos_en_movimiento: shakes.filter((s) => s.moving > MOVING).length, momentos_con_temblor: shaky.length, segundos_con_temblor: shaky.map((s) => s.t) } : null, cambios_visuales: changes, huella: { hashes: (good.length ? good : prints).map((p) => p.hashes), baja_textura: !good.length },
    } };
  } finally { close(); }
}
/** Imagen pequeña para el historial y para ver qué tapa Meta. */
export async function shrink(frames: Frame[], times: number[]): Promise<Frame[]> {
  const out: Frame[] = []; for (const t of times) { const f = frames.find((x) => x.segundo === t); if (!f) continue; const img = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${f.data}`)).blob()); out.push({ segundo: t, data: jpeg(img, 480, 0.6) }); img.close(); } return out;
}
