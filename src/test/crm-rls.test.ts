import { beforeAll, describe, expect, it } from 'vitest';
// Cuenta temporal con rol Asesor y solo la línea de Daniel. Ver README, "Pruebas de permisos".
const username = process.env['CRM_TEST_USERNAME'];
const password = process.env['CRM_TEST_PASSWORD'];
const url = process.env['VITE_SUPABASE_URL'];
const key = process.env['VITE_SUPABASE_PUBLISHABLE_KEY'];
let token = '';
let userId = '';
async function query(path: string, method = 'GET', body?: Record<string, unknown>) {
 return fetch(`${url}/rest/v1/${path}`, { method, headers: { apikey: key ?? '', Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
describe.skipIf(!username || !password)('CRM advisor RLS', () => {
 beforeAll(async () => {
  if (!url || !key) throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY');
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${username}@alvagara.local`, password }) });
  if (!response.ok) throw new Error('La cuenta de prueba no pudo iniciar sesión');
  const session = await response.json() as { access_token: string; user: { id: string } };
  token = session.access_token;
  userId = session.user.id;
 });
 it('allows the advisor to read only conversations on their assigned line', async () => {
  const response = await query('conversations?select=id,line_id');
  expect(response.status).toBe(200);
  const rows = await response.json() as { id: string; line_id: string }[];
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every(r => r.line_id === '00000000-0000-4000-8000-000000000101')).toBe(true);
 });
 it('does not expose any conversations from the Daniela line', async () => {
  const response = await query('conversations?select=id&line_id=eq.00000000-0000-4000-8000-000000000102');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([]);
 });
 it('does not allow an advisor to promote themself to admin', async () => {
  const response = await query(`user_roles?user_id=eq.${userId}`, 'PATCH', { role: 'admin' });
  // Según los permisos de la tabla, la base rechaza la petición o no cambia ninguna fila.
  if (response.status !== 403) expect(await response.json()).toEqual([]);
  const readback = await query(`user_roles?select=role&user_id=eq.${userId}`);
  expect(await readback.json()).toEqual([{ role: 'advisor' }]);
 });
 it('does not expose stored AI key references to the browser', async () => {
  const response = await query('ai_training_profiles?select=api_key_secret_ref');
  expect(response.status).toBe(403);
 });
 it('does not allow the advisor to change the global send kill switch', async () => {
  const response = await query('org_settings?org_id=eq.00000000-0000-4000-8000-000000000001', 'PATCH', { global_send_kill_switch: true });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([]);
 });
});
