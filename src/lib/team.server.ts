// Gestión de cuentas. Solo servidor: usa la clave de servicio, que se salta la RLS,
// por eso cada operación empieza comprobando quién la pide.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';
import type { LineInput, MemberInput, MemberUpdate, TeamData } from './team';
import { bridgeLineId, freeBridgeId, registerBridgeLine, removeBridgeLine } from './bridge.server';

type Client = SupabaseClient<Database>;
export interface Actor {
  id: string;
  org: string;
}
/** Error con un mensaje que se puede mostrar al usuario. */
export class TeamError extends Error {}

const USERNAME_DOMAIN = '@alvagara.local';
const FOREVER = '876000h';

export async function requireAdmin(supabase: Client, userId: string): Promise<Actor> {
  // current_org() devuelve null si la cuenta está desactivada.
  const [org, admin] = await Promise.all([
    supabase.rpc('current_org'),
    supabase.rpc('has_role', { _user_id: userId, _role: 'admin' }),
  ]);
  if (org.error || admin.error || !org.data || admin.data !== true)
    throw new TeamError('Solo un administrador puede gestionar el equipo.');
  return { id: userId, org: org.data };
}

function check(error: { message: string } | null, message: string) {
  if (!error) return;
  console.error(`[equipo] ${message}: ${error.message}`);
  throw new TeamError(message);
}

/** 60 bits al azar. El prefijo cubre políticas que exigen mayúscula, número y símbolo. */
export function temporaryPassword() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 símbolos, sin l ni o
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => alphabet.charAt(b % 32));
  return `R5-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8).join('')}`;
}

async function audit(admin: Client, actor: Actor, action: string, userId: string, meta: Json = {}) {
  const r = await admin.from('audit_log').insert({ org_id: actor.org, user_id: actor.id, action, entity: 'profiles', entity_id: userId, meta });
  if (r.error) console.error(`[equipo] No se registró la auditoría de ${action}: ${r.error.message}`);
}

