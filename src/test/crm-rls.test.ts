import { describe, expect, it } from 'vitest';
const token = process.env['CRM_TEST_ACCESS_TOKEN'];
const url = process.env['VITE_SUPABASE_URL'];
const key = process.env['VITE_SUPABASE_PUBLISHABLE_KEY'];
const userId = process.env['CRM_TEST_USER_ID'];
async function query(path: string, method = 'GET', body?: Record<string, unknown>) {
 if (!token || !url || !key) throw new Error('Authenticated CRM integration test configuration missing');
 return fetch(`${url}/rest/v1/${path}`, { method, headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
describe.skipIf(!token)('CRM advisor RLS', () => {
 it('allows the advisor to read only the 14 conversations on their assigned example line', async () => {
  const response = await query('conversations?select=id,line_id');
  expect(response.status).toBe(200);
  const rows = await response.json() as { id: string; line_id: string }[];
  expect(rows).toHaveLength(14);
  expect(rows.every(r => r.line_id === '00000000-0000-4000-8000-000000000101')).toBe(true);
 });
 it('does not expose any conversations from the Daniela line', async () => {
  const response = await query('conversations?select=id&line_id=eq.00000000-0000-4000-8000-000000000102');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([]);
 });
 it('does not allow an advisor to promote themself to admin', async () => {
  const response = await query(`user_roles?user_id=eq.${userId}`, 'PATCH', { role: 'admin' });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([]);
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
