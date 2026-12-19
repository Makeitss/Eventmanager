// Ajustes, pausa de Respi por línea y derechos sobre los datos personales. Solo servidor.
import type { z } from 'zod';
import type { Json } from '@/integrations/supabase/types';
import { actor, audit, CommerceError, type Session } from './commerce.server';
import type { consentInput, SettingsInput } from './admin';
import { adminOnly } from './reports.server';

type Client = Session['admin'];
function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}
const object = (value: Json | undefined) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

// ---------- Pausa de Respi por línea ----------
/** Líneas donde Respi no redacta ni envía solo. Viven en org_settings.ai: la tabla de líneas no tiene esa columna. */
export async function pausedLines(db: Client, org: string): Promise<string[]> {
  const r = await db.from('org_settings').select('ai').eq('org_id', org).maybeSingle();
  check(r.error);
  const ids = object(r.data?.ai)['paused_lines'];
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
}

export async function pauseLine(s: Session, lineId: string, paused: boolean) {
  const { org, manager } = await actor(s);
  if (!manager) throw new CommerceError('Solo un administrador o supervisor puede cambiar esto.');
  const line = await s.mine.from('whatsapp_lines').select('id').eq('id', lineId).eq('org_id', org).maybeSingle();
  check(line.error);
  if (!line.data) throw new CommerceError('La línea no existe.');
  const r = await s.admin.from('org_settings').select('ai').eq('org_id', org).single();
  check(r.error);
  const others = (await pausedLines(s.admin, org)).filter((x) => x !== lineId);
  check((await s.admin.from('org_settings').update({ ai: { ...object(r.data!.ai), paused_lines: paused ? [...others, lineId] : others } }).eq('org_id', org)).error);
  // Lo que ya tenía contador en esa línea deja de enviarse solo; el borrador sigue ahí para el asesor.
  if (paused) check((await s.admin.from('ai_drafts').update({ scheduled_send_at: '9999-12-31T00:00:00Z' }).eq('line_id', lineId).eq('status', 'pending')).error);
  await audit(s, org, paused ? 'ai_line_paused' : 'ai_line_resumed', 'whatsapp_lines', lineId, {});
  return null;
}

// ---------- Ajustes ----------
export async function saveSettings(s: Session, input: SettingsInput) {
  const org = await adminOnly(s);
  const r = await s.admin.from('org_settings').select('alerts').eq('org_id', org).single();
  check(r.error);
  check((await s.admin.from('org_settings').update({
    business_hours: { start: input.start, end: input.end, days: input.days }, sla_minutes: input.sla, cold_after_hours: input.cold, retention_days: input.retentionDays,
    alerts: { ...object(r.data!.alerts), wait_minutes: input.waitMinutes, repeat_minutes: input.repeatMinutes },
  }).eq('org_id', org)).error);
  await audit(s, org, 'settings_saved', 'org_settings', org, { ...input });
  return null;
}

// ---------- Datos personales (Ley 1581) ----------
async function liveContact(s: Session, id: string) {
  const r = await s.mine.from('contacts').select('id').eq('id', id).is('deleted_at', null).maybeSingle();
  check(r.error);
  if (!r.data) throw new CommerceError('Este cliente ya no está disponible.');
}

export async function setConsent(s: Session, input: z.infer<typeof consentInput>) {
  const { org, manager } = await actor(s);
  if (!manager) throw new CommerceError('Solo un administrador o supervisor puede registrar la autorización.');
  await liveContact(s, input.contactId);
  const now = new Date().toISOString(); const revoked = input.status === 'revoked';
  check((await s.admin.from('contacts').update({ consent_status: input.status, consent_at: now, consent_source: input.source, updated_at: now, ...(revoked ? { do_not_contact: true } : {}) }).eq('id', input.contactId)).error);
  if (revoked) check((await s.admin.from('data_requests').insert({ contact_id: input.contactId, kind: 'revoke_consent', status: 'closed', closed_at: now })).error);
  await audit(s, org, `consent_${input.status}`, 'contacts', input.contactId, {});
  return null;
}

/** Borra todo lo que identifica a la persona. La ficha se vacía al final: si algo falla a mitad, se puede repetir. */
async function erase(db: Client, contactId: string) {
  const chats = await db.from('conversations').select('id').eq('contact_id', contactId);
  check(chats.error);
  const ids = (chats.data ?? []).map((c) => c.id);
  if (ids.length) {
    check((await db.from('outbound_queue').delete().in('conversation_id', ids)).error);
    check((await db.from('ai_examples').delete().in('source_conversation_id', ids)).error);
    check((await db.from('conversations').delete().in('id', ids)).error); // Se lleva mensajes, borradores, notas, seguimientos e historial.
  }
  check((await db.from('tasks').delete().eq('contact_id', contactId)).error);
  check((await db.from('notes').delete().eq('contact_id', contactId)).error);
  const now = new Date().toISOString();
  check((await db.from('contacts').update({ phone: null, wa_ids: [], saved_name: null, push_name: null, detected_name: null, title: null, email: null, cities: [], tags: [], custom_fields: {}, consent_source: null, do_not_contact: true, deleted_at: now, updated_at: now }).eq('id', contactId)).error);
}

