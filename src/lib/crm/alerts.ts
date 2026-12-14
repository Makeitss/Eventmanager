import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { inBusinessHours } from '@/lib/analysis/rules';
import { useAuth } from './auth';
import { useLines, useOrgSettings, type AlertRules, type Line } from './data';
import type { Conversation } from './models';

// ---------- Preferencias de cada persona ----------
export interface AlertPrefs { browser: boolean; sound: boolean; mutedUntil: string | null }
export function useAlertPrefs() {
  const { user, profileReady } = useAuth(); const client = useQueryClient(); const key = ['crm-alert-prefs', user?.id];
  const query = useQuery({
    queryKey: key, enabled: !!user && profileReady, staleTime: 60_000,
    queryFn: async (): Promise<AlertPrefs> => {
      const r = await supabase.from('profiles').select('notif_prefs').eq('id', user!.id).single();
      if (r.error) throw r.error;
      const p = (r.data.notif_prefs ?? {}) as Record<string, unknown>;
      return { browser: p['browser'] !== false, sound: p['sound'] !== false, mutedUntil: typeof p['muted_until'] === 'string' ? p['muted_until'] : null };
    },
  });
  async function save(change: Partial<AlertPrefs>) {
    if (!query.data) return;
    const next = { ...query.data, ...change }; client.setQueryData(key, next);
    const r = await supabase.from('profiles').update({ notif_prefs: { browser: next.browser, sound: next.sound, email: false, muted_until: next.mutedUntil } }).eq('id', user!.id);
    if (r.error) { toast.error('No se pudo guardar la preferencia.'); void client.invalidateQueries({ queryKey: key }); }
  }
  return { prefs: query.data, save };
}

// ---------- Qué merece un aviso ----------
/** Clientes que pasaron el límite de espera, del que más lleva al que menos. Los de más de 48 horas ya no avisan. */
export const overdue = (chats: Conversation[], rules: AlertRules, now: number) => chats
  .filter((c) => c.waiting && c.minutes >= rules.waitMinutes && (!c.waitingSince || now - Date.parse(c.waitingSince) <= rules.ignoreAfterHours * 3_600_000))
  .sort((a, b) => b.minutes - a.minutes);
/** Avisa si hay alguien nuevo en la lista o si ya toca repetir. `told`: cuándo se avisó de cada uno. */
export function nextAlert(ids: string[], told: Record<string, number>, repeatMinutes: number, now: number) {
  const due = ids.some((id) => !told[id] || now - told[id] >= repeatMinutes * 60_000);
  // Quien ya recibió respuesta se olvida: si vuelve a esperar, vuelve a avisar.
  return { due, told: Object.fromEntries(ids.map((id) => [id, due ? now : told[id]!])) };
}
/** Por qué una línea no está recibiendo mensajes. null si está bien o si nunca se ha vinculado. */
export function lineTrouble(line: Pick<Line, 'status' | 'lastBeat'>, staleMinutes: number, now: number) {
  if (!line.lastBeat) return null;
  if (line.status === 'banned') return 'WhatsApp bloqueó este número.';
  if (line.status === 'logged_out') return 'WhatsApp cerró la sesión. Escanea el QR otra vez en Líneas.';
  if (now - Date.parse(line.lastBeat) > staleMinutes * 60_000) return 'No llegan señales del puente. Revisa que su servidor esté encendido.';
  return line.status === 'offline' || line.status === 'error' ? 'Sin conexión con WhatsApp. El puente intenta reconectar.' : null;
}

// ---------- Cómo se avisa ----------
function beep() {
  try {
    const audio = new AudioContext(); const tone = audio.createOscillator(); const volume = audio.createGain();
    tone.frequency.value = 660; volume.gain.setValueAtTime(0.08, audio.currentTime); volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.5);
    tone.connect(volume).connect(audio.destination); tone.start(); tone.stop(audio.currentTime + 0.5); tone.onended = () => void audio.close();
  } catch { /* Sin permiso de sonido: queda el aviso escrito. */ }
}
export const canNotify = () => typeof Notification !== 'undefined';
const MEMORY = 'crm-alerts-told';
const remembered = (): Record<string, number> => { try { return JSON.parse(sessionStorage.getItem(MEMORY) ?? '{}') as Record<string, number>; } catch { return {}; } };

/** Avisa mientras respondo esté abierto en alguna pestaña, en horario laboral. */
export function useAlerts(chats: Conversation[], loaded: boolean) {
  const { user, viewAs } = useAuth(); const { prefs } = useAlertPrefs(); const org = useOrgSettings(); const lines = useLines(); const navigate = useNavigate();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const active = !!user && !viewAs && !!org;
  const late = active ? overdue(chats, org.alerts, now) : [];
  const broken = active ? lines.flatMap((l) => { const reason = lineTrouble(l, org.alerts.staleLineMinutes, now); return reason ? [{ id: l.id, name: l.name, reason }] : []; }) : [];

  useEffect(() => {
    if (!active || !prefs || !loaded || !org.alerts.enabled || (org.alerts.onlyBusinessHours && !inBusinessHours(Math.floor(now / 1000), org.config))) return;
    if (prefs.mutedUntil && Date.parse(prefs.mutedUntil) > now) return;
    const memory = remembered();
    const waiting = nextAlert(late.map((c) => c.id), memory, org.alerts.repeatMinutes, now);
    const fallen = broken.filter((l) => !memory[l.id]);
    sessionStorage.setItem(MEMORY, JSON.stringify({ ...waiting.told, ...Object.fromEntries(broken.map((l) => [l.id, memory[l.id] ?? now])) }));
    const tell = (title: string, body: string, tag: string, go: () => void) => {
      if (prefs.browser && document.hidden && canNotify() && Notification.permission === 'granted') {
        const n = new Notification(title, { body, tag }); n.onclick = () => { window.focus(); go(); n.close(); };
      } else toast.warning(title, { description: body, duration: 12_000, action: { label: 'Ver', onClick: go } });
      if (prefs.sound) beep();
    };
    if (waiting.due && late.length) {
      const names = late.slice(0, 3).map((c) => `${c.name} (${c.minutes} min)`).join(', ');
      tell(late.length === 1 ? 'Un cliente espera respuesta' : `${late.length} clientes esperan respuesta`, late.length > 3 ? `${names} y ${late.length - 3} más` : names, 'respondo-espera', () => void navigate({ to: '/app', search: { chat: late[0]!.id } }));
    }
    for (const l of fallen) tell(`Línea ${l.name} sin datos`, l.reason, `respondo-linea-${l.id}`, () => void navigate({ to: '/app/lineas' }));
  // Cada medio minuto, o cuando cambia quién espera.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, active, loaded, prefs, late.map((c) => c.id).join(), broken.map((l) => l.id).join()]);
  return { late, broken };
}
