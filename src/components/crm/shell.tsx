import { Link, useRouterState } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { MessageSquare, LayoutDashboard, Columns3, ListTodo, TrendingUp, Users, Smartphone, Sparkles, Settings, ChevronDown, Bell, Search, HelpCircle, PanelLeftClose, PanelLeftOpen, LogOut, ArrowUpRight, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/crm/auth';
import { BrandLogo, Respi, ThemeToggle } from './respi';
const nav = [{ to: '/app', label: 'Bandeja', icon: MessageSquare }, { to: '/app/pipeline', label: 'Pipeline', icon: Columns3 }, { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard }, { to: '/app/seguimiento', label: 'Seguimiento', icon: ListTodo }, { to: '/app/oportunidades', label: 'Oportunidades', icon: TrendingUp }, { to: '/app/clientes', label: 'Clientes', icon: Users }, { to: '/app/lineas', label: 'Líneas de WhatsApp', icon: Smartphone }, { to: '/app/entrenamiento', label: 'Entrenamiento IA', icon: Sparkles }, { to: '/app/configuracion', label: 'Configuración', icon: Settings }] as const;
export function CrmShell({ children }: { children: ReactNode }) {
 const path = useRouterState({ select: s => s.location.pathname }); const [collapsed, setCollapsed] = useState(true); const [alerts, setAlerts] = useState(false); const { user, signOut, error, demo, setDemo, ready, role, profileReady } = useAuth(); const advisor = !!user && role !== 'admin' && role !== 'supervisor';
 useEffect(() => { if (window.matchMedia('(max-width: 760px)').matches) setCollapsed(false); }, []);
 if (!path.startsWith('/app')) return <>{children}</>;
 if (ready && !user && !demo) return <AppGate onDemo={() => setDemo(true)} />;
 const items = advisor ? nav.filter(n => n.to === '/app') : nav;
 const blocked = !!user && profileReady && advisor && path !== '/app' && path !== '/app/';
 const current = nav.find(n => n.to === path);
 return <div className={`crm-layout ${collapsed ? 'sidebar-collapsed' : ''}`}>
  <aside className="crm-sidebar"><Link to="/app" className="brand"><BrandLogo compact/><div className="sidebar-brand-full"><BrandLogo/><small>Tu equipo. Mejor acompañado.</small></div></Link>
   <div className="workspace-label"><span className="workspace-avatar">A</span><div><strong>ALVAGARA</strong><small>Espacio de trabajo</small></div><ChevronDown size={14}/></div>
   <div className="sidebar-scroll"><div className="nav-label">ESPACIO DE TRABAJO</div><nav>{items.slice(0,6).map(n => <Button key={n.to} variant="ghost" asChild className={`nav-item ${path===n.to ? 'active' : ''}`}><Link to={n.to} title={n.label}><n.icon size={18}/><span>{n.label}</span>{n.to==='/app' && (user || demo) && <em>{demo ? 40 : ''}</em>}</Link></Button>)}</nav>
   {!advisor && <><div className="nav-label nav-label-second">GESTIÓN</div><nav>{nav.slice(6).map(n => <Button key={n.to} variant="ghost" asChild className={`nav-item ${path===n.to ? 'active' : ''}`}><Link to={n.to} title={n.label}><n.icon size={18}/><span>{n.label}</span></Link></Button>)}</nav></>}
   </div><div className="sidebar-bottom"><div className="connection-summary"><Radio size={16}/><span>{user ? 'Líneas sin vincular' : 'Modo demostración'}</span><span className="status-dot"/></div><div className="profile-row"><span className="person-avatar">{user ? (user.email?.charAt(0).toUpperCase() ?? 'A') : 'AD'}</span><div><strong>{user ? (user.user_metadata['full_name'] as string ?? 'Mi cuenta') : 'Administrador'}{user && <em className="role-tag">{role === 'admin' ? 'Administrador' : role === 'supervisor' ? 'Supervisor' : 'Asesor'}</em>}</strong><small>{user ? (user.user_metadata['username'] as string | undefined ?? user.email) : 'Vista de ejemplo'}</small></div><Button variant="ghost" size="icon" title={user ? 'Cerrar sesión' : 'Iniciar sesión'} onClick={() => { if(user) void signOut(); else { setDemo(false); window.location.href='/acceso'; } }}><LogOut size={16}/></Button></div></div>
  </aside>
  <div className="crm-main"><header className="topbar"><div className="flex items-center gap-3"><Button variant="ghost" size="icon" className="collapse-control" title="Alternar menú" onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen/> : <PanelLeftClose/>}</Button><Link to="/app" className="topbar-brand" aria-label="respondo, bandeja"><BrandLogo/></Link><span className="breadcrumb-slash">/</span><strong>{current?.label ?? 'CRM'}</strong></div><div className="topbar-actions"><ThemeToggle/><span className="business-clock"><span className="status-dot"/>Horario Colombia</span><Button variant="ghost" size="icon" title="Buscar conversaciones" onClick={() => { document.querySelector<HTMLInputElement>('#conversation-search')?.focus(); }}><Search/></Button><Button variant="ghost" size="icon" title="Notificaciones" onClick={() => setAlerts(!alerts)}><Bell/></Button><Button variant="ghost" size="icon" asChild title="Ayuda"><a href="https://docs.lovable.dev/features/cloud" target="_blank" rel="noreferrer"><HelpCircle/></a></Button><span className="top-avatar">AD</span></div>{alerts && <div className="notification-popover"><strong>Notificaciones</strong><Respi mood="sleeping"/><p>Todo en calma. No hay novedades.</p></div>}</header>
   {demo && <div className="demo-ribbon"><span><span className="demo-dot"/>MODO DEMOSTRACIÓN · Datos ficticios, nada se envía a WhatsApp</span><button type="button" onClick={() => setDemo(false)}>Salir de la demostración<ArrowUpRight size={13}/></button></div>}{error && <div className="access-warning">{error}</div>}{(!ready || (user && !profileReady)) && !error ? <div className="empty-state"><Respi mood="loading"/>respondo</div> : blocked ? <NoAccess/> : children}
  </div>
 </div>;
}

function AppGate({ onDemo }: { onDemo: () => void }) {
 return <main className="auth-page"><div className="auth-brand"><BrandLogo/></div><section className="auth-form"><Respi className="gate-respi"/><h1>Inicia sesión para continuar</h1><p>El CRM es privado. Ingresa con la cuenta que te entregó el administrador de tu equipo.</p><Button asChild size="lg" className="w-full"><Link to="/acceso">Iniciar sesión</Link></Button><Button variant="outline" className="w-full mt-3" onClick={onDemo}>Ver demostración con datos ficticios</Button><Button variant="link" asChild><Link to="/">Volver al inicio</Link></Button></section></main>;
}

function NoAccess() {
 return <main className="standard-page"><div className="empty-chat"><h2>No tienes acceso</h2><p>Esta sección es solo para el administrador. Tu cuenta solo puede usar la Bandeja.</p><Button asChild><Link to="/app">Ir a mi Bandeja</Link></Button></div></main>;
}
