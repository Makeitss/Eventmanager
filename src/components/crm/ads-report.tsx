// El informe de un anuncio: de lo urgente al detalle.
import { useState, type FormEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Check, Copy, Info, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { OFFLINE } from '@/lib/commerce';
import { dropAdPeriod, linkWhatsappAd, saveAdPeriod, writeAdCopies } from '@/lib/ads.functions';
import { REELS, riskMessage, STORIES } from '@/lib/ads/checks';
import type { Tip } from '@/lib/ads/copy';
import { money, type Evidence } from '@/lib/ads/explain';
import type { Review, Variant } from '@/lib/ads/input';
import { fatigueOf, percent, periodInput, rankingAdvice, ratesOf, type AdPeriod } from '@/lib/ads/results';
import type { FactorScore, State } from '@/lib/ads/score';
import { ANGLES, CUSTOMER_LABELS, RANKING_FIELDS, RANKING_LABELS, THEME_LABELS } from '@/lib/ads/tables';

const tone = (s: number) => (s >= 80 ? 'good' : s >= 60 ? 'fair' : 'poor');
export const ScoreMark = ({ score }: { score: number }) => <span className={`pieza-score ${tone(score)}`} aria-label={`Nota ${score} de 100`}>{Math.round(score)}</span>;
const PRIORITY = { alta: 'Importante', media: 'Después', baja: 'Detalle' } as const;
export const Tips = ({ tips }: { tips: Tip[] }) => <ul className="pieza-lines">{tips.map((t) => <li key={t.mensaje}><em className={`pieza-prio ${t.prioridad}`}>{PRIORITY[t.prioridad]}</em>{t.mensaje}</li>)}</ul>;
const Mark = ({ ok }: { ok: boolean | null }) => (ok === null ? <Info size={14} aria-label="Dato"/> : ok ? <Check size={14} aria-label="Bien"/> : <X size={14} aria-label="Falta"/>);
const Rows = ({ rows }: { rows: Evidence[] }) => <ul className="pieza-rows">{rows.map((r, i) => <li key={i} className={r.ok === null ? '' : r.ok ? 'yes' : 'no'}><Mark ok={r.ok}/><span>{r.texto}</span></li>)}</ul>;
const STATE: Record<State, string> = { funciona: 'Funciona', a_medias: 'A medias', no_funciona: 'No funciona', no_evaluado: 'No aplica' };
/** Las claves van sin tilde ni espacios: «alivio_de_dolor», «consideracion». */
export const cap = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1).replace(/_/g, ' ').replace(/cion\b/g, 'ción');

