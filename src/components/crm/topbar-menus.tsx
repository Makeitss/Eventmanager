import { Link, useRouterState } from '@tanstack/react-router';
import { AlertTriangle, Bell, HelpCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/lib/crm/auth';
import { shortDate, useTasks } from '@/lib/crm/commerce';
import { canNotify, useAlertPrefs, useAlerts } from '@/lib/crm/alerts';
import { useConversations } from '@/lib/crm/data';
import { Respi } from './respi';

/** Seguimientos propios que ya vencieron. Avisa una vez cuando llega la hora de uno, con el CRM abierto. */
function useReminders() {
  const { user, viewAs } = useAuth();
  const { tasks } = useTasks(user ? { assignedTo: user.id } : {}, !!user && !viewAs);
  const [now, setNow] = useState(() => Date.now());
  const seenUntil = useRef(now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    for (const t of tasks) {
      const due = t.dueAt ? Date.parse(t.dueAt) : 0;
      if (due > seenUntil.current && due <= now) toast.info(`Recordatorio: ${t.title}`, { ...(t.customer ? { description: t.customer } : {}), duration: 15_000 });
    }
    seenUntil.current = now;
  }, [now, tasks]);
  return user && !viewAs ? tasks.filter((t) => t.dueAt && Date.parse(t.dueAt) <= now) : [];
}

/** Clientes que esperan respuesta, del que más lleva esperando al que menos. */
export function Notifications() {
  const [open, setOpen] = useState(false);
  const due = useReminders();
  const { conversations, total, isLoading, error } = useConversations({ filter: 'Esperando', limit: 200, inbox: true });
  const { late, broken } = useAlerts(conversations, !isLoading && !error);
  const waiting = [...conversations].sort((a, b) => b.minutes - a.minutes).slice(0, 50);
  const pending = waiting.length + due.length + broken.length;
  // El número en la pestaña del navegador: cuántos pasaron el límite de espera.
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => { document.title = `${late.length ? `(${late.length}) ` : ''}${document.title.replace(/^\(\d+\) /, '')}`; }, [late.length, path]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" title="Notificaciones" aria-label={pending ? `Notificaciones: ${total} clientes esperando · seguimientos vencidos: ${due.length}` : 'Notificaciones'}>
          <Bell/>{pending > 0 && <span className="notification-dot"/>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="notification-panel">
        {broken.length > 0 && <><strong>Líneas sin datos</strong><ul>{broken.map((l) => <li key={l.id}><Link to="/app/lineas" onClick={() => setOpen(false)}><span><strong><AlertTriangle size={13}/> {l.name}</strong></span><small>{l.reason}</small></Link></li>)}</ul></>}
        {due.length > 0 && <><strong>Seguimientos vencidos · {due.length}</strong><ul>{due.map((t) => <li key={t.id}>{t.chatId ? <Link to="/app" search={{ chat: t.chatId }} onClick={() => setOpen(false)}><span><strong>{t.title}</strong><em>{t.dueAt && shortDate(t.dueAt)}</em></span><small>{t.customer}</small></Link> : <span><strong>{t.title}</strong><em>{t.dueAt && shortDate(t.dueAt)}</em></span>}</li>)}</ul></>}
        <strong>{waiting.length ? `Clientes esperando · ${total}` : 'Notificaciones'}</strong>
        {error ? <p>No se pudieron cargar las notificaciones.</p> : isLoading ? <p>Cargando…</p> : !waiting.length ? (
          <div className="notification-empty"><Respi mood="sleeping"/><p>Todo en calma. Nadie está esperando respuesta.</p></div>
        ) : (
          <ul>
            {waiting.map((c) => (
              <li key={c.id}>
                <Link to="/app" search={{ chat: c.id }} onClick={() => setOpen(false)}>
                  <span><strong>{c.name}</strong><em>{c.minutes} min</em></span>
                  <small>{c.preview}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <AlertOptions/>
      </PopoverContent>
    </Popover>
  );
}

function AlertOptions() {
  const { user, viewAs } = useAuth(); const { prefs, save } = useAlertPrefs();
  if (!user || viewAs || !prefs) return null;
  const muted = !!prefs.mutedUntil && Date.parse(prefs.mutedUntil) > Date.now();
  async function browser(on: boolean) {
    if (on && canNotify() && Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') { toast.error('El navegador tiene bloqueados los avisos. Actívalos en el candado de la barra de direcciones.'); return; }
    void save({ browser: on });
  }
  return (
    <div className="alert-options">
      <label><input type="checkbox" checked={prefs.browser && canNotify() && Notification.permission === 'granted'} disabled={!canNotify()} onChange={(e) => void browser(e.target.checked)}/>Avisar aunque esté en otra pestaña</label>
      <label><input type="checkbox" checked={prefs.sound} onChange={(e) => void save({ sound: e.target.checked })}/>Con sonido</label>
      <Button size="sm" variant="outline" onClick={() => void save({ mutedUntil: muted ? null : new Date(Date.now() + 3_600_000).toISOString() })}>{muted ? 'Volver a avisar' : 'No molestar por 1 hora'}</Button>
    </div>
  );
}

export function Help({ advisor, admin }: { advisor: boolean; admin: boolean }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="Ayuda" aria-label="Ayuda"><HelpCircle/></Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ayuda rápida</DialogTitle>
          <DialogDescription>Lo básico para usar respondo.</DialogDescription>
        </DialogHeader>
        <ul className="help-list">
          <li><strong>Bandeja</strong>Elige un chat para ver sus mensajes y la ficha del cliente. Lo que escribes se conserva en cada chat hasta que cierres o recargues la página.</li>
          <li><strong>Filtros</strong>«Mías» muestra tus chats o los de tu línea, incluidos los que Respi te pasó. «Respi» muestra los que Respi está atendiendo sola. «Esperando» muestra a quienes aún no tienen respuesta.</li>
          <li><strong>Notas internas</strong>Solo las ve tu equipo. El cliente nunca las recibe.</li>
          <li><strong>Enviar</strong>Enter envía y Mayús + Enter baja de línea. Un reloj es «enviando», un visto es «enviado» y dos son «entregado». Si dice «No enviado», el cliente no lo recibió.</li>
          <li><strong>Borrador de Respi</strong>Aparece solo cuando escribe un cliente. Envíalo, edítalo o descártalo. Si el contador está encendido y nadie responde a tiempo, se envía. Solo da precios que estén en el inventario.</li>
          <li><strong>Inventario</strong>Encima de la respuesta aparece el producto que menciona el cliente, con su precio y existencias. Tócalo para ver más o buscar otro.</li>
          <li><strong>Seguimientos</strong>Créalos en la ficha del chat, en «Tareas». Cuando llegue la hora verás un aviso, si tienes respondo abierto.</li>
          <li><strong>Avisos</strong>En la campana verás quién espera hace rato y si una línea se cayó. Ahí mismo activas el aviso del navegador y el sonido. Solo funcionan con respondo abierto.</li>
          <li><strong>Etapa</strong>Se calcula sola. Si la cambias a mano, se queda así hasta que pulses «Volver a automática».</li>
          {!advisor && <li><strong>Solicitudes</strong>En Configuración están las personas que llenaron el formulario «Unirme».</li>}
          {admin && <li><strong>Equipo</strong>Crea cuentas, asigna líneas y usa «Ver como» para mirar la Bandeja de un asesor.</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
