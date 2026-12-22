import { Fragment, useEffect, useRef, useState } from 'react';
import { NoteBody } from './handoff-card';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Search, ChevronDown, Plus, Clock3, Check, CheckCheck, CircleAlert, PanelRight, PhoneCall, Sparkles, Send, Smile, Paperclip, Mic, ArrowLeft, X, UserRound, MapPin, Mail, Tag, Flame, NotebookPen, ListTodo, History, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { messagesKey, PAGE, useConversations, useLines, useMessages, useOrgSettings, useSendingPaused, type Filter } from '@/lib/crm/data';
import { sendWhatsapp } from '@/lib/send.functions';
import { reviewChat } from '@/lib/admin.functions';
import { MAX_TEXT } from '@/lib/send';
import { mayChangeStage } from '@/lib/commerce';
import { useAuth } from '@/lib/crm/auth';
import { useDrafts } from '@/lib/crm/drafts';
import { initials, interestLabel, pricesLabel, NO_DATA, type ChatMessage, type Conversation } from '@/lib/crm/models';
import { supabase } from '@/integrations/supabase/client';
import { useCanEdit, usePeople } from '@/lib/crm/commerce';
import { AssignSelect, ClientSheet, StageHistory, StageSelect, TaskDialog, TaskPanel, useStageChange } from './client-tools';
import { AiDraft, RespiStatus } from './ai-draft';
import { CallButton, CallHistory } from './calls';
import { InventoryStrip } from './inventory';
import { Respi } from './respi';
import { QuickRepliesMenu } from './quick-replies-menu';