export function AdReport({ review: r, ads, onChange }: { review: Review; ads: string[]; onChange: (r: Review) => void }) {
  const s = r.score, risky = s.politicas.some((p) => p.nivel === 'alta'); const worst = [...s.factores].filter((f) => f.valor !== null).sort((a, b) => b.puntos_posibles - b.puntos - (a.puntos_posibles - a.puntos)); const alerts = s.archivo.alertas;
  return <section className="pieza-report">
    <div className="pieza-verdict">{r.miniatura && <img src={`data:image/jpeg;base64,${r.miniatura}`} alt=""/>}<ScoreMark score={s.score}/><div><h2>{risky ? 'Corrígelo antes de publicar: Meta podría rechazarlo' : s.score >= 80 ? 'Listo para publicar' : s.score >= 60 ? 'Va bien, con cosas por mejorar' : 'Todavía no lo publiques'}</h2><p>{r.archivo}{r.duracion ? ` · ${Math.round(r.duracion)} s` : ''}. La nota es una estimación para mejorar el anuncio, no una promesa de ventas.</p></div></div>
    {s.avisos.map((a) => <p key={a} className="settings-message">{a}</p>)}
    {s.politicas.length > 0 && <div className="pieza-block danger"><h2>Riesgo de rechazo en Meta</h2><ul className="pieza-lines">{s.politicas.map((p, i) => <li key={i}><strong>{p.nombre}: «{p.frase}»</strong><small>{p.fuente === 'pantalla' ? 'En pantalla' : p.fuente === 'voz' ? 'En la voz' : 'En el texto'}{p.segundo !== null ? `, segundo ${Math.round(p.segundo)}` : ''}. {p.regla}</small><span>{p.arreglo}</span></li>)}</ul></div>}
    <div className="pieza-block"><h2>Qué cambiar</h2>{!s.recomendaciones.length ? <p>Nada importante. Buen trabajo.</p> : <ol className="pieza-todo">{s.recomendaciones.map((x, i) => <li key={x.factor}><details open><summary><em className={`pieza-prio ${x.prioridad}`}>{i === 0 ? 'Primero' : PRIORITY[x.prioridad]}</em><strong>{x.titulo}</strong><small>hasta +{x.impacto_puntos.toLocaleString('es-CO')} puntos</small></summary><p>{x.detectado}</p>{x.pasos.length > 0 && <ul>{x.pasos.map((p) => <li key={p}>{p}</li>)}</ul>}<p className="pieza-why">{x.por_que}</p></details></li>)}</ol>}</div>
    {r.tapados.length > 0 && <Covered r={r}/>}
    {r.reading && <Reading r={r}/>}
    {s.revision_copy && <div className="pieza-block"><h2>Texto del anuncio</h2>{s.revision_copy.visible_en_reels && <p>En Reels se lee: <strong>{s.revision_copy.visible_en_reels}</strong></p>}<Tips tips={s.revision_copy.recomendaciones}/></div>}
    {r.id && <Variants id={r.id}/>}
    <div className="pieza-block"><h2>Por qué sacó {Math.round(s.score)} de 100</h2>{worst[0] && worst[0].puntos_posibles - worst[0].puntos >= 1 && <p>Donde más puntos pierde: {worst[0].nombre.toLowerCase()}.</p>}<ul className="pieza-factors">{s.factores.map((f) => <Factor key={f.factor} f={f}/>)}</ul></div>
    <details className="pieza-block"><summary>Archivo y detalles técnicos</summary><ul className="pieza-lines">{alerts.map((a) => <li key={a.titulo}><strong>{a.titulo}</strong><small>{a.detalle}</small></li>)}{s.formato.riesgos_hipoteticos.map((x, i) => <li key={i}><small>{riskMessage(x)}</small></li>)}{!alerts.length && !s.formato.riesgos_hipoteticos.length && <li>Sin problemas en el archivo.</li>}{r.voz.texto && <li><strong>Lo que dice la voz</strong><small>{r.voz.texto}</small></li>}{s.textos.length > 0 && <li><strong>Texto leído en pantalla</strong><small>{s.textos.map((t) => t.texto).join(' · ')}</small></li>}</ul></details>
    {r.id && <Results r={r} ads={ads} onChange={onChange}/>}
  </section>;
}
function Factor({ f }: { f: FactorScore }) {
  return <li><details><summary><span>{f.nombre}</span><i><b className={f.estado} style={{ width: `${(f.valor ?? 0) * 100}%` }}/></i><small>{f.valor === null ? STATE[f.estado] : `${f.puntos.toLocaleString('es-CO', { maximumFractionDigits: 1 })} de ${f.puntos_posibles.toLocaleString('es-CO', { maximumFractionDigits: 1 })} · ${STATE[f.estado]}`}</small></summary><p className="pieza-why">{f.por_que_importa}</p><Rows rows={f.evidencia}/></details></li>;
}
function Reading({ r }: { r: Review }) {
  const x = r.reading!; const facts: [string, string | null][] = [['Le habla a', x.avatar_detectado], ['Promete', x.beneficio_principal], ['Tipo de cliente', cap(CUSTOMER_LABELS[x.tipo_cliente]!.replace(/ \(.*/, ''))], ['Tema', x.tema && THEME_LABELS[x.tema]!], ['Razón para comprar', x.angulo && cap(ANGLES[x.angulo]!.split(':')[0]!)], ['Emoción', x.emocion_principal && cap(x.emocion_principal)], ['Etapa', cap(x.etapa_embudo)], ['Primer vistazo', x.gancho.descripcion]];
  return <div className="pieza-block"><h2>Cómo lo entiende Meta, según la IA</h2><p>{x.resumen}</p><dl className="pieza-facts">{facts.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>;
}
/** Las zonas rojas son las que cubre la aplicación; en amarillo, el texto que queda debajo. */
function Covered({ r }: { r: Review }) {
  const stories = r.score.formato.zona_evaluada_en === 'Stories', m = stories ? STORIES : REELS; const p = (v: number | undefined) => `${(v ?? 0) * 100}%`;
  return <div className="pieza-block"><h2>Texto que tapa {stories ? 'Stories' : 'Reels'}</h2><p>En rojo, lo que cubren el nombre de la cuenta, el texto y los botones de la aplicación. En amarillo, el texto que nadie va a leer.</p><div className="pieza-covered">{r.tapados.map((t) => <figure key={t.segundo}><div><img src={`data:image/jpeg;base64,${t.data}`} alt={`Momento con texto tapado: ${t.cajas.map((c) => c.texto).join(', ')}`}/><i style={{ inset: `0 0 auto`, height: p(m.arriba) }}/><i style={{ inset: 'auto 0 0', height: p(m.abajo) }}/>{!stories && <><i style={{ left: 0, top: p(m.arriba), bottom: p(m.abajo), width: p(m.izquierda) }}/><i style={{ right: 0, top: p(m.arriba), bottom: p(m.abajo), width: p(m.derecha) }}/></>}{t.cajas.map((c) => <b key={c.texto} style={{ left: p(c.caja[0]), top: p(c.caja[1]), width: p(c.caja[2] - c.caja[0]), height: p(c.caja[3] - c.caja[1]) }}/>)}</div>{r.tipo_medio === 'video' && <figcaption>Segundo {t.segundo.toLocaleString('es-CO')}</figcaption>}</figure>)}</div></div>;
}

// ---------- Textos nuevos ----------
function Variants({ id }: { id: string }) {
  const write = useServerFn(writeAdCopies); const [facts, setFacts] = useState(''); const [n, setN] = useState(3); const [out, setOut] = useState<Variant[]>([]); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function run(e: FormEvent) { e.preventDefault(); setBusy(true); setError(''); const r = await write({ data: { id, cantidad: n, datos: facts } }).catch(() => OFFLINE); setBusy(false); if (r.ok) setOut(r.data); else setError(r.error); }
  const copy = (v: Variant) => void navigator.clipboard.writeText(`${v.texto_principal}\n\nTítulo: ${v.titulo}\nBotón: ${v.boton}`).then(() => toast.success('Texto copiado'), () => toast.error('No se pudo copiar. Selecciónalo a mano.'));
  return <div className="pieza-block"><h2>Textos para este anuncio</h2><form className="pieza-write" onSubmit={(e) => void run(e)}><label>Datos reales que puede usar (opcional)<textarea rows={2} maxLength={1000} placeholder="Garantía de 12 meses; envío a todo el país" value={facts} onChange={(e) => setFacts(e.target.value)}/></label><label>Cuántos<select value={n} onChange={(e) => setN(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((x) => <option key={x}>{x}</option>)}</select></label><Button type="submit" variant="outline" disabled={busy}>{busy ? 'Escribiendo…' : out.length ? 'Escribir otros' : 'Escribir textos'}</Button></form>{error && <div role="alert" className="form-error">{error}</div>}
    {out.length > 0 && <ul className="pieza-variants">{out.map((v, i) => <li key={i}><header><strong>{cap(v.angulo)}</strong><small>{cap(v.etapa)}</small><Button type="button" size="sm" variant="ghost" onClick={() => copy(v)}><Copy size={14}/>Copiar</Button></header><p>{v.texto_principal}</p><p><strong>{v.titulo}</strong> · {v.boton}</p><small>{v.por_que}</small>{v.datos_no_verificados.length > 0 && <p className="pieza-odd">No lo publiques sin comprobar: {v.datos_no_verificados.join('; ')}.</p>}{v.revision.filter((t) => t.prioridad !== 'baja').map((t) => <small key={t.mensaje}>{t.mensaje}</small>)}</li>)}</ul>}</div>;
}

// ---------- Después de publicar ----------
const COUNTS: [keyof AdPeriod, string][] = [['impresiones', 'Impresiones'], ['alcance', 'Alcance'], ['reproducciones_3s', 'Reproducciones de 3 s'], ['thruplays', 'ThruPlays'], ['clics_enlace', 'Clics en el enlace'], ['resultados', 'Resultados'], ['gasto', 'Gasto en pesos']];
const FATIGUE = { sin_datos: '', sano: 'Sigue sano', vigilar: 'Vigílalo', fatiga: 'Está cansado: cámbialo' } as const;
function Results({ r, ads, onChange }: { r: Review; ads: string[]; onChange: (r: Review) => void }) {
  const save = useServerFn(saveAdPeriod); const drop = useServerFn(dropAdPeriod); const link = useServerFn(linkWhatsappAd); const today = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10); const blank = { fecha: today, dias: '7' } as Record<string, string>; const [form, setForm] = useState(blank); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const id = r.id!;
  async function act(work: Promise<{ ok: true; data: Review } | { ok: false; error: string }>, done: string) { setBusy(true); setError(''); const x = await work.catch(() => OFFLINE); setBusy(false); if (!x.ok) { setError(x.error); return false; } toast.success(done); onChange(x.data); return true; }
  async function submit(e: FormEvent) {
    e.preventDefault(); const num = (k: string) => { const t = (form[k] ?? '').replace(/[.\s$]/g, '').replace(',', '.'); return t === '' ? null : Number(t); };
    const p = periodInput.safeParse({ fecha: form['fecha'], dias: num('dias'), ...Object.fromEntries(COUNTS.map(([k]) => [k, num(k)])), ...Object.fromEntries(Object.keys(RANKING_FIELDS).map((k) => [k, form[k] || null])) }); if (!p.success) { const i = p.error.issues[0]; setError(i?.message.startsWith('Invalid') ? 'Escribe solo números.' : i?.message ?? 'Revisa los datos.'); return; }
    if (await act(save({ data: { id, periodo: p.data } }), 'Resultados guardados')) setForm(blank);
  }
  const f = fatigueOf(r.periodos), last = r.periodos.at(-1), show = (v: number | null, as: (n: number) => string) => (v === null ? '—' : as(v));
  return <div className="pieza-block"><h2>Después de publicar</h2><p>Copia aquí los resultados del Administrador de anuncios, una vez por semana. Así sabes cuándo cambiarlo y qué funciona en tu cuenta.</p>
    {last && <>{r.periodos.length > 1 && <p><strong>{FATIGUE[f.estado]}</strong></p>}<ul className="pieza-lines">{f.senales.map((x) => <li key={x}>{x}</li>)}{f.recomendacion && <li>{f.recomendacion}</li>}{rankingAdvice(last).map((a) => <li key={a.nombre}><strong>{a.nombre}</strong><small>{a.texto}{a.pasos.length ? ` ${a.pasos.join('. ')}.` : ''}</small></li>)}</ul>
      <div className="table-scroll"><table className="crm-table"><thead><tr><th>Hasta</th><th>Se detienen</th><th>Siguen viendo</th><th>Hacen clic</th><th>Costo por resultado</th><th>Frecuencia</th><th/></tr></thead><tbody>{r.periodos.map((p) => { const t = ratesOf(p); return <tr key={p.fecha}><td>{p.fecha}<small>{p.dias} días</small></td><td>{show(t.hook_rate, percent)}</td><td>{show(t.hold_rate, percent)}</td><td>{show(t.ctr_enlace, percent)}</td><td>{show(t.costo_por_resultado, money)}</td><td>{show(t.frecuencia, (n) => n.toLocaleString('es-CO'))}</td><td><Button variant="ghost" size="icon" title="Quitar" aria-label={`Quitar el periodo ${p.fecha}`} disabled={busy} onClick={() => void act(drop({ data: { id, fecha: p.fecha } }), 'Periodo eliminado')}><X size={14}/></Button></td></tr>; })}</tbody></table></div></>}
    <details className="pieza-more"><summary>Agregar resultados</summary><form onSubmit={(e) => void submit(e)}><div className="pieza-grid three"><label>Último día<input type="date" max={today} value={form['fecha']} onChange={(e) => setForm({ ...form, fecha: e.target.value })}/></label><label>Días del periodo<input inputMode="numeric" value={form['dias']} onChange={(e) => setForm({ ...form, dias: e.target.value })}/></label>{COUNTS.map(([k, label]) => <label key={k}>{label}<input inputMode="numeric" value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })}/></label>)}
      {Object.entries(RANKING_FIELDS).map(([k, label]) => <label key={k}>{label} según Meta<select value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })}><option value="">Sin dato</option>{Object.entries(RANKING_LABELS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>)}</div><Button type="submit" variant="outline" disabled={busy}>Guardar resultados</Button></form></details>
    <label className="pieza-link">Mensaje de WhatsApp de este anuncio<select disabled={busy} value={r.anuncio ?? ''} onChange={(e) => void act(link({ data: { id, anuncio: e.target.value || null } }), 'Anuncio vinculado')}><option value="">Sin vincular</option>{ads.map((a) => <option key={a}>{a}</option>)}</select><small>Los mensajes se configuran en Configuración, Monitoreo. Con esto ves qué compradores trajo.</small></label>
    {r.anuncio && (r.compradores ? <ul className="pieza-lines">{r.compradores.lectura.map((x) => <li key={x}>{x}</li>)}</ul> : <p>Todavía no hay conversaciones de este anuncio en los últimos 90 días.</p>)}
    {error && <div role="alert" className="form-error">{error}</div>}</div>;
}
