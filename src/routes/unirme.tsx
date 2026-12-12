import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, LoaderCircle, Lock, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { BrandLogo, ThemeToggle } from '@/components/crm/respi';
import { pageHead } from '@/lib/crm/metadata';
export const Route = createFileRoute('/unirme')({ head: () => pageHead('Unirme', 'El acceso a ALVAGARA CRM es solo por invitación. Déjanos tus datos y te contactamos.'), component: Join });
const schema = z.object({
 full_name: z.string().trim().min(2, 'Escribe tu nombre').max(100),
 business: z.string().trim().min(2, 'Escribe el nombre de tu negocio').max(120),
 whatsapp: z.string().trim().regex(/^\+?[0-9 ]{7,20}$/, 'Escribe un número válido, por ejemplo +57 300 123 4567'),
 email: z.string().trim().email('Escribe un correo válido').max(255),
});
function Join() {
 const [form, setForm] = useState({ full_name: '', business: '', whatsapp: '', email: '' }); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [done, setDone] = useState(false);
 async function submit(e: React.FormEvent) { e.preventDefault(); setError(''); const parsed = schema.safeParse(form); if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Revisa los datos'); return; } setBusy(true); const r = await supabase.from('access_requests').insert(parsed.data); setBusy(false); if (r.error) setError('No pudimos guardar tu solicitud. Intenta de nuevo.'); else setDone(true); }
 const field = (k: keyof typeof form, label: string, type = 'text', auto = 'off') => <label>{label}<input type={type} required value={form[k]} autoComplete={auto} onChange={e => setForm({ ...form, [k]: e.target.value })}/></label>;
 return <main className="auth-page"><div className="auth-theme"><ThemeToggle/></div><Link to="/" className="auth-return"><ArrowLeft size={16}/>Volver al inicio</Link><div className="auth-brand"><BrandLogo/></div><section className="auth-form"><span className="auth-eyebrow"><Lock size={12}/> ACCESO SOLO POR INVITACIÓN</span><h1>Quiero que me contacten</h1><p>Por ahora no se pueden crear cuentas. Déjanos tus datos y el equipo de ALVAGARA te contactará.</p>{done ? <div role="status" className="form-success"><CheckCircle2 size={18}/>¡Gracias! Recibimos tu solicitud y te contactaremos pronto.</div> : <form onSubmit={e => void submit(e)}>{field('full_name', 'Nombre', 'text', 'name')}{field('business', 'Negocio', 'text', 'organization')}{field('whatsapp', 'WhatsApp', 'tel', 'tel')}{field('email', 'Correo electrónico', 'email', 'email')}{error && <div role="alert" className="form-error">{error}</div>}<Button className="w-full" size="lg" disabled={busy} type="submit">{busy ? <LoaderCircle className="animate-spin"/> : 'Enviar solicitud'}</Button></form>}<div className="auth-mode">¿Ya tienes acceso?<Button variant="link" asChild><Link to="/acceso">Iniciar sesión</Link></Button></div></section></main>;
}
