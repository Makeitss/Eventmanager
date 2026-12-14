import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ExternalLink, Globe, PenLine, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RESEARCH, type Advice } from '@/lib/ai';
import { askRespi } from '@/lib/ai.functions';
import { Respi } from './respi';

const IDEAS = ['¿Qué le respondo?', '¿Cómo cierro esta venta?', 'Dice que está caro, ¿qué hago?', '¿Qué otra opción le ofrezco?'];
/** Conversación del asesor con Respi sobre un chat. El cliente nunca la ve. */
export function AskRespi({ chatId, onUse, onClose }: { chatId: string; onUse: (text: string) => void; onClose: () => void }) {
  const request = useServerFn(askRespi); const [talk, setTalk] = useState<Advice[]>([]); const [question, setQuestion] = useState(''); const [asking, setAsking] = useState(''); const [web, setWeb] = useState(false); const input = useRef<HTMLInputElement>(null); const [error, setError] = useState('');
  const list = useRef<HTMLDivElement>(null);
  // La última pregunta queda arriba, para leer el consejo desde el principio.
  useEffect(() => { const box = list.current; const last = box?.lastElementChild; if (box && last) box.scrollTop += last.getBoundingClientRect().top - box.getBoundingClientRect().top; }, [talk.length, asking, error]);
  async function ask(text: string, online = false) {
    const q = text.trim(); if (q.length < 3 || asking) return;
    setWeb(online || RESEARCH.test(q)); setAsking(q); setError(''); setQuestion('');
    const r = await request({ data: { conversationId: chatId, question: q, before: talk.slice(-6), web: online } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' }));
    setAsking('');
    if (r.ok) setTalk((t) => [...t, r.data]); else { setError(r.error); setQuestion(q); }
  }
  return <section className="ask-respi" aria-label="Consejos de Respi">
    <header><Respi mood={asking ? 'loading' : 'thinking'}/><div><strong>Pregúntale a Respi</strong><small>Es para ti. El cliente no lo ve.</small></div><Button variant="ghost" size="icon" title="Cerrar los consejos" aria-label="Cerrar los consejos" onClick={onClose}><X size={16}/></Button></header>
    <div className="ask-talk" ref={list} aria-live="polite">
      {!talk.length && !asking && <div className="ask-ideas">{IDEAS.map((i) => <Button key={i} type="button" variant="outline" size="sm" onClick={() => void ask(i)}>{i}</Button>)}<Button type="button" variant="outline" size="sm" onClick={() => { setQuestion('Investiga en internet '); input.current?.focus(); }}><Globe size={13}/>Investigar un dato técnico</Button></div>}
      {talk.map((a, i) => <div key={i} className="ask-turn"><p className="ask-question">{a.question}</p><p>{a.advice}</p>{a.message && <blockquote><p>{a.message}</p><Button size="sm" variant="outline" onClick={() => onUse(a.message)}><PenLine size={13}/>Pasar al cuadro de texto</Button></blockquote>}{a.note && <small>{a.note}</small>}{a.sources.map((s) => /^https:\/\//.test(s.url) && <a key={s.url} className="ask-source" href={s.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/>{s.title}</a>)}{!a.sources.length && i === talk.length - 1 && <Button className="ask-web" size="sm" variant="ghost" disabled={!!asking} onClick={() => void ask(a.question, true)}><Globe size={13}/>Buscar este dato en internet</Button>}</div>)}
      {asking && <div className="ask-turn"><p className="ask-question">{asking}</p><p>{web ? 'Respi está buscando en internet…' : 'Respi está pensando…'}</p></div>}
      {error && <p role="alert" className="form-error">{error}</p>}
    </div>
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(question); }}><input ref={input} autoFocus aria-label="Tu pregunta para Respi" maxLength={300} placeholder="Escribe tu pregunta sobre este cliente" value={question} onChange={(e) => setQuestion(e.target.value)}/><Button type="submit" size="sm" disabled={!!asking || question.trim().length < 3}><Send size={14}/>Preguntar</Button></form>
  </section>;
}
