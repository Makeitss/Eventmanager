// Server-only helpers for the WhatsApp bridge. Never import from components.
export type BridgeStatus = 'pending_qr' | 'connecting' | 'online' | 'offline' | 'logged_out' | 'banned';

/** El puente contestó que no. Estado 0: falta configurarlo. */
export class BridgeError extends Error {
  constructor(public status: number) { super(status ? `BRIDGE_${status}` : 'BRIDGE_NOT_CONFIGURED'); }
}

export function bridgeConfigured() {
  return Boolean(process.env['BRIDGE_URL'] && process.env['BRIDGE_API_KEY']);
}

export async function bridgeFetch<T>(path: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown, timeoutMs = 10_000): Promise<T> {
  const base = (process.env['BRIDGE_URL'] ?? '').replace(/\/$/, '');
  const key = process.env['BRIDGE_API_KEY'] ?? '';
  if (!base || !key) throw new BridgeError(0);
  const init: RequestInit = { method, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs) };
  if (body !== undefined) init.body = JSON.stringify(body);
  const r = await fetch(`${base}${path}`, init);
  if (!r.ok) { console.error(`Bridge request failed [${r.status}] ${path}`); throw new BridgeError(r.status); }
  return (await r.json()) as T;
}

/** Verifies X-Signature = sha256=HMAC(secret, timestamp + "." + rawBody) with a 5 minute window. */
export async function verifyBridgeSignature(raw: string, ts: string | null, sig: string | null, secret: string, now = Date.now()) {
  if (!ts || !sig || !secret || !/^\d+$/.test(ts)) return false;
  if (Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ts}.${raw}`)));
  const expected = 'sha256=' + Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

/** Bridge line id for a CRM line: explicit session id, else the advisor's first name. */
export function bridgeLineId(line: { bridge_session_id: string | null; display_name: string | null }) {
  return line.bridge_session_id ?? (line.display_name ?? '').split(/[\s·]+/)[0]?.toLowerCase().normalize('NFD').replace(/[^a-z0-9_-]/g, '') ?? '';
}

/** Un código que ninguna otra línea use: «daniel», luego «daniel-2»… (el puente acepta hasta 32 caracteres). */
export function freeBridgeId(name: string, taken: string[]) {
  const base = (bridgeLineId({ bridge_session_id: null, display_name: name }) || 'linea').slice(0, 28);
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

/** Crea la línea en el servidor del puente (repetirlo no cambia nada). Devuelve el problema, o null si quedó lista. */
export async function registerBridgeLine(id: string, name: string): Promise<string | null> {
  try { await bridgeFetch(`/lines/${id}`, 'PUT', { name: name.slice(0, 60) }); return null; }
  catch (e) {
    const status = e instanceof BridgeError ? e.status : -1;
    if (status === 0) return 'El puente no está configurado: la línea se creará en el servidor cuando lo esté.';
    if (status === 401 || status === 403) return 'La clave del puente no coincide: la línea no se creó en el servidor.';
    if (status === 404) return 'El servidor del puente tiene una versión anterior: actualízalo a la 0.5.0 para crear líneas desde aquí.';
    if (status === 409) return 'El servidor del puente llegó a su máximo de líneas (MAX_LINES).';
    return 'El puente no respondió: la línea no se creó en el servidor.';
  }
}
