import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, KeyRound, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { OFFLINE } from '@/lib/commerce';
import { analyzeAd, compareAds, getReview, getReviews, removeAd, saveGeminiKey, suggestAd } from '@/lib/ads.functions';
import { FEED_CHARS, REELS_CHARS, TITLE_FACEBOOK } from '@/lib/ads/copy';
import { geminiKeyInput, type Comparison, type Review, type ReviewList, type Suggestion } from '@/lib/ads/input';
import { capture, fileProblem, glimpse, isImage, MediaError, shrink } from '@/lib/ads/measure';
import { ANGLES, FUNNEL_STAGES, KEY_FORMATS, META_BUTTONS, STYLES } from '@/lib/ads/tables';
import { adForm, PLACEMENTS, type AdForm } from '@/lib/ads/types';
import { useAuth } from '@/lib/crm/auth';
import { shortDate } from '@/lib/crm/commerce';
import { AdReport, cap, ScoreMark, Tips } from './ads-report';
import { Respi } from './respi';

const EMPTY: AdForm = { objetivo: 'ventas', perfil: 'auto', tipo_cliente: 'cliente_final', marca: 'ALVAGARA', producto: '', perfil_comprador: '', texto_principal: '', titulo: '', boton: '', keywords: [], ubicaciones: [...PLACEMENTS], origen: null };
type View = { at: 'nuevo' } | { at: 'lista' } | { at: 'informe'; review: Review } | { at: 'comparar'; data: Comparison };

export function Ads() {
  const { user, profileReady, role } = useAuth(); const load = useServerFn(getReviews); const open = useServerFn(getReview); const client = useQueryClient(); const [view, setView] = useState<View>({ at: 'nuevo' }); const [limit, setLimit] = useState(30);
  const { data, error } = useQuery({ queryKey: ['crm-ads', user?.id, limit], enabled: !!user && profileReady && role === 'admin', queryFn: async () => { const r = await load({ data: { limit } }); if (!r.ok) throw new Error(r.error); return r.data; } });
  const refresh = () => void client.invalidateQueries({ queryKey: ['crm-ads'] });
  async function show(id: string) { const r = await open({ data: { id } }).catch(() => OFFLINE); if (r.ok) setView({ at: 'informe', review: r.data }); else toast.error(r.error); }
  const top = useRef<HTMLElement>(null); useEffect(() => { top.current?.scrollIntoView?.({ block: 'start' }); }, [view.at]);
  const deep = view.at === 'informe' || view.at === 'comparar';
  return <main ref={top} className="standard-page pieza-page">
    <div className="page-heading"><div><h1>Anuncios</h1><p>Revisa tu anuncio antes de publicarlo en Facebook e Instagram y mira qué cambiar.</p></div></div>
    {error ? <p role="alert">{error.message}</p> : !data ? <div className="empty-state"><Respi mood="loading"/>Cargando…</div> : <>
      {!data.guardar && <p className="settings-message">Puedes analizar anuncios, pero no se guardan: falta crear la tabla en la base. El mensaje para Lovable está en docs/PUESTA_EN_MARCHA.md, «Anuncios».</p>}
      {deep ? <Button variant="ghost" size="sm" onClick={() => setView({ at: data.filas.length ? 'lista' : 'nuevo' })}><ArrowLeft size={15}/>Volver</Button>
        : <div className="task-filters" role="group" aria-label="Sección">{([['nuevo', 'Analizar anuncio'], ['lista', `Mis anuncios${data.total ? ` (${data.total})` : ''}`]] as const).map(([k, label]) => <Button key={k} size="sm" variant={view.at === k ? 'secondary' : 'ghost'} aria-pressed={view.at === k} onClick={() => setView({ at: k })}>{label}</Button>)}</div>}
      {/* El formulario sigue montado: al volver de un informe conserva lo escrito y el archivo. */}
      <div hidden={view.at !== 'nuevo'}>{data.clave ? <NewAd onDone={(review) => { setView({ at: 'informe', review }); refresh(); }}/> : <p className="settings-message">Para analizar anuncios, conecta Gemini aquí abajo. La clave tiene un plan gratuito.</p>}</div>
      {view.at === 'lista' && <MyAds data={data} onOpen={(id) => void show(id)} onCompare={(c) => setView({ at: 'comparar', data: c })} onMore={() => setLimit(Math.min(200, limit + 50))} onChange={refresh}/>}
      {view.at === 'informe' && <AdReport review={view.review} ads={data.anuncios} onChange={(review) => { setView({ at: 'informe', review }); refresh(); }}/>}
      {view.at === 'comparar' && <Compared c={view.data}/>}
      {!deep && <KeyForm connected={data.clave} onSaved={refresh}/>}
    </>}
  </main>;
}