/** Adjuntos y notas de voz siguen ocultos hasta que funcionen de punta a punta. */
const MEDIA_READY = false;
import { quickBody } from '@/lib/quick-replies';
import { toast } from 'sonner';
export function StageBadge({ stage }: { stage: string }) { return <span className={`stage-badge ${stage === 'Cotizado' ? 'stage-quote' : stage === 'En financiación' ? 'stage-finance' : stage === 'Visita agendada' ? 'stage-visit' : stage === 'Venta cerrada' ? 'stage-won' : ''}`}>{stage}</span>; }
export function Inbox() {
 const { user, role, viewAs } = useAuth(); const isAdvisor = !!viewAs || (!!user && role !== 'admin' && role !== 'supervisor');
 // El chat abierto vive en la dirección (?chat=…) para poder enlazarlo desde notificaciones, Pipeline y Clientes.
 const { chat: selectedId } = useSearch({ from: '/app/' }); const navigate = useNavigate(); const mobileChat = !!selectedId;
 const openChat = (chat?: string) => void navigate({ to: '/app', search: chat ? { chat } : {} });
 const [filter, setFilter] = useState<Filter>('Todas'); const [search, setSearch] = useState(''); const [lineId, setLineId] = useState(''); const [limit, setLimit] = useState(PAGE); const [older, setOlder] = useState({ chat: '', limit: PAGE }); const details = useDetails(); const [detailTab, setDetailTab] = useState('Análisis'); const [noteMode, setNoteMode] = useState(false); const [quickOpen, setQuickOpen] = useState(false); const [notesByChat, setNotesByChat] = useState<Record<string, string[]>>({}); const [savingNote, setSavingNote] = useState(false);
 const term = useDebounced(search.trim()); const lines = useLines();
 // Pestaña Respi: para quien tiene una línea donde Respi atiende sola, o para quien ve todo.
 const org = useOrgSettings(); const respiOn = org?.respi; const respiTab = !!respiOn && (!isAdvisor || lines.some(l=>(!!viewAs||l.mine)&&(!respiOn.lines.length||respiOn.lines.includes(l.id))));
 const { conversations, total, isLoading, error } = useConversations({ filter, lineId, search: term, limit, inbox: true });
 const waiting = useConversations({ filter: 'Esperando', limit: PAGE, inbox: true });
 // El chat enlazado puede no estar en la página cargada: se trae aparte.
 const listed = conversations.find(c => c.id === selectedId); const single = useConversations({ chat: selectedId ?? '', limit: 1 }, !!selectedId && !listed);
 const selected = listed ?? (selectedId ? single.conversations.find(c => c.id === selectedId) : undefined) ?? (single.isLoading ? undefined : conversations[0]);
 const messageLimit = older.chat === selected?.id ? older.limit : PAGE; const { messages, hasOlder, isLoading: loadingMessages, error: messagesError } = useMessages(selected?.id, messageLimit);
 const { send, blocked } = useSend(selected, messageLimit);
 useEffect(() => setLimit(PAGE), [filter, lineId, term]);
 const canEdit = useCanEdit(); const { nameOf } = usePeople(); const { change: changeStage, dialog: stageDialog } = useStageChange(); const [sheet, setSheet] = useState<string | null>(null); const [newTask, setNewTask] = useState(false);
 // Respi vive al lado del chat, en el mismo panel que la ficha del cliente.
 const hasRespi = canEdit; const showRespi = hasRespi && details.panel === 'respi';
 // En el celular el panel tapa el cuadro de texto: al usarlo, se cierra.
 const toComposer = () => { if (window.matchMedia('(max-width: 760px)').matches) details.close(); setNoteMode(false); setTimeout(() => document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(), 50); };
 const drafts = useDrafts(selected?.id); const mode = noteMode ? 'note' : 'reply'; const text = drafts.get(mode); const note = drafts.get('panel-note'); const notes = (selected && notesByChat[selected.id]) ?? [];
 useEffect(() => { if (!user?.id || !selected?.id) return; const id=selected.id; let live=true; void supabase.from('notes').select('body').eq('conversation_id',id).order('created_at').then(({data,error: e}) => { if (!live) return; if(e) toast.error('No se pudieron cargar las notas'); else setNotesByChat(old=>({...old,[id]:(data??[]).map(n=>n.body)})); }); return () => {live=false;}; },[selected?.id,selected?.assignedTo,user?.id]);
 // Al abrir un chat o llegar un mensaje se baja al final, salvo que se esté leyendo algo anterior.
 const chatRef = useRef<HTMLDivElement>(null); const atEnd = useRef(true); const openedChat = useRef<string | undefined>(undefined); const lastKey = messages.at(-1)?.key;
 useEffect(() => { const el = chatRef.current; if (!el) return; if (openedChat.current !== selected?.id || atEnd.current || messages.at(-1)?.ack === 0) el.scrollTop = el.scrollHeight; if (messages.length) openedChat.current = selected?.id; }, [selected?.id, lastKey]);
 // Al abrir o cerrar el panel cambia el ancho: si estaba en el último mensaje, sigue ahí.
 useEffect(() => { const el = chatRef.current; if (!el) return; const keep = new ResizeObserver(() => { if (atEnd.current) el.scrollTop = el.scrollHeight; }); keep.observe(el); return () => keep.disconnect(); }, [selected?.id]);
 async function addNote(from: 'note' | 'panel-note') {
  const body = drafts.get(from).trim(); if (!body || !selected || savingNote) return;
  const id = selected.id; // El asesor puede cambiar de chat mientras se guarda.
  if (!user) return;
  setSavingNote(true); const { error: e } = await supabase.from('notes').insert({ conversation_id: id, author_id: user.id, body }); setSavingNote(false); if (e) { toast.error(e.message); return; }
  setNotesByChat(old => ({ ...old, [id]: [...(old[id] ?? []), body] })); drafts.set(from, '', id); toast.success('Nota guardada');
 }
 function submit() {
  if (noteMode) { void addNote('note'); return; }
  const body = text.trim(); if (!body || !selected || blocked) return;
  const id = selected.id; drafts.set('reply', '');
  // Si no salió, el texto vuelve al cuadro, salvo que ya se esté escribiendo otra cosa.
  void send(body).then(sent => { if (!sent && !drafts.get('reply', id)) drafts.set('reply', body, id); });
 }
 // El asesor no ve el encabezado: el chat ocupa toda la pantalla.
 return <main className={`inbox-page ${isAdvisor?'advisor-inbox':''}`}>{!isAdvisor&&<div className="page-heading"><div><div className="heading-title"><h1>Bandeja de conversaciones</h1><span className="count-badge">{total}</span></div><p>Cada conversación, una nueva oportunidad.</p></div><div className="heading-actions"><span className="copilot-indicator"><Sparkles size={15}/>Copiloto IA</span><Button variant="outline" size="sm" asChild><a href="/app/lineas"><Plus size={15}/>Nueva conversación</a></Button></div></div>}
  <div className={`inbox-workspace ${selected&&details.open?`panel-open panel-${showRespi?'respi':'cliente'}`:''}`}><section className={`conversation-column ${mobileChat?'mobile-hidden':''}`}><div className="list-heading"><strong>Conversaciones</strong></div><div className="search-field"><Search size={16}/><input id="conversation-search" placeholder="Buscar nombre, número o mensaje" value={search} onChange={e=>setSearch(e.target.value)}/><span>⌘ K</span></div><div className="conversation-filters">{(['Todas','Mías',...(respiTab?['Respi' as const]:[]),'Esperando','Sin leer','Frías'] as const).map(f=><Button key={f} variant="ghost" size="sm" className={`filter-chip ${filter===f?'selected':''}`} onClick={()=>setFilter(f)}>{f}{f==='Esperando'&&<span>{waiting.total}</span>}</Button>)}</div><div className="list-select-row">{!isAdvisor && <label><span className="status-dot"/><select aria-label="Filtrar por línea" value={lineId} onChange={e=>setLineId(e.target.value)}><option value="">Todas las líneas</option>{lines.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}<span>Más recientes<ChevronDown size={12}/></span></div><div className="conversation-list">{isLoading&&<div className="empty-state"><Respi mood="loading"/>Cargando conversaciones…</div>}{error&&<div className="empty-state">No se pudieron cargar las conversaciones.</div>}{!isLoading&&!error&&!conversations.length&&<div className="empty-state"><Respi mood="sleeping"/>{term||filter!=='Todas'||lineId?'Ningún chat coincide.':'Todo en calma. Respi se echó una siestita.'}</div>}{conversations.map((c,i)=><Button key={c.id} variant="ghost" className={`conversation-row ${selected?.id===c.id?'selected':''}`} onClick={()=>{openChat(c.id);setDetailTab('Análisis');}}><span className={`contact-avatar avatar-tone-${i%4}`}>{initials(c.name)}</span><span className="conversation-row-content"><span className="conversation-name-row"><strong>{c.name}</strong><time>{c.time}</time></span><span className="message-preview">{!c.waiting&&<CheckCheck size={14}/>}<span>{c.preview}</span>{c.unread>0&&<em>{c.unread}</em>}</span><span className="conversation-meta"><StageBadge stage={c.stage}/>{c.waiting?<span className="wait-label"><Clock3 size={11}/>{c.minutes} min</span>:<span className="assigned-label">{c.advisor}</span>}</span></span></Button>)}{conversations.length<total&&<Button variant="ghost" size="sm" className="load-more" onClick={()=>setLimit(l=>l+PAGE)}>Cargar más</Button>}</div><div className="list-footer"><ShieldCheck size={13}/><span>Conversaciones protegidas</span><span>{conversations.length} de {total}</span></div></section>
  {selected?<><section className={`chat-column ${!mobileChat?'mobile-chat-hidden':''}`}><header className="chat-header"><Button className="mobile-back" variant="ghost" size="icon" title="Volver a conversaciones" onClick={()=>openChat()}><ArrowLeft/></Button><span className="contact-avatar avatar-tone-0">{initials(selected.name)}</span><div className="chat-header-name"><strong>{selected.name}</strong><span>{selected.phone}</span></div><div className="chat-header-tools"><CallButton key={selected.id} chat={selected} size={18}/><Button variant="ghost" size="icon" title="Buscar en la conversación" onClick={()=>document.querySelector<HTMLInputElement>('#conversation-search')?.focus()}><Search size={18}/></Button><Button variant="ghost" size="icon" title="Mostrar u ocultar el panel de Respi y del cliente" aria-label="Mostrar u ocultar el panel de Respi y del cliente" onClick={details.toggle}><PanelRight size={18}/></Button></div></header><div className="chat-context"><span><span className="mini-avatar">{selected.advisor.charAt(0)}</span>{selected.advisor}<ChevronDown size={12}/></span><StageBadge stage={selected.stage}/><span className="context-line">Línea {selected.advisor}{user&&` · ${lines.find(l=>l.id===selected.lineId)?.status==='online'?'conectada':'sin conexión'}`}</span></div><div className="chat-messages" ref={chatRef} onScroll={e=>{const el=e.currentTarget;atEnd.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}}><div className="privacy-note"><ShieldCheck size={12}/>Esta conversación está protegida y es privada.</div>{hasOlder&&<Button variant="ghost" size="sm" className="load-more" onClick={()=>{atEnd.current=false;setOlder({chat:selected.id,limit:messageLimit+PAGE});}}>Ver mensajes anteriores</Button>}{loadingMessages&&<div className="chat-date">Cargando mensajes…</div>}{messagesError&&<div className="chat-date">No se pudieron cargar los mensajes.</div>}{messages.map((m,i)=><Fragment key={m.key}>{m.day!==messages[i-1]?.day&&<div className="chat-date">{m.day}</div>}<div className={`message-bubble ${m.out?'outgoing':'incoming'} ${m.ack===-1?'not-sent':''}`}><p>{m.body}</p><span className="message-time">{m.time}{m.out&&!m.call&&<Ticks ack={m.ack}/>}</span>{m.ack===-1&&!viewAs&&<button type="button" className="rewrite" onClick={()=>{setNoteMode(false);drafts.set('reply',m.body);}}>Pasar al cuadro de texto</button>}</div></Fragment>)}<div className="activity-marker"><Clock3 size={12}/>{selected.waiting?`Cliente esperando hace ${selected.minutes} minutos`:'Última actividad registrada'}</div></div>{canEdit&&<InventoryStrip key={`inventario-${selected.id}`} messages={messages.filter(m=>!m.out).map(m=>m.body).reverse()}/>}{viewAs?<div className="view-as-note"><ShieldCheck size={14}/>Solo lectura: estás viendo la Bandeja de {viewAs.name}.</div>:<div className="composer"><div className="composer-tabs"><Button size="sm" variant="ghost" className={!noteMode?'active':''} onClick={()=>setNoteMode(false)}>Respuesta</Button><Button size="sm" variant="ghost" className={noteMode?'active':''} onClick={()=>setNoteMode(true)}>Nota interna</Button>{canEdit&&!(details.open&&showRespi)&&<RespiStatus chatId={selected.id} onOpen={()=>details.show('respi')}/>}<span><ShieldCheck size={11}/>{noteMode?'Solo visible para el equipo':blocked??'Se envía por WhatsApp'}</span></div><textarea aria-label={noteMode?'Escribir nota interna':'Escribir respuesta'} placeholder={noteMode?'Escribe una nota para tu equipo…':'Escribe un mensaje…'} value={text} maxLength={MAX_TEXT} onChange={e=>{if(e.target.value==='/'&&!noteMode){drafts.set(mode,'');setQuickOpen(true);return;}drafts.set(mode,e.target.value);}} onKeyDown={e=>{const quick=quickBody(text);if(quick&&(e.key==='Enter'||e.key==='Tab')&&!e.shiftKey){e.preventDefault();drafts.set(mode,quick);return;}if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&(noteMode||!blocked)){e.preventDefault();submit();}}}/><div className="composer-tools"><div><Button variant="ghost" size="icon" title="Añadir emoji" onClick={()=>drafts.set(mode,text+' 😊')}><Smile size={18}/></Button>{MEDIA_READY&&<><Button variant="ghost" size="icon" title="Adjuntos" disabled><Paperclip size={18}/></Button><Button variant="ghost" size="icon" title="Nota de voz" disabled><Mic size={18}/></Button></>}<span className="composer-divider"/><QuickRepliesMenu open={quickOpen} onOpenChange={setQuickOpen} onPick={(body)=>{drafts.set(mode,body);setTimeout(()=>document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(),0);}}/></div><Button size="sm" disabled={!text.trim()||(noteMode?savingNote:!!blocked)} title={noteMode?undefined:blocked} onClick={submit}>{noteMode?'Guardar nota':'Enviar'}<Send size={14}/></Button></div></div>}</section>
  <aside className={`client-column ${details.className} ${mobileChat?'':'mobile-chat-hidden'}`} aria-label="Respi e información del cliente"><div className="client-panel-header">{hasRespi?<div className="panel-tabs" role="tablist"><button type="button" role="tab" aria-selected={showRespi} onClick={()=>details.show('respi')}><Sparkles size={14}/>Respi</button><button type="button" role="tab" aria-selected={!showRespi} onClick={()=>details.show('cliente')}><UserRound size={14}/>Cliente</button></div>:<strong>Información del cliente</strong>}<Button variant="ghost" size="icon" title="Ocultar el panel" aria-label="Ocultar el panel" onClick={details.close}><X size={16}/></Button></div>{hasRespi&&<div className="respi-tab" hidden={!showRespi}>{canEdit&&<AiDraft key={selected.id} chatId={selected.id} blocked={blocked} onUse={t=>{setNoteMode(false);const now=drafts.get('reply').trim();drafts.set('reply',now?`${now}\n${t}`:t);toComposer();}} onWrite={toComposer}/>}</div>}<div className="client-info" hidden={showRespi}><div className="client-profile"><span className="contact-avatar large-avatar avatar-tone-0">{initials(selected.name)}</span><strong>{selected.name}</strong><span>{selected.phone}</span><div>{selected.temperature&&<span className="intent-badge"><Flame size={12}/>{selected.temperature==='caliente'?'Alta intención':selected.temperature==='tibio'?'Interesado':'Contacto frío'}</span>}<span className="client-type">Cliente</span></div></div><div className="client-data"><div><UserRound/><span>Asesor asignado</span>{canEdit?<AssignSelect key={selected.id} chat={selected}/>:<strong>{nameOf(selected.assignedTo)}</strong>}</div><div><MapPin/><span>Ciudad</span><strong>{selected.city}</strong></div><div><Mail/><span>Correo</span><strong className={selected.email?'':'muted-value'}>{selected.email??NO_DATA}</strong></div><div><Tag/><span>Etiquetas</span></div><div className="tags-row">{selected.tags.map(t=><span key={t}>{t}</span>)}{canEdit&&<Button variant="ghost" size="icon" title="Editar etiquetas" onClick={()=>setSheet(selected.contactId)}><Plus size={12}/></Button>}</div><Button variant="outline" size="sm" className="w-full" onClick={()=>setSheet(selected.contactId)}>{canEdit?'Editar ficha del cliente':'Ver ficha del cliente'}</Button></div><div className="client-tabs">{['Análisis','Tareas','Llamadas','Notas','Actividad'].map(t=><Button key={t} variant="ghost" size="sm" className={detailTab===t?'active':''} onClick={()=>setDetailTab(t)}>{t}</Button>)}</div>{detailTab==='Análisis'?<ClientAnalysis c={selected} onStage={canEdit&&mayChangeStage(selected.assignedTo,{id:user?.id??'',manager:role==='admin'||role==='supervisor'},org?.respi?.advisorId??null)?changeStage:undefined}/>:detailTab==='Tareas'?<div className="client-notes"><h2><ListTodo size={15}/>Seguimientos</h2><TaskPanel view={{chatId:selected.id}} chat={{id:selected.id,name:selected.name}}/></div>:detailTab==='Llamadas'?<div className="client-notes"><h2><PhoneCall size={15}/>Llamadas</h2><CallHistory key={selected.id} chat={selected}/></div>:detailTab==='Notas'?<div className="client-notes"><h2><NotebookPen size={15}/>Notas del equipo</h2>{notes.length?notes.map((n,i)=><NoteBody key={i} body={n}/>):<p className="text-muted-foreground">Sin notas todavía.</p>}{!viewAs&&<><textarea aria-label="Nueva nota" placeholder="Añadir nota interna…" value={note} onChange={e=>drafts.set('panel-note',e.target.value)}/><Button size="sm" disabled={!note.trim()||savingNote} onClick={()=>void addNote('panel-note')}>Guardar nota</Button></>}</div>:<div className="client-notes"><h2><History size={15}/>Historial de etapas</h2><StageHistory chatId={selected.id}/></div>}<div className="client-bottom"><ListTodo size={15}/><span>Seguimientos</span>{canEdit&&<button type="button" onClick={()=>setNewTask(true)}><Plus size={13}/>Nuevo</button>}</div></div></aside></>:<div className="empty-chat"><Respi mood="sleeping"/><h2>Tu próxima conversación empieza aquí</h2><p>Selecciona una conversación.</p></div>}
 </div>{stageDialog}{sheet&&<ClientSheet contactId={sheet} onClose={()=>setSheet(null)}/>}{newTask&&selected&&<TaskDialog chat={{id:selected.id,name:selected.name}} onClose={()=>setNewTask(false)}/>}</main>;
}
const WIDE = '(min-width: 1101px)';
type Panel = 'respi' | 'cliente';
/**
 * Panel lateral, con Respi o con la ficha del cliente. En pantallas anchas está abierto hasta que la persona lo cierra, y se recuerda.
 * En las angostas ocupa el lugar de la lista de chats, así que empieza cerrado. Sin decisión, lo resuelve el CSS.
 */
