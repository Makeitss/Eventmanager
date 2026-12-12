import { createFileRoute, Link } from '@tanstack/react-router';
import { MessageSquare, QrCode, Sparkles, UserCheck, Timer, Inbox, Columns3, ListTodo, TrendingUp, BellRing, BarChart3, ShieldCheck, Store, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/')({ head: () => pageHead('WhatsApp de todo tu equipo en un solo lugar', 'ALVAGARA CRM reúne las líneas de WhatsApp de tus asesores, redacta respuestas con IA y te muestra quién atiende y quién no.'), component: Landing });
const steps = [
 { icon: QrCode, title: 'Vincula cada línea', text: 'Cada asesor escanea un código QR con su WhatsApp. Sin cambiar de número.' },
 { icon: MessageSquare, title: 'El cliente escribe', text: 'Todos los chats de todas las líneas llegan a una sola bandeja.' },
 { icon: Sparkles, title: 'La IA redacta', text: 'Lee la conversación y propone una respuesta con el tono de tu almacén.' },
 { icon: UserCheck, title: 'El asesor decide', text: 'La envía, la edita o la descarta. Siempre con la última palabra.' },
 { icon: Timer, title: 'Nadie se queda esperando', text: 'Si nadie la envía en 5 minutos, se envía sola, siempre con los controles de seguridad.' },
];
const features = [
 { icon: Inbox, title: 'Bandeja de conversaciones', text: 'Todas las líneas, filtros por asesor, clientes esperando y sin leer.' },
 { icon: Sparkles, title: 'Copiloto de IA', text: 'Borradores con cuenta regresiva, entrenados con la forma de hablar de cada asesor.' },
 { icon: Columns3, title: 'Embudo de ventas', text: 'De la primera pregunta a la venta cerrada, etapa por etapa.' },
 { icon: ListTodo, title: 'Seguimiento', text: 'Tareas y recordatorios para que ningún cliente se enfríe.' },
 { icon: TrendingUp, title: 'Oportunidades de cierre', text: 'Los clientes con mayor intención de compra, primero.' },
 { icon: BellRing, title: 'Alertas', text: 'Aviso cuando un cliente lleva demasiado tiempo esperando.' },
 { icon: BarChart3, title: 'Reportes por asesor', text: 'Quién responde de verdad y quién deja todo a la IA.' },
];
const faqs = [
 ['¿Tengo que cambiar mis números de WhatsApp?', 'No. Cada asesor sigue usando su línea; solo la vincula con un QR, como WhatsApp Web.'],
 ['¿La IA responde sin control?', 'No. Propone borradores; solo se envían solos si nadie actúa en 5 minutos y pasan los controles de seguridad (horario, límites de envío y temas bloqueados).'],
 ['¿Un asesor puede ver los chats de otro?', 'No. Cada asesor solo ve su línea y sus clientes. El administrador ve todo.'],
 ['¿Puedo crear una cuenta ahora?', 'Por ahora el acceso es solo por invitación. Déjanos tus datos y te contactamos.'],
 ['¿Dónde quedan mis datos?', 'En servidores protegidos, con acceso restringido por rol y registro de auditoría.'],
];
function Landing() {
 return <div className="landing">
  <header className="landing-nav"><Link to="/" className="landing-brand"><span className="brand-mark"><MessageSquare size={20}/></span><strong>ALVAGARA<span>CRM</span></strong></Link><nav><a href="#como-funciona">Cómo funciona</a><a href="#funciones">Funciones</a><a href="#preguntas">Preguntas</a></nav><div className="landing-cta"><Button variant="ghost" asChild><Link to="/acceso">Iniciar sesión</Link></Button><Button asChild><Link to="/unirme">Unirme</Link></Button></div></header>
  <section className="landing-hero"><span className="auth-eyebrow">CRM DE WHATSAPP PARA ALMACENES</span><h1>Todas las líneas de WhatsApp de tu equipo, en un solo lugar.</h1><p>ALVAGARA CRM reúne los chats de tus asesores, redacta respuestas con IA y te avisa antes de perder un cliente por no contestar a tiempo.</p><div className="landing-cta"><Button size="lg" asChild><Link to="/unirme">Unirme<ArrowRight size={17}/></Link></Button><Button size="lg" variant="outline" asChild><Link to="/acceso">Iniciar sesión</Link></Button></div>
   <div className="landing-mock" aria-hidden="true"><div className="mock-row"><span className="mock-avatar">VM</span><div><strong>Valentina M.</strong><small>¿Lo tienen en titanio? 🙏</small></div><em>3 min</em></div><div className="mock-draft"><Sparkles size={14}/><span>“¡Sí, Valentina! Lo tenemos en titanio natural. ¿Te lo apartamos para hoy?”</span><b>4:12</b></div><div className="mock-row"><span className="mock-avatar">JR</span><div><strong>Julián R.</strong><small>Gracias, paso el sábado</small></div><em className="ok">Atendido</em></div></div></section>
  <section className="landing-band"><h2>El problema</h2><p>Varios asesores, varias líneas y cientos de mensajes. Los clientes esperan, nadie sabe quién respondió y las ventas se escapan. ALVAGARA CRM pone orden: cada chat tiene dueño, tiempo de espera visible y una respuesta lista.</p></section>
  <section id="como-funciona" className="landing-section"><h2>Cómo funciona</h2><ol className="landing-steps">{steps.map((s,i)=><li key={s.title}><span className="step-num">{i+1}</span><s.icon size={22}/><h3>{s.title}</h3><p>{s.text}</p></li>)}</ol></section>
  <section id="funciones" className="landing-section"><h2>Qué hace</h2><div className="landing-grid">{features.map(f=><article key={f.title}><f.icon size={22}/><h3>{f.title}</h3><p>{f.text}</p></article>)}</div></section>
  <section className="landing-section landing-two"><article><Store size={26}/><h2>Para quién es</h2><p>Almacenes y tiendas con varios asesores que venden por WhatsApp y necesitan saber, en todo momento, quién está atendiendo y cómo.</p></article><article><ShieldCheck size={26}/><h2>Seguridad y privacidad</h2><p>Tratamos los datos según la Ley 1581 de 2012 de protección de datos personales: acceso por rol, cada asesor solo ve sus clientes, registro de auditoría, lista de “no contactar” y atención de solicitudes de acceso y supresión.</p></article></section>
  <section id="preguntas" className="landing-section"><h2>Preguntas frecuentes</h2><div className="landing-faq">{faqs.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
  <section className="landing-final"><h2>¿Quieres ALVAGARA CRM en tu almacén?</h2><p>El acceso es por invitación. Déjanos tus datos y te contactamos.</p><div className="landing-cta"><Button size="lg" asChild><Link to="/unirme">Unirme</Link></Button><Button size="lg" variant="outline" asChild><Link to="/acceso">Iniciar sesión</Link></Button></div></section>
  <footer className="landing-footer">ALVAGARA · Cada conversación, una oportunidad.</footer>
 </div>;
}