// ---------- Analizar ----------
const STEPS: [number, string][] = [[0.8, 'Midiendo la imagen, la luz y el ritmo…'], [1, 'Preparando las imágenes y el audio…'], [2, 'La IA lee el anuncio. Suele tardar menos de un minuto…']];
function NewAd({ onDone }: { onDone: (r: Review) => void }) {
  const suggest = useServerFn(suggestAd); const analyze = useServerFn(analyzeAd); const [file, setFile] = useState<File | null>(null); const [form, setForm] = useState<AdForm>(EMPTY); const [words, setWords] = useState(''); const [auto, setAuto] = useState<Set<string>>(new Set()); const touched = useRef(new Set<string>()); const turn = useRef(0);
  const [hint, setHint] = useState(''); const [filling, setFilling] = useState(false); const [odd, setOdd] = useState<string[]>([]); const [error, setError] = useState(''); const [done, setDone] = useState<number | null>(null); const [over, setOver] = useState(false); const busy = done !== null;
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]); useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const set = <K extends keyof AdForm>(k: K, v: AdForm[K]) => { touched.current.add(k); setAuto((a) => { const n = new Set(a); n.delete(k); return n; }); setForm((f) => ({ ...f, [k]: v })); };
  async function pick(f: File | undefined) {
    if (!f || busy) return; const problem = fileProblem(f); setError(problem); if (problem) return; const mine = ++turn.current; setFile(f); setOdd([]); setHint(''); setFilling(true);
    try {
      const frames = await glimpse(f); if (mine !== turn.current) return; const r = await suggest({ data: { video: !isImage(f), frames } }).catch(() => OFFLINE); if (mine !== turn.current) return; if (!r.ok) { setHint(`Sin sugerencias: ${r.error} Puedes llenar los campos tú.`); return; }
      // Nunca cambia lo que la persona ya escribió.
      const s: Suggestion = r.data, free = (['producto', 'perfil_comprador', 'texto_principal', 'titulo', 'boton', 'tipo_cliente', 'objetivo'] as const).filter((k) => !touched.current.has(k) && s[k]); const kw = !touched.current.has('keywords') && s.keywords.length > 0;
      setForm((old) => ({ ...old, ...Object.fromEntries(free.map((k) => [k, s[k]])) })); if (kw) setWords(s.keywords.join(', ')); setAuto(new Set([...free, ...(kw ? ['keywords'] : [])])); setOdd(s.datos_no_verificados); setHint('Listo. Revisa lo que sugirió la IA y corrige lo que haga falta.');
    } catch (e) { if (mine === turn.current) { setHint(''); setError(e instanceof MediaError ? e.message : 'No se pudo leer el archivo.'); setFile(null); } }
    finally { if (mine === turn.current) setFilling(false); }
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!file || busy) return; const parsed = adForm.safeParse({ ...form, keywords: words.split(',').map((x) => x.trim()).filter(Boolean) }); if (!parsed.success) { setError(parsed.error.issues[0]?.path[0] === 'keywords' ? 'Las palabras clave: máximo 20, de hasta 40 letras cada una.' : parsed.error.issues[0]?.message ?? 'Revisa los datos.'); return; }
    setError(''); setDone(0); setFilling(false); turn.current++;
    try {
      const { medido, frames, audio } = await capture(file, setDone); setDone(1.5); const vistas = await shrink(frames, frames.map((x) => x.segundo));
      const r = await analyze({ data: { medido, form: parsed.data, frames, audio, vistas } }).catch(() => OFFLINE); if (r.ok) onDone(r.data); else setError(r.error);
    } catch (x) { setError(x instanceof MediaError ? x.message : 'No se pudo analizar este archivo. Intenta exportarlo en MP4 (H.264).'); } finally { setDone(null); }
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void pick(e.dataTransfer.files[0]); }; const by = (k: string) => auto.has(k) && <em className="by-ai">sugerido por la IA</em>; const over_ = (n: number, max: number) => <small className={n > max ? 'over' : ''}>{n} de {max}</small>;
  return <form className="pieza-form" onSubmit={(e) => void submit(e)}><fieldset disabled={busy}>
    <label className={`pieza-drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}><input type="file" className="sr-only" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,image/jpeg,image/png,image/webp" aria-label="Video o imagen del anuncio" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }}/>
      {file ? <>{isImage(file) ? <img src={url} alt=""/> : <video src={url} muted playsInline preload="metadata"/>}<span><strong>{file.name}</strong><small>{(file.size / 1048576).toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB · Toca para cambiarlo</small></span></> : <><Upload size={22}/><span><strong>Arrastra tu video o imagen, o toca para elegirlo</strong><small>Video MP4, MOV o WebM, hasta 100 MB y 5 minutos. Imagen JPG, PNG o WebP, hasta 30 MB.</small></span></>}</label>
    {filling && <div role="status" className="pieza-filling"><Respi mood="loading"/><div><strong>Respi está leyendo tu anuncio…</strong><small>Va a llenar los campos vacíos. Tarda unos segundos y puedes escribir mientras tanto.</small><span className="pieza-bar" aria-hidden="true"/></div></div>}
    {hint && <p role="status" className="pieza-hint">{hint}</p>}{odd.length > 0 && <p className="pieza-odd">Comprueba esto antes de publicarlo, no se ve en el anuncio: {odd.join('; ')}.</p>}
    <div className="pieza-grid">
      <label><span>¿Para qué es el anuncio? {by('objetivo')}</span><select value={form.objetivo} onChange={(e) => set('objetivo', e.target.value as AdForm['objetivo'])}><option value="ventas">Vender: que escriban o compren</option><option value="reconocimiento">Dar a conocer la marca</option><option value="clientes_potenciales">Conseguir contactos con formulario</option></select></label>
      <label><span>¿A quién le vendes? {by('tipo_cliente')}</span><select value={form.tipo_cliente} onChange={(e) => set('tipo_cliente', e.target.value as AdForm['tipo_cliente'])}><option value="cliente_final">Cliente final: compra para usarlo</option><option value="mayorista">Distribuidor o mayorista: compra para revender</option></select></label>
      <label><span>¿Qué vendes? {by('producto')}</span><input maxLength={200} placeholder="iPhone 15 de 128 GB" value={form.producto} onChange={(e) => set('producto', e.target.value)}/></label>
      <label><span>Nombre de tu marca</span><input maxLength={60} value={form.marca} onChange={(e) => set('marca', e.target.value)}/></label>
      <label className="wide"><span>¿A quién se lo quieres vender? {by('perfil_comprador')}</span><textarea rows={2} maxLength={500} placeholder="Si lo dejas vacío: personas con poder adquisitivo que compran por impulso" value={form.perfil_comprador} onChange={(e) => set('perfil_comprador', e.target.value)}/></label>
      <label className="wide"><span>Texto principal {by('texto_principal')}</span><textarea rows={3} maxLength={2200} value={form.texto_principal} onChange={(e) => set('texto_principal', e.target.value)}/>{over_(form.texto_principal.length, FEED_CHARS)}<small>En Reels solo se leen las primeras {REELS_CHARS} letras.</small></label>
      <label><span>Título {by('titulo')}</span><input maxLength={255} value={form.titulo} onChange={(e) => set('titulo', e.target.value)}/>{over_(form.titulo.length, TITLE_FACEBOOK)}</label>
      <label><span>Botón {by('boton')}</span><select value={form.boton} onChange={(e) => set('boton', e.target.value)}><option value="">Elige el botón</option>{META_BUTTONS.map((b) => <option key={b}>{b}</option>)}</select></label>
      <label className="wide"><span>Palabras que deberían verse en el anuncio {by('keywords')}</span><input maxLength={900} placeholder="iPhone 15, garantía, cuotas" value={words} onChange={(e) => { touched.current.add('keywords'); setAuto((a) => { const n = new Set(a); n.delete('keywords'); return n; }); setWords(e.target.value); }}/></label>
    </div>
    <details className="pieza-more"><summary>Campaña y archivo</summary><div className="pieza-grid">
      {form.objetivo === 'ventas' && form.tipo_cliente === 'cliente_final' && <label>¿Qué tipo de anuncio de ventas es?<select value={form.perfil} onChange={(e) => set('perfil', e.target.value as AdForm['perfil'])}><option value="auto">Que lo decida la IA según el tema</option><option value="respuesta_directa">Vender ya: producto, precio, «escríbenos»</option><option value="confianza">Dar confianza: garantía, tienda, clientes</option></select></label>}
      <label>¿De dónde sale este archivo?<select value={form.origen ?? ''} onChange={(e) => set('origen', (e.target.value || null) as AdForm['origen'])}><option value="">Detectarlo por el nombre</option><option value="master_upload">Es el original que voy a subir</option><option value="downloaded_copy">Lo descargué de una red social</option><option value="forwarded_chat">Me lo enviaron por WhatsApp</option></select></label>
      <fieldset className="pieza-places"><legend>¿Dónde saldrá?</legend>{PLACEMENTS.map((p) => <label key={p}><input type="checkbox" checked={form.ubicaciones.includes(p)} onChange={(e) => set('ubicaciones', PLACEMENTS.filter((x) => (x === p ? e.target.checked : form.ubicaciones.includes(x))))}/>{p[0]!.toUpperCase() + p.slice(1)}</label>)}</fieldset></div></details>
    {error && <div role="alert" className="form-error">{error}</div>}
    <div className="pieza-submit"><Button type="submit" disabled={!file}>{busy ? 'Analizando…' : 'Analizar anuncio'}</Button>{busy && <div role="status"><progress max={1} {...(done < 1 ? { value: done } : {})}/><small>{STEPS.find(([n]) => done < n)?.[1]}</small></div>}</div>
    <p className="text-muted-foreground">El video se mide en tu computador. A Gemini solo van unas imágenes, el audio y estos campos. Con la clave gratuita, Google puede usarlos para mejorar sus productos.</p>
  </fieldset></form>;
}

// ---------- Mis anuncios ----------
const FATIGUE: Record<string, string> = { vigilar: 'Vigilar', fatiga: 'Cansado: cámbialo' };
function MyAds({ data, onOpen, onCompare, onMore, onChange }: { data: ReviewList; onOpen: (id: string) => void; onCompare: (c: Comparison) => void; onMore: () => void; onChange: () => void }) {
  const compare = useServerFn(compareAds); const remove = useServerFn(removeAd); const [marked, setMarked] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [gone, setGone] = useState<ReviewList['filas'][number] | null>(null);
  async function run() { setBusy(true); const r = await compare({ data: { ids: marked } }).catch(() => OFFLINE); setBusy(false); if (r.ok) onCompare(r.data); else toast.error(r.error); }
  async function erase() { if (!gone) return; setBusy(true); const r = await remove({ data: { id: gone.id } }).catch(() => OFFLINE); setBusy(false); if (!r.ok) { toast.error(r.error); return; } setMarked(marked.filter((x) => x !== gone.id)); setGone(null); toast.success('Análisis eliminado'); onChange(); }
  if (!data.filas.length) return <p className="settings-message">{data.guardar ? 'Todavía no has analizado anuncios. Cuando lo hagas, quedan aquí para compararlos.' : 'El historial aparece cuando la tabla esté creada.'}</p>;
  return <section className="pieza-list"><div className="pieza-listhead"><p>Marca dos o más para saber si Meta los verá como anuncios distintos.</p><Button size="sm" disabled={marked.length < 2 || marked.length > 20 || busy} onClick={() => void run()}>Comparar{marked.length > 1 ? ` ${marked.length}` : ''}</Button></div>
    <ul>{data.filas.map((a) => <li key={a.id}><input type="checkbox" aria-label={`Comparar ${a.archivo}`} checked={marked.includes(a.id)} onChange={(e) => setMarked(e.target.checked ? [...marked, a.id] : marked.filter((x) => x !== a.id))}/>
      <button type="button" className="pieza-item" onClick={() => onOpen(a.id)}>{a.miniatura ? <img src={`data:image/jpeg;base64,${a.miniatura}`} alt=""/> : <span className="pieza-noimg"/>}<span><strong>{a.producto || a.archivo}</strong><small>{a.producto ? `${a.archivo} · ` : ''}{shortDate(a.creado)} · {a.tipo_medio === 'video' ? 'Video' : 'Imagen'} {a.aspecto}{a.etapa ? ` · ${cap(a.etapa)}` : ''}{a.parcial ? ' · sin lectura de la IA' : ''}</small></span>{FATIGUE[a.fatiga] && <em className="tag-late">{FATIGUE[a.fatiga]}</em>}<ScoreMark score={a.score}/></button>
      <Button variant="ghost" size="icon" title="Eliminar" aria-label={`Eliminar el análisis de ${a.archivo}`} onClick={() => setGone(a)}><Trash2 size={15}/></Button></li>)}</ul>
    {data.filas.length < data.total && data.filas.length < 200 && <Button variant="outline" size="sm" className="load-more" onClick={onMore}>Ver más</Button>}
    {data.calibracion.length > 0 && <div className="pieza-block"><h2>Qué funciona en tu cuenta</h2><ul className="pieza-lines">{data.calibracion.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    <Dialog open={!!gone} onOpenChange={(o) => { if (!o && !busy) setGone(null); }}><DialogContent><DialogHeader><DialogTitle>Eliminar este análisis</DialogTitle><DialogDescription>Se borra el informe de {gone?.archivo} y sus resultados. No se puede deshacer. Tu archivo y tu anuncio en Meta no cambian.</DialogDescription></DialogHeader><DialogFooter className="gap-2"><Button variant="outline" disabled={busy} onClick={() => setGone(null)}>Cancelar</Button><Button variant="destructive" disabled={busy} onClick={() => void erase()}>Eliminar</Button></DialogFooter></DialogContent></Dialog>
  </section>;
}

function Compared({ c }: { c: Comparison }) {
  const rows = (title: string, all: Record<string, string>, have: Record<string, string[]>) => <div className="pieza-block"><h2>{title}</h2><ul className="pieza-lines">{Object.entries(all).filter(([k]) => have[k]?.length).map(([k, label]) => <li key={k}><strong>{cap(label.split(':')[0]!)}</strong><small>{have[k]!.join(', ')}</small></li>)}</ul></div>;
  return <section className="pieza-report"><div className="pieza-verdict"><strong className="pieza-big">{c.conceptos}</strong><div><h2>{c.conceptos === 1 ? 'Un solo anuncio para Meta' : `${c.conceptos} anuncios distintos para Meta`}</h2><p>Comparaste {c.total}. Los que se parecen mucho compiten por la misma gente.</p></div></div>
    {c.avisos.map((a) => <p key={a} className="settings-message">{a}</p>)}<div className="pieza-block"><h2>Qué hacer</h2><Tips tips={c.recomendaciones}/></div>
    <div className="pieza-block"><h2>Etapas de la compra</h2><ul className="pieza-lines">{Object.entries(FUNNEL_STAGES).map(([k, what]) => <li key={k} className={c.embudo[k]?.length ? 'yes' : 'no'}><strong>{cap(k)}</strong><small>{c.embudo[k]?.length ? c.embudo[k]!.join(', ') : `Falta: ${what}`}</small></li>)}</ul></div>
    <div className="chart-pair">{rows('Razones para comprar', ANGLES, c.angulos)}{rows('Cómo están contados', STYLES, c.estilos)}</div>
    <div className="chart-pair"><div className="pieza-block"><h2>Formatos</h2><ul className="pieza-lines">{[...new Set([...Object.keys(KEY_FORMATS), ...Object.keys(c.formatos)])].map((k) => <li key={k} className={c.formatos[k] ? 'yes' : 'no'}><strong>{k}</strong><small>{c.formatos[k]?.join(', ') ?? `Falta: ${KEY_FORMATS[k]}`}</small></li>)}</ul></div>
      <div className="pieza-block"><h2>A quién le habla cada uno</h2><ul className="pieza-lines">{c.compradores.map((x, i) => <li key={i}><strong>{x.archivo}</strong><small>{x.a_quien}</small></li>)}</ul></div></div>
  </section>;
}

// ---------- Clave ----------
function KeyForm({ connected, onSaved }: { connected: boolean; onSaved: () => void }) {
  const request = useServerFn(saveGeminiKey); const [key, setKey] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function save(value: string | null) { const p = geminiKeyInput.safeParse({ key: value }); if (!p.success) { setError(p.error.issues[0]?.message ?? 'Revisa la clave.'); return; } setError(''); setBusy(true); const r = await request({ data: p.data }).catch(() => OFFLINE); setBusy(false); if (!r.ok) { setError(r.error); return; } setKey(''); toast.success(value ? 'Gemini conectado' : 'Clave eliminada'); onSaved(); }
  return <form className="pieza-key" onSubmit={(e) => { e.preventDefault(); void save(key.trim()); }}><h2><KeyRound size={15}/>Clave de Gemini</h2><p>{connected ? 'Conectada. Se guarda cifrada y no se vuelve a mostrar.' : 'Créala gratis en aistudio.google.com/apikey con tu cuenta de Google y pégala aquí.'}</p>
    <div><input type="password" autoComplete="off" aria-label="Clave de Gemini" placeholder={connected ? 'Escribe otra para reemplazarla' : 'Pega la clave'} value={key} onChange={(e) => setKey(e.target.value)}/><Button type="submit" variant="outline" disabled={busy || !key.trim()}>{busy ? 'Comprobando…' : 'Guardar'}</Button>{connected && <Button type="button" variant="ghost" disabled={busy} onClick={() => void save(null)}>Quitar</Button>}</div>{error && <div role="alert" className="form-error">{error}</div>}</form>;
}