export async function listTeam(admin: Client, actor: Actor): Promise<TeamData> {
  const [profiles, lines, accounts] = await Promise.all([
    admin.from('profiles').select('id,full_name,active').eq('org_id', actor.org).order('full_name'),
    admin.from('whatsapp_lines').select('id,display_name,phone,advisor_id').eq('org_id', actor.org).is('deleted_at', null).order('display_name'),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  check(profiles.error ?? lines.error ?? accounts.error, 'No se pudo leer el equipo.');
  const ids = (profiles.data ?? []).map((p) => p.id);
  const [roles, members] = await Promise.all([
    admin.from('user_roles').select('user_id,role').in('user_id', ids),
    admin.from('line_members').select('user_id,line_id').in('user_id', ids),
  ]);
  check(roles.error ?? members.error, 'No se pudo leer el equipo.');
  return {
    lines: (lines.data ?? []).map((l) => ({ id: l.id, name: l.display_name ?? l.phone })),
    members: (profiles.data ?? []).map((p) => {
      const account = accounts.data.users.find((u) => u.id === p.id);
      const own = (roles.data ?? []).filter((r) => r.user_id === p.id).map((r) => r.role);
      const lineIds = new Set((members.data ?? []).filter((m) => m.user_id === p.id).map((m) => m.line_id));
      for (const l of lines.data ?? []) if (l.advisor_id === p.id) lineIds.add(l.id);
      return {
        id: p.id,
        name: p.full_name,
        username: (account?.email ?? '').replace(USERNAME_DOMAIN, ''),
        role: own.includes('admin') ? 'admin' : own.includes('supervisor') ? 'supervisor' : 'advisor',
        lineIds: [...lineIds],
        active: p.active,
        mustChangePassword: account?.app_metadata?.['must_change_password'] === true,
        lastSignInAt: account?.last_sign_in_at ?? null,
        self: p.id === actor.id,
      };
    }),
  };
}

async function checkLines(admin: Client, actor: Actor, lineIds: string[]) {
  if (!lineIds.length) return;
  const r = await admin.from('whatsapp_lines').select('id').eq('org_id', actor.org).is('deleted_at', null).in('id', lineIds);
  check(r.error, 'No se pudieron comprobar las líneas.');
  if (r.data?.length !== new Set(lineIds).size) throw new TeamError('Una de las líneas no existe.');
}

async function setRole(admin: Client, userId: string, role: MemberInput['role']) {
  // Primero se quita el acceso anterior: si algo falla a medias, la cuenta queda con menos permisos, no con más.
  const removed = await admin.from('user_roles').delete().eq('user_id', userId).neq('role', role);
  check(removed.error, 'No se pudo cambiar el rol.');
  const added = await admin.from('user_roles').upsert({ user_id: userId, role }, { onConflict: 'user_id,role' });
  check(added.error, 'No se pudo asignar el rol.');
}

async function setLines(admin: Client, actor: Actor, userId: string, lineIds: string[]) {
  const message = 'No se pudieron asignar las líneas.';
  let removed = admin.from('line_members').delete().eq('user_id', userId);
  let released = admin.from('whatsapp_lines').update({ advisor_id: null }).eq('org_id', actor.org).eq('advisor_id', userId);
  if (lineIds.length) {
    removed = removed.not('line_id', 'in', `(${lineIds.join(',')})`);
    released = released.not('id', 'in', `(${lineIds.join(',')})`);
  }
  check((await removed).error, message);
  check((await released).error, message);
  if (!lineIds.length) return;
  const added = await admin.from('line_members').upsert(lineIds.map((line_id) => ({ line_id, user_id: userId })), { onConflict: 'line_id,user_id' });
  check(added.error, message);
  // Una línea sin titular pasa a ser de esta persona; si ya tiene titular, se respeta.
  const owned = await admin.from('whatsapp_lines').update({ advisor_id: userId }).in('id', lineIds).is('advisor_id', null);
  check(owned.error, message);
}

/** Cuenta de la misma organización y distinta de la propia: así siempre queda al menos un administrador. */
async function requireTarget(admin: Client, actor: Actor, userId: string) {
  if (userId === actor.id) throw new TeamError('No puedes cambiar tu propia cuenta desde aquí.');
  const r = await admin.from('profiles').select('id').eq('id', userId).eq('org_id', actor.org).maybeSingle();
  check(r.error, 'No se pudo leer la cuenta.');
  if (!r.data) throw new TeamError('Esa cuenta no existe en tu equipo.');
}

export async function createMember(admin: Client, actor: Actor, input: MemberInput) {
  await checkLines(admin, actor, input.lineIds);
  const password = temporaryPassword();
  const created = await admin.auth.admin.createUser({
    email: input.username + USERNAME_DOMAIN,
    password,
    email_confirm: true,
    user_metadata: { full_name: input.name, username: input.username },
    app_metadata: { must_change_password: true },
  });
  if (created.error?.code === 'email_exists') throw new TeamError('Ese usuario ya existe. Elige otro.');
  check(created.error, 'No se pudo crear la cuenta.');
  const userId = created.data.user!.id;
  try {
    const profile = await admin.from('profiles').insert({ id: userId, org_id: actor.org, full_name: input.name });
    check(profile.error, 'No se pudo crear el perfil.');
    await setRole(admin, userId, input.role);
    await setLines(admin, actor, userId, input.lineIds);
  } catch (error) {
    // Sin cuentas a medias. Se suelta la línea antes porque advisor_id impide borrar el perfil.
    await admin.from('whatsapp_lines').update({ advisor_id: null }).eq('advisor_id', userId);
    const undone = await admin.auth.admin.deleteUser(userId);
    if (undone.error) console.error(`[equipo] Quedó una cuenta incompleta ${userId}: ${undone.error.message}`);
    throw error;
  }
  await audit(admin, actor, 'member_created', userId, { role: input.role, lines: input.lineIds });
  return password;
}

export async function updateMember(admin: Client, actor: Actor, input: MemberUpdate) {
  await requireTarget(admin, actor, input.userId);
  await checkLines(admin, actor, input.lineIds);
  const profile = () => admin.from('profiles').update({ full_name: input.name, active: input.active }).eq('id', input.userId);
  const ban = () => admin.auth.admin.updateUserById(input.userId, { ban_duration: input.active ? 'none' : FOREVER });
  // Desactivar corta los datos al instante (RLS) y además impide volver a entrar.
  if (!input.active) check((await profile()).error, 'No se pudo desactivar la cuenta.');
  check((await ban()).error, 'No se pudo cambiar el estado de la cuenta.');
  await setRole(admin, input.userId, input.role);
  await setLines(admin, actor, input.userId, input.lineIds);
  if (input.active) check((await profile()).error, 'No se pudo guardar la cuenta.');
  await audit(admin, actor, 'member_updated', input.userId, { role: input.role, lines: input.lineIds, active: input.active });
}

/** Registra una línea real, apagada hasta que el administrador la vincule y active los envíos. */
export async function createLine(admin: Client, actor: Actor, input: LineInput) {
  if (input.advisorId) {
    const owner = await admin.from('profiles').select('id').eq('id', input.advisorId).eq('org_id', actor.org).eq('active', true).maybeSingle();
    check(owner.error, 'No se pudo comprobar el asesor.');
    if (!owner.data) throw new TeamError('El asesor elegido no está disponible.');
  }
  // Cada línea queda con un código propio en el puente, aunque dos asesores se llamen igual.
  const others = await admin.from('whatsapp_lines').select('display_name,bridge_session_id').eq('org_id', actor.org).is('deleted_at', null);
  check(others.error, 'No se pudo crear la línea.');
  const bridgeId = freeBridgeId(input.name, (others.data ?? []).map(bridgeLineId));
  const r = await admin.from('whatsapp_lines').insert({
    org_id: actor.org, phone: input.phone, display_name: input.name, advisor_id: input.advisorId,
    mode: 'bridge', status: 'offline', send_enabled: false, bridge_session_id: bridgeId,
  }).select('id').single();
  if (r.error?.code === '23505') throw new TeamError('Ese número ya está registrado.');
  check(r.error, 'No se pudo crear la línea.');
  const id = r.data!.id;
  const logged = await admin.from('audit_log').insert({ org_id: actor.org, user_id: actor.id, action: 'line_created', entity: 'whatsapp_lines', entity_id: id, meta: { advisor_id: input.advisorId } });
  if (logged.error) console.error('[equipo] No se registró la creación de la línea.');
  // La línea ya existe en el CRM; si el puente falla, Líneas ofrece crearla en el servidor después.
  return { id, bridgeProblem: await registerBridgeLine(bridgeId, input.name) };
}

/**
 * Elimina una línea: cierra su sesión en el puente, la quita de las listas y saca sus chats de la Bandeja.
 * Los chats y los clientes no se borran: siguen en Clientes.
 */
export async function removeLine(admin: Client, actor: Actor, lineId: string) {
  const line = await admin.from('whatsapp_lines').select('id,display_name,bridge_session_id').eq('id', lineId).eq('org_id', actor.org).is('deleted_at', null).maybeSingle();
  check(line.error, 'No se pudo leer la línea.');
  if (!line.data) throw new TeamError('Esa línea ya no existe.');
  // Primero el servidor: si no confirma el cierre, WhatsApp seguiría vinculado sin que nadie lo vea.
  const bridge = await removeBridgeLine(bridgeLineId(line.data));
  if (!bridge.closed) throw new TeamError(`${bridge.problem} La línea no se eliminó. Intenta de nuevo.`);
  const hidden = await admin.from('conversations').update({ hidden_at: new Date().toISOString() }).eq('line_id', lineId).is('hidden_at', null);
  check(hidden.error, 'No se pudieron retirar los chats de la Bandeja.');
  const gone = await admin.from('whatsapp_lines').update({ deleted_at: new Date().toISOString(), status: 'logged_out', send_enabled: false, advisor_id: null, last_qr: null }).eq('id', lineId).eq('org_id', actor.org);
  check(gone.error, 'No se pudo eliminar la línea.');
  const members = await admin.from('line_members').delete().eq('line_id', lineId);
  if (members.error) console.error('[equipo] No se quitaron los accesos de la línea eliminada.');
  const logged = await admin.from('audit_log').insert({ org_id: actor.org, user_id: actor.id, action: 'line_deleted', entity: 'whatsapp_lines', entity_id: lineId, meta: {} });
  if (logged.error) console.error('[equipo] No se registró la eliminación de la línea.');
  return { bridgeProblem: bridge.problem };
}

export async function resetMemberPassword(admin: Client, actor: Actor, userId: string) {
  await requireTarget(admin, actor, userId);
  const password = temporaryPassword();
  const r = await admin.auth.admin.updateUserById(userId, { password, app_metadata: { must_change_password: true } });
  check(r.error, 'No se pudo restablecer la contraseña.');
  await audit(admin, actor, 'member_password_reset', userId);
  return password;
}

/** Primer ingreso. La marca solo se quita aquí, junto con una contraseña realmente nueva. */
export async function replaceTemporaryPassword(admin: Client, supabase: Client, userId: string, password: string) {
  const account = await admin.auth.admin.getUserById(userId);
  check(account.error, 'No se pudo leer tu cuenta.');
  const user = account.data.user!;
  if (user.app_metadata['must_change_password'] !== true) throw new TeamError('Tu cuenta no tiene un cambio de contraseña pendiente.');
  const same = await supabase.auth.signInWithPassword({ email: user.email ?? '', password });
  if (!same.error) throw new TeamError('Elige una contraseña distinta de la temporal.');
  const r = await admin.auth.admin.updateUserById(userId, { password, app_metadata: { must_change_password: false } });
  if (r.error?.code === 'weak_password') throw new TeamError('Esa contraseña es muy fácil de adivinar. Elige otra.');
  check(r.error, 'No se pudo guardar la contraseña.');
}
