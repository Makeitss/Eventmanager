import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ExternalLink, Globe, PenLine, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RESEARCH, type SignedAdvice } from '@/lib/ai';
import { askRespi } from '@/lib/ai.functions';

const IDEAS = ['¿Qué le respondo?', '¿Cómo cierro esta venta?', 'Dice que está caro, ¿qué hago?', '¿Qué otra opción le ofrezco?'];
/** Panel de Respi: arriba el borrador (`children`) y debajo la conversación del asesor con Respi, que el cliente nunca ve. */
export function AskRespi({ chatId, onUse, children }: { chatId: string; onUse: (text: string) => void; children: ReactNode }) {
  const request = useServerFn(askRespi); const [talk, setTalk] = useState<SignedAdvice[]>([]); const [question, setQuestion] = useState(''); const [asking, setAsking] = useState(''); const [web, setWeb] = useState(false); const input = useRef<HTMLInputElement>(null); const [error, setError] = useState('');
  const list = useRef<HTMLDivElement>(null);
  // La última pregunta queda arriba, para leer el consejo desde el principio.
  useEffect(() => { const box = list.current; const last = talk.length || asking || error ? box?.lastElementChild : null; if (box && last) box.scrollTop += last.getBoundingClientRect().top - box.getBoundingClientRect().top; }, [talk.length, asking, error]);
  async function ask(text: string, online = false) {
    const q = text.trim(); if (q.length < 3 || asking) return;
    setWeb(online || RESEARCH.test(q)); setAsking(q); setError(''); setQuestion('');
    const r = await request({ data: { conversationId: chatId, question: q, before: talk.slice(-6), web: online } }).catch(() => ({ ok: false as const, error: 'No hay conexión con el servidor. Intenta de nuevo.' }));
    setAsking('');
    if (r.ok) setTalk((t) => [...t, r.data]); else { setError(r.error); setQuestion(q); }
  }
  return <section className="ask-respi" aria-label="Respi">
    <div className="ask-talk" ref={list} aria-live="polite">
      {children}
      <p className="ask-title"><strong>Pregúntale a Respi</strong> · el cliente no lo ve</p>
      {!talk.length && !asking && <div className="ask-ideas">{IDEAS.map((i) => <Button key={i} type="button" variant="outline" size="sm" onClick={() => void ask(i)}>{i}</Button>)}<Button type="button" variant="outline" size="sm" onClick={() => { setQuestion('Investiga en internet '); input.current?.focus(); }}><Globe size={13}/>Investigar un dato técnico</Button></div>}
      {talk.map((a, i) => <div key={i} className="ask-turn"><p className="ask-question">{a.question}</p><p>{a.advice}</p>{a.message && <blockquote><p>{a.message}</p><Button size="sm" variant="outline" onClick={() => onUse(a.message)}><PenLine size={13}/>Pasar al cuadro de texto</Button></blockquote>}{a.note && <small>{a.note}</small>}{a.sources.map((s) => /^https:\/\//.test(s.url) && <a key={s.url} className="ask-source" href={s.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/>{s.title}</a>)}{!a.sources.length && i === talk.length - 1 && <Button className="ask-web" size="sm" variant="ghost" disabled={!!asking} onClick={() => void ask(a.question, true)}><Globe size={13}/>Buscar este dato en internet</Button>}</div>)}
      {asking && <div className="ask-turn"><p className="ask-question">{asking}</p><p>{web ? 'Respi está buscando en internet…' : 'Respi está pensando…'}</p></div>}
      {error && <p role="alert" className="form-error">{error}</p>}
    </div>
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(question); }}><input ref={input} aria-label="Tu pregunta para Respi" maxLength={300} placeholder="Pregúntale algo…" value={question} onChange={(e) => setQuestion(e.target.value)}/><Button type="submit" size="icon" title="Preguntar" aria-label="Preguntar" disabled={!!asking || question.trim().length < 3}><Send size={15}/></Button></form>
  </section>;
}
