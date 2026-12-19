import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { CircleAlert, CirclePause, Lightbulb, PenLine, RefreshCw, Send, ShieldCheck, Sparkles, Timer, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { discardAiDraft, holdAiDraft, sendAiDraft, setChatAi, stopAiCountdown, suggestReply } from '@/lib/ai.functions';
import { MAX_TEXT } from '@/lib/send';
import { useAuth } from '@/lib/crm/auth';
import { useOrgSettings } from '@/lib/crm/data';
import { AskRespi } from './ask-respi';
import { Respi } from './respi';

interface Draft { id: string; body: string; silent: boolean; needsHuman: boolean; reason: string | null; next: string; missing: string[]; sendAt: number | null }
const OFFLINE = { ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' };
const HOLD_EVERY = 30_000;

function useDraft(chatId: string) {
  const { user, profileReady } = useAuth();
  return useQuery({
    queryKey: ['crm-draft', chatId], enabled: !!user && profileReady, refetchInterval: 10_000, // Además del aviso en vivo: un contador que no se ve es peligroso.
    queryFn: async (): Promise<{ draft: Draft | null; off: boolean }> => {
      const [r, chat] = await Promise.all([
        supabase.from('ai_drafts').select('id,status,body,needs_human,block_reason,guidance,scheduled_send_at').eq('conversation_id', chatId).in('status', ['pending', 'blocked']).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('conversations').select('ai_mode').eq('id', chatId).maybeSingle(),
      ]);
      if (r.error ?? chat.error) throw r.error ?? chat.error;
      const off = chat.data?.ai_mode === 'off';
      if (!r.data) return { draft: null, off };
      const g = (r.data.guidance ?? {}) as { siguiente_mejor_accion?: string; datos_que_faltan?: string[] }; const at = Date.parse(r.data.scheduled_send_at);
      return { off, draft: { id: r.data.id, body: r.data.body, silent: r.data.status === 'blocked', needsHuman: r.data.needs_human ?? false, reason: r.data.block_reason, next: g.siguiente_mejor_accion ?? '', missing: g.datos_que_faltan ?? [], sendAt: new Date(at).getFullYear() < 9000 ? at : null } };
    },
  });
}

/** Cuánto falta para que el servidor envíe el borrador. Aquí solo se muestra: quien cuenta es el servidor. */
function Countdown({ at }: { at: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  return <span className="draft-timer" role="timer"><Timer size={13}/>{left ? `Se envía solo en ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Enviando en unos segundos…'}</span>;
}

/** Acceso a Respi junto al cuadro de texto cuando su panel no está a la vista. El contador se ve siempre: un envío automático nunca pasa inadvertido. */
export function RespiStatus({ chatId, onOpen }: { chatId: string; onOpen: () => void }) {
  const { data } = useDraft(chatId); const draft = data?.draft; const asleep = useOrgSettings()?.respiOff;
  return <Button size="sm" variant="ghost" className={`respi-status ${draft ? 'ready' : ''}`} title="Abrir a Respi" onClick={onOpen}><Sparkles size={13}/>{draft?.sendAt ? <Countdown at={draft.sendAt}/> : draft ? (draft.silent ? 'Respi: este es tuyo' : 'Respi: borrador listo') : asleep ? 'Respi apagada' : 'Respi'}</Button>;
}

/** Panel de Respi para este chat: borrador y consejos. `blocked` explica por qué no se puede enviar ahora. */
export function AiDraft({ chatId, blocked, onUse, onWrite }: { chatId: string; blocked: string | undefined; onUse: (text: string) => void; onWrite: () => void }) {
  const { data } = useDraft(chatId); const asleep = useOrgSettings()?.respiOff; const draft = data?.draft; const client = useQueryClient();
  const ask = useServerFn(suggestReply); const send = useServerFn(sendAiDraft); const discard = useServerFn(discardAiDraft); const hold = useServerFn(holdAiDraft); const stop = useServerFn(stopAiCountdown); const toggle = useServerFn(setChatAi);
  const [busy, setBusy] = useState<'ask' | 'send' | 'other' | null>(null); const [instruction, setInstruction] = useState('');
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null); // Se descarta solo si llega otro borrador.
  const [hidden, setHidden] = useState(''); // Borrador que se apartó para escribir a mano.
  const text = draft ? (edit?.id === draft.id ? edit.text : draft.body) : '';
  const box = useRef<HTMLDivElement>(null); const heldAt = useRef(0); const counting = draft?.sendAt ? draft.id : null;
  const refresh = () => client.invalidateQueries({ queryKey: ['crm-draft', chatId] });
  // Mientras alguien escribe en este chat, en el borrador o en el cuadro normal, el contador espera.
  useEffect(() => {
    const column = box.current?.closest('.inbox-workspace'); if (!column || !counting) return;
    const typing = (e: Event) => { if (!(e.target instanceof HTMLTextAreaElement) || Date.now() - heldAt.current < HOLD_EVERY) return; heldAt.current = Date.now(); void hold({ data: { draftId: counting } }).then(refresh, () => undefined); };
    column.addEventListener('input', typing); return () => column.removeEventListener('input', typing);
  }, [counting]);
  async function run(kind: NonNullable<typeof busy>, work: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    if (busy) return;
    setBusy(kind);
    const r = await work().catch(() => OFFLINE);
    if (!r.ok) toast.error(r.error); else if (kind === 'ask') setInstruction('');
    await refresh();
    if (kind === 'send') { void client.invalidateQueries({ queryKey: ['crm-messages', chatId] }); void client.invalidateQueries({ queryKey: ['crm-conversations'] }); }
    setBusy(null);
  }
  const generate = () => run('ask', () => ask({ data: { conversationId: chatId, instruction } }));
  const pause = (on: boolean) => run('other', () => toggle({ data: { conversationId: chatId, on } }));
  const counter = draft?.sendAt && <><Countdown at={draft.sendAt}/><Button variant="ghost" size="sm" disabled={!!busy} onClick={() => void run('other', () => stop({ data: { draftId: draft.id } }))}><CirclePause size={14}/>Detener</Button></>;
  const tip = draft && (draft.next || draft.missing.length > 0) && <p className="draft-guide"><Lightbulb size={13}/><span>{draft.next && <><strong>Cómo decirlo:</strong> {draft.next}</>}{draft.missing.length > 0 && <> <strong>Falta saber:</strong> {draft.missing.join(', ')}.</>}</span></p>;
  const view = () => {
    if (data?.off) return <div className="draft-ask"><span>Respi está en pausa en este chat.</span><Button variant="outline" size="sm" disabled={!!busy} onClick={() => void pause(true)}><Sparkles size={14}/>Activar</Button></div>;
    if (!draft) return <div className="draft-ask">{asleep && <span>Respi está apagada: no contesta sola.</span>}<Button variant="outline" size="sm" disabled={!!busy} onClick={() => void generate()}><Sparkles size={14}/>{busy === 'ask' ? 'Respi está escribiendo…' : 'Pedir borrador a Respi'}</Button></div>;
    if (draft.silent) return <div className="draft-silent"><div className="draft-alert" role="note"><CircleAlert size={14}/><span><strong>Este lo respondes tú.</strong> {draft.reason}</span><Button variant="ghost" size="icon" title="Quitar este aviso" aria-label="Quitar este aviso" disabled={!!busy} onClick={() => void run('other', () => discard({ data: { draftId: draft.id } }))}><X size={15}/></Button></div>{tip}</div>;
    if (hidden === draft.id) return <div className="draft-ask"><Button variant="outline" size="sm" onClick={() => setHidden('')}><Sparkles size={14}/>Ver borrador de Respi</Button>{counter}</div>;
    return <div className="draft-preview ai-draft">
      <div className="draft-heading"><span><Respi mood={busy === 'ask' ? 'loading' : 'thinking'}/><strong>Borrador</strong></span><div className="draft-actions"><Button variant="ghost" size="sm" onClick={() => { setHidden(draft.id); onWrite(); }}><PenLine size={14}/>Escribir yo</Button><Button variant="ghost" size="icon" title="Pausar a Respi en este chat" aria-label="Pausar a Respi en este chat" disabled={!!busy} onClick={() => void pause(false)}><CirclePause size={14}/></Button><Button variant="ghost" size="icon" title="Descartar borrador" aria-label="Descartar borrador" disabled={!!busy} onClick={() => void run('other', () => discard({ data: { draftId: draft.id } }))}><Trash2 size={14}/></Button></div></div>
      <div className="draft-body">{draft.needsHuman && <div className="draft-alert" role="note"><CircleAlert size={14}/><span><strong>Revísalo antes de enviar.</strong> {draft.reason}</span></div>}
        <textarea aria-label="Texto del borrador" rows={4} maxLength={MAX_TEXT} disabled={!!busy} value={text} onChange={(e) => setEdit({ id: draft.id, text: e.target.value })}/>
        {tip}
        <div className="draft-redo"><input aria-label="Cómo cambiar el borrador" maxLength={300} placeholder="Cámbialo: más corto…" value={instruction} disabled={!!busy} onChange={(e) => setInstruction(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void generate(); } }}/><Button variant="outline" size="icon" title="Otra versión" aria-label="Otra versión" disabled={!!busy} onClick={() => void generate()}><RefreshCw size={14} className={busy === 'ask' ? 'animate-spin' : ''}/></Button></div></div>
      <div className="draft-bottom"><span>{draft.sendAt && !blocked ? <><Countdown at={draft.sendAt}/><Button variant="ghost" size="sm" disabled={!!busy} onClick={() => void run('other', () => stop({ data: { draftId: draft.id } }))}>Detener</Button></> : <><ShieldCheck size={12}/>{blocked ?? 'Solo se envía si tú lo apruebas'}</>}</span><Button size="sm" disabled={!!busy || !!blocked || !text.trim()} title={blocked} onClick={() => void run('send', async () => { const r = await send({ data: { draftId: draft.id, text: text.trim() } }); return r.ok ? r.data : r; })}>{busy === 'send' ? 'Enviando…' : text.trim() === draft.body ? 'Enviar borrador' : 'Enviar editado'}<Send size={13}/></Button></div>
    </div>;
  };
  return <div className="respi-panel" ref={box}><AskRespi chatId={chatId} onUse={(t) => { onUse(t); if (draft) setHidden(draft.id); }}>{view()}</AskRespi></div>;
}
