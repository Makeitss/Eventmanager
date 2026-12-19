// Los dos botones de Respi: encendida o apagada, y el modo noche. Van arriba en General y en la cuenta de Respi.
import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { KeyRound, Moon, Power, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { nightInput, nightKeyInput, type TrainingData } from '@/lib/ai';
import { saveNightKey, saveNightMode, saveRespiPower, testNight } from '@/lib/ai.functions';
import { Section, type Save } from './training';

interface Part { data: TrainingData; save: Save }
export const RespiSwitches = (p: Part) => <><PowerSwitch {...p}/><NightMode {...p}/></>;

function PowerSwitch({ data, save }: Part) {
  const request = useServerFn(saveRespiPower); const [busy, setBusy] = useState(false); const [asking, setAsking] = useState<'on' | 'off' | null>(null); const on = !data.off;
  async function submit(next: boolean) { setAsking(null); setBusy(true); await save(request({ data: { on: next } }), next ? 'Respi está encendida' : 'Respi está apagada: no contestará mensajes'); setBusy(false); }
  return <Section title="Respi" hint={on ? 'Contesta según lo que tengas encendido abajo.' : 'Los mensajes siguen llegando a la Bandeja, pero Respi no contesta ninguno.'} action={<label className="training-switch"><Power size={15}/><Switch checked={on} disabled={busy || !data.canSetKey} aria-label="Respi encendida" onCheckedChange={(next) => setAsking(next ? 'on' : 'off')}/>{on ? 'Encendida' : 'Apagada'}</label>}>
    <Dialog open={asking !== null} onOpenChange={(open) => { if (!open) setAsking(null); }}><DialogContent><DialogHeader><DialogTitle>{asking === 'on' ? 'Encender a Respi' : 'Apagar a Respi'}</DialogTitle><DialogDescription>{asking === 'on'
      ? 'Respi vuelve a contestar en sus líneas. También puede responder a los clientes que lleven hasta 12 horas esperando en los chats que ella atiende.'
      : 'Respi deja de contestar en todas las líneas, de día y de noche, y se detiene lo que estaba por enviar. Los mensajes siguen llegando: alguien del equipo debe responderlos. Tus ajustes quedan guardados.'}</DialogDescription></DialogHeader><DialogFooter className="gap-2"><Button variant="outline" onClick={() => setAsking(null)}>Cancelar</Button><Button onClick={() => void submit(asking === 'on')}>{asking === 'on' ? 'Encender' : 'Apagar'}</Button></DialogFooter></DialogContent></Dialog>
  </Section>;
}

function NightMode({ data, save }: Part) {
  const request = useServerFn(saveNightMode); const { night } = data; const edit = !data.canSetKey;
  // La primera vez se proponen las líneas donde Respi ya atiende sola.
  const [lines, setLines] = useState<string[]>(() => { const stored = night.lines.length ? night.lines : data.alone.lines.length ? data.alone.lines.map((l) => l.lineId) : data.lines.map((l) => l.id); return stored.filter((id) => data.lines.some((l) => l.id === id)); });
  const [busy, setBusy] = useState(false); const dirty = night.enabled && [...lines].sort().join() !== [...night.lines].sort().join();
  async function submit(enabled: boolean) {
    const parsed = nightInput.safeParse({ enabled, lines });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setBusy(true); await save(request({ data: parsed.data }), enabled ? 'Modo noche encendido' : 'Modo noche apagado'); setBusy(false);
  }
  return <Section title="Modo noche" hint="Fuera del horario laboral, una IA sencilla saluda, avisa que está cerrado y pregunta qué necesita el cliente." action={<label className="training-switch"><Moon size={15}/><Switch checked={night.enabled} disabled={busy || edit} aria-label="Modo noche" onCheckedChange={(on) => void submit(on)}/>{night.enabled ? 'Encendido' : 'Apagado'}</label>}>
    <div className="member-form">
      <p className="training-note">{night.hours ? <>Horario laboral: <strong>{night.hours}</strong>. {night.closedNow ? `Ahora está cerrado; abre ${night.opens || 'cuando marques un día'}.` : 'Ahora está abierto: el modo noche empieza cuando cierre.'} Se cambia en Configuración.</> : 'No hay ningún día laboral marcado en Configuración.'}{data.off && ' Respi está apagada, así que el modo noche tampoco contesta.'}</p>
      <div className="alone-lines"><strong>Líneas</strong>{data.lines.map((l) => <label key={l.id} className="check-row"><input type="checkbox" disabled={edit || busy} checked={lines.includes(l.id)} onChange={(e) => setLines(e.target.checked ? [...lines, l.id] : lines.filter((x) => x !== l.id))}/>{l.name}</label>)}
        {dirty && <div className="training-save"><Button size="sm" disabled={busy} onClick={() => void submit(true)}>Guardar líneas</Button></div>}</div>
      <NightKey data={data} save={save}/>
      <TryNight/>
    </div>
    <p className="training-help">Contesta máximo 3 veces por cliente en cada cierre y no da precios ni asesora. Cada solicitud queda a nombre del asesor de la línea, con un seguimiento para la hora en que abren. Si una persona escribió en el chat en la última hora, no se mete. Mientras está encendido, en esas líneas Respi no atiende de noche: solo esta IA.</p>
  </Section>;
}

function NightKey({ data, save }: Part) {
  const request = useServerFn(saveNightKey); const [key, setKey] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const has = data.night.hasKey;
  async function submit(value: string | null) {
    const parsed = nightKeyInput.safeParse({ key: value });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa la clave.'); return; }
    setError(''); setBusy(true); const ok = await save(request({ data: parsed.data }), value ? 'Clave del modo noche guardada' : 'Clave eliminada'); setBusy(false); if (ok) setKey('');
  }
  return <div className="key-row"><div><strong>Clave propia del modo noche</strong><span className={has ? 'online-label' : 'offline-label'}>{has ? 'Conectada' : 'Sin clave: usa un mensaje fijo'}</span></div>
    {data.canSetKey && <form className="key-form" onSubmit={(e) => { e.preventDefault(); void submit(key); }}><input type="password" autoComplete="off" aria-label="Clave del modo noche" placeholder={has ? 'Escribe otra para reemplazarla' : 'De Groq (gsk_…) o NVIDIA (nvapi-…)'} value={key} onChange={(e) => setKey(e.target.value)}/><Button type="submit" disabled={busy || !key.trim()}><KeyRound size={15}/>{busy ? 'Comprobando…' : 'Guardar'}</Button>{has && <Button type="button" variant="outline" disabled={busy} onClick={() => void submit(null)}>Quitar</Button>}</form>}
    {error && <div role="alert" className="form-error">{error}</div>}</div>;
}

/** Muestra qué contestaría de noche. No le envía nada a nadie. */
function TryNight() {
  const request = useServerFn(testNight); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [out, setOut] = useState<{ reply: string; need: string; byAi: boolean } | null>(null);
  async function submit() {
    if (!text.trim() || busy) return;
    setBusy(true); const r = await request({ data: { text: text.trim() } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' })); setBusy(false);
    if (r.ok) setOut(r.data); else toast.error(r.error);
  }
  return <div className="night-try"><strong>Probar sin enviar</strong><form className="key-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}><input aria-label="Mensaje de prueba del modo noche" placeholder="Hola, busco un iPhone 17" maxLength={600} value={text} onChange={(e) => setText(e.target.value)}/><Button type="submit" variant="outline" disabled={busy || !text.trim()}><Send size={15}/>{busy ? 'Probando…' : 'Probar'}</Button></form>
    {out && <div className="night-reply" role="status"><p>{out.reply}</p><small>{out.byAi ? 'La escribió la IA del modo noche.' : 'Mensaje fijo.'} {out.need ? `Quedaría anotado: ${out.need}` : 'Todavía no dijo qué necesita.'}</small></div>}</div>;
}