export async function eraseContact(s: Session, contactId: string) {
  const org = await adminOnly(s);
  await liveContact(s, contactId);
  await erase(s.admin, contactId);
  const request = await s.admin.from('data_requests').insert({ contact_id: contactId, kind: 'delete', status: 'closed', closed_at: new Date().toISOString() });
  if (request.error) console.error(`[privacidad] No se registró la solicitud: ${request.error.message}`); // Ya se borró: no es un fallo para el usuario.
  await audit(s, org, 'contact_erased', 'contacts', contactId, {});
  return null;
}

// ---------- Conservación ----------
const BATCH = 25;
/** Clientes cuyo chat más reciente ya venció. Uno que volvió a escribir se conserva completo. */
async function expired(s: Session, org: string) {
  const r = await s.admin.from('org_settings').select('retention_days').eq('org_id', org).single();
  check(r.error);
  const days = r.data!.retention_days ?? 730;
  const limit = new Date(Date.now() - days * 86_400_000).toISOString();
  const old = await s.admin.from('conversations').select('contact_id').eq('org_id', org).lt('last_t', limit).order('last_t').limit(1000);
  check(old.error);
  const ids = [...new Set((old.data ?? []).map((c) => c.contact_id))];
  const active = new Set<string>();
  for (let i = 0; i < ids.length; i += 80) {
    const recent = await s.admin.from('conversations').select('contact_id').in('contact_id', ids.slice(i, i + 80)).gte('last_t', limit);
    check(recent.error);
    for (const c of recent.data ?? []) active.add(c.contact_id);
  }
  return { days, ids: ids.filter((x) => !active.has(x)) };
}
export async function retention(s: Session) {
  const { days, ids } = await expired(s, await adminOnly(s));
  return { days, count: ids.length };
}
export async function purge(s: Session) {
  const org = await adminOnly(s);
  const { days, ids } = await expired(s, org);
  const batch = ids.slice(0, BATCH);
  for (const id of batch) await erase(s.admin, id);
  if (batch.length) await audit(s, org, 'retention_purge', 'contacts', org, { deleted: batch.length, days });
  return { deleted: batch.length, left: ids.length - batch.length };
}

// ---------- Borrar caché: empezar de cero con los clientes ----------
const RESET_BATCH = 40;
async function countContacts(db: Client, org: string) {
  const r = await db.from('contacts').select('id', { count: 'exact', head: true }).eq('org_id', org);
  check(r.error);
  return r.count ?? 0;
}
export async function customersToReset(s: Session) {
  return { count: await countContacts(s.admin, await adminOnly(s)) };
}
/**
 * Borra por tandas a TODOS los clientes de la organización con lo que cuelga de ellos: chats, mensajes, borradores, análisis, notas,
 * seguimientos, historial, avisos y lo que Respi aprendió de esos chats. No toca inventario, entrenamiento, equipo, líneas,
 * ajustes, claves ni el registro de actividad. Si se corta, se puede repetir. No borra nada del WhatsApp del teléfono.
 */
export async function resetCustomers(s: Session, first: boolean) {
  const org = await adminOnly(s); const db = s.admin;
  // Queda registrado quién lo pidió antes de borrar lo primero.
  if (first) await audit(s, org, 'customers_reset', 'contacts', org, { customers: await countContacts(db, org) });
  const batch = await db.from('contacts').select('id').eq('org_id', org).order('id').limit(RESET_BATCH);
  check(batch.error);
  const ids = (batch.data ?? []).map((c) => c.id);
  if (ids.length) {
    const chats = await db.from('conversations').select('id').eq('org_id', org).in('contact_id', ids).limit(200);
    check(chats.error);
    const open = (chats.data ?? []).map((c) => c.id);
    if (open.length) {
      for (let i = 0; i < open.length; i += 80) {
        const part = open.slice(i, i + 80);
        check((await db.from('outbound_queue').delete().in('conversation_id', part)).error);
        check((await db.from('ai_examples').delete().in('source_conversation_id', part)).error);
        check((await db.from('conversations').delete().in('id', part)).error); // Se lleva mensajes, borradores, análisis, notas, seguimientos, historial y avisos.
      }
    }
    check((await db.from('tasks').delete().in('contact_id', ids)).error);
    check((await db.from('notes').delete().in('contact_id', ids)).error);
    check((await db.from('data_requests').delete().in('contact_id', ids)).error);
    const gone = await db.from('contacts').delete().in('id', ids);
    // 23503: uno escribió mientras se borraba y ya tiene un chat nuevo. La siguiente tanda se lo lleva.
    if (gone.error && gone.error.code !== '23503') check(gone.error);
  } else {
    const lines = await db.from('whatsapp_lines').select('id').eq('org_id', org);
    check(lines.error);
    const lineIds = (lines.data ?? []).map((l) => l.id);
    if (lineIds.length) check((await db.from('directory_entries').delete().in('line_id', lineIds)).error);
    check((await db.from('alert_events').delete().eq('org_id', org)).error);
  }
  return { left: ids.length ? await countContacts(db, org) : 0, done: !ids.length };
}