function useDetails() {
 const [open, setOpen] = useState<boolean | null>(null); const [panel, setPanel] = useState<Panel>('respi');
 useEffect(() => {
  const wide = window.matchMedia(WIDE);
  const settle = () => setOpen(wide.matches ? localStorage.getItem('respondo-ficha') !== '0' : false);
  if (localStorage.getItem('respondo-panel') === 'cliente') setPanel('cliente');
  settle(); wide.addEventListener('change', settle); return () => wide.removeEventListener('change', settle);
 }, []);
 const set = (next: boolean) => { setOpen(next); if (window.matchMedia(WIDE).matches) localStorage.setItem('respondo-ficha', next ? '1' : '0'); };
 const show = (next: Panel) => { setPanel(next); localStorage.setItem('respondo-panel', next); set(true); };
 return { open: !!open, panel, show, className: open === null ? '' : open ? 'details-open' : 'details-closed', close: () => set(false), toggle: () => set(!open) };
}
export function useDebounced(value: string) {
 const [settled, setSettled] = useState(value);
 useEffect(() => { const timer = setTimeout(() => setSettled(value), 300); return () => clearTimeout(timer); }, [value]);
 return settled;
}
/** Envío manual. `blocked` explica por qué no se puede enviar ahora; el servidor lo vuelve a comprobar todo. */
function useSend(chat: Conversation | undefined, limit: number) {
 const { user } = useAuth(); const client = useQueryClient(); const request = useServerFn(sendWhatsapp); const paused = useSendingPaused(); const line = useLines().find(l => l.id === chat?.lineId);
 const blocked = !user || !line || paused === undefined ? 'Comprobando la línea…' : paused ? 'El administrador pausó los envíos' : !line.sendEnabled ? 'Envíos desactivados en esta línea' : line.status !== 'online' ? 'La línea no está conectada' : chat?.doNotContact ? 'Este cliente pidió no ser contactado' : undefined;
 /** Devuelve false solo si es seguro que el mensaje no salió y no quedó en el chat. */
 async function send(text: string) {
  if (!chat || blocked) return false;
  const clientId = crypto.randomUUID(); const key = messagesKey(chat.id, user?.id, limit);
  const now = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' });
  const bubble: ChatMessage = { key: clientId, body: text, out: true, time: now, day: 'Hoy', ack: 0 };
  await client.cancelQueries({ queryKey: key });
  client.setQueryData<{ messages: ChatMessage[]; hasOlder: boolean }>(key, old => ({ hasOlder: old?.hasOlder ?? false, messages: [...(old?.messages ?? []), bubble] }));
  const r = await request({ data: { conversationId: chat.id, clientId, text } }).catch(() => ({ ok: false as const, unknown: true, error: 'Se perdió la conexión. No lo repitas todavía: si salió, aparecerá como enviado.' }));
  // Salió: la burbuja pasa a "Enviado" al instante, sin esperar a releer el chat.
  if (r.ok) {
   client.setQueryData<{ messages: ChatMessage[]; hasOlder: boolean }>(key, old => old && { ...old, messages: old.messages.map(m => m.key === clientId && !m.ack ? { ...m, ack: 1 } : m) });
   void client.invalidateQueries({ queryKey: ['crm-messages', chat.id] }); void client.invalidateQueries({ queryKey: ['crm-conversations'] });
   return true;
  }
  await client.invalidateQueries({ queryKey: ['crm-messages', chat.id] }); void client.invalidateQueries({ queryKey: ['crm-conversations'] });
  toast.error(r.error);
  return !!r.unknown || !!client.getQueryData<{ messages: ChatMessage[] }>(key)?.messages.some(m => m.key === clientId);
 }
 return { send, blocked };
}
function Ticks({ ack }: { ack: number | null }) {
 const [label, Icon] = ack === -1 ? ['No enviado', CircleAlert] as const : !ack ? ['Enviando', Clock3] as const : ack === 1 ? ['Enviado', Check] as const : ack === 2 ? ['Entregado', CheckCheck] as const : ['Leído', CheckCheck] as const;
 return <span className={`ticks ${ack !== null && ack >= 3 ? 'read' : ''}`} title={label}><Icon size={14} aria-label={label}/>{ack === -1 && label}</span>;
}
function ClientAnalysis({ c, onStage }: { c: Conversation; onStage: ((chat: Conversation, stage: string | null) => void) | undefined }) {
 const level = c.score === null ? null : c.score >= 60 ? 'alta' : c.score >= 35 ? 'media' : 'baja';
 return <div className="client-analysis"><div className="analysis-section"><h3><Sparkles size={15}/>Análisis de conversación<span>{c.byAi ? 'IA' : 'Reglas'}</span></h3>
  <div className="analysis-stage"><span>Etapa actual</span>{onStage ? <StageSelect chat={c} onChange={(_, stage) => onStage(c, stage)}/> : <StageBadge stage={c.stage}/>}</div>
  {c.manualStage && <div className="manual-stage"><span>Puesta a mano</span>{onStage && <button type="button" onClick={() => onStage(c, null)}>Volver a automática</button>}</div>}
  <div className="evidence">{c.stageEvidence ?? 'Sin datos sobre el motivo de esta etapa'}</div>
  <AnalysisProperty label="Resumen" value={c.summary ?? NO_DATA}/>
  <AiReview c={c}/>
  <AnalysisProperty label="Producto de interés" value={interestLabel(c)}/>
  <AnalysisProperty label="Precio cotizado" value={pricesLabel(c)}/>
  {(c.wholesale || c.ad) && <AnalysisProperty label="Tipo de cliente" value={[c.wholesale ? 'Mayorista' : 'Al detal', c.ad && `llegó por el anuncio «${c.ad}»`].filter(Boolean).join(' · ')}/>}
  <AnalysisProperty label="Forma de pago" value={c.payments.join(', ') || NO_DATA}/>
  <div className="opportunity-heading"><span>Puntaje de oportunidad</span><strong>{c.score === null ? NO_DATA : <>{c.score}<small>/100</small></>}</strong></div>
  {c.score !== null && <><div className="opportunity-track"><progress max={100} value={c.score}/></div><span className="opportunity-caption"><Flame size={11}/>Oportunidad {level}</span></>}
 </div></div>;
}
/** Lo que leyó la IA en este chat, y el botón para pedirlo. Nunca le escribe al cliente. */
function AiReview({ c }: { c: Conversation }) {
 const { user } = useAuth(); const request = useServerFn(reviewChat); const client = useQueryClient(); const [busy, setBusy] = useState(false);
 async function run() {
  setBusy(true); const r = await request({ data: { conversationId: c.id } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' })); setBusy(false);
  if (!r.ok) { toast.error(r.error); return; }
  toast.success('Chat revisado'); void client.invalidateQueries({ queryKey: ['crm-conversations'] });
 }
 return <div className="ai-review">{c.review && <><AnalysisProperty label="Según la IA" value={c.review.summary}/>{c.review.next && <AnalysisProperty label="Siguiente paso" value={c.review.next}/>}{c.temperature && <AnalysisProperty label="Temperatura" value={c.temperature}/>}{c.review.stale && <p>Llegaron mensajes después de esta revisión.</p>}</>}
  {user && <Button variant="outline" size="sm" disabled={busy} onClick={() => void run()}>{busy ? 'Revisando…' : c.review ? 'Revisar otra vez con IA' : 'Revisar con IA'}</Button>}</div>;
}
function AnalysisProperty({ label, value }: { label: string; value: string }) { return <div className="analysis-property"><span>{label}</span><strong className={value === NO_DATA ? 'muted-value' : ''}>{value}</strong></div>; }
