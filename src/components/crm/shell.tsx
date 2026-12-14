import { Link, useRouterState } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { MessageSquare, LayoutDashboard, Columns3, ListTodo, TrendingUp, Users, Smartphone, Sparkles, Settings, ChevronDown, Search, PanelLeftClose, PanelLeftOpen, LogOut, ArrowUpRight, Radio, UserCog, Eye, ChartNoAxesCombined } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/crm/auth';
import { initials } from '@/lib/crm/demo';
import { useLines, useLiveUpdates } from '@/lib/crm/data';
import { BrandLogo, Respi, ThemeToggle } from './respi';
import { FirstPassword } from './first-password';
import { Help, Notifications } from './topbar-menus';
/** Secciones que ni siquiera el supervisor abre. */
const ADMIN_ONLY = ['/app/equipo', '/app/analisis'];
const nav = [{ to: '/app', label: 'Bandeja', icon: MessageSquare }, { to: '/app/pipeline', label: 'Pipeline', icon: Columns3 }, { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard }, { to: '/app/seguimiento', label: 'Seguimiento', icon: ListTodo }, { to: '/app/oportunidades', label: 'Oportunidades', icon: TrendingUp }, { to: '/app/clientes', label: 'Clientes', icon: Users }, { to: '/app/analisis', label: 'Análisis', icon: ChartNoAxesCombined }, { to: '/app/lineas', label: 'Líneas de WhatsApp', icon: Smartphone }, { to: '/app/equipo', label: 'Equipo', icon: UserCog }, { to: '/app/entrenamiento', label: 'Entrenamiento IA', icon: Sparkles }, { to: '/app/configuracion', label: 'Configuración', icon: Settings }] as const;
export function CrmShell({ children }: { children: ReactNode }) {
 const path = useRouterState({ select: s => s.location.pathname }); const [collapsed, setCollapsed] = useState(true); const { user, signOut, error, demo, setDemo, ready, role, profileReady, viewAs, setViewAs } = useAuth(); const advisor = !!viewAs || (!!user && role !== 'admin' && role !== 'supervisor');
 const account = user ? (user.user_metadata['full_name'] || user.user_metadata['username'] || user.email || 'Mi cuenta') as string : 'Administrador'; const accountInitials = initials(account);
 useLiveUpdates(); const lines = useLines(); const online = lines.filter(l => l.status === 'online').length;
 useEffect(() => { if (window.matchMedia('(max-width: 760px)').matches) setCollapsed(false); }, []);
 if (!path.startsWith('/app')) return <>{children}</>;
 if (ready && !user && !demo) return <AppGate onDemo={() => setDemo(true)} />;
 // Los permisos los aplica el servidor; esto solo evita mostrar secciones que no le sirven a cada rol.
 if (user?.app_metadata['must_change_password'] === true) return <FirstPassword/>;
 const admin = !user || role === 'admin';
 const items = advisor ? nav.filter(n => n.to === '/app') : nav;
 const blocked = (!user || profileReady) && ((advisor && path !== '/app' && path !== '/app/') || (!admin && ADMIN_ONLY.includes(path.replace(/\/$/, ''))));
 const current = nav.find(n => n.to === path);
 return <div className={`crm-layout ${collapsed ? 'sidebar-collapsed' : ''}`}>
  <aside className="crm-sidebar"><Link to="/app" className="brand"><BrandLogo compact/><div className="sidebar-brand-full"><BrandLogo/><small>Tu equipo. Mejor acompañado.</small></div></Link>
   <div className="workspace-label"><span className="workspace-avatar">A</span><div><strong>ALVAGARA</strong><small>Espacio de trabajo</small></div><ChevronDown size={14}/></div>
   <div className="sidebar-scroll"><div className="nav-label">ESPACIO DE TRABAJO</div><nav>{items.slice(0,6).map(n => <Button key={n.to} variant="ghost" asChild className={`nav-item ${path===n.to ? 'active' : ''}`}><Link to={n.to} title={n.label} activeOptions={{ exact: true }}><n.icon size={18}/><span>{n.label}</span>{n.to==='/app' && demo && !viewAs && <em>40</em>}</Link></Button>)}</nav>
   {!advisor && <><div className="nav-label nav-label-second">GESTIÓN</div><nav>{nav.slice(6).filter(n => admin || !ADMIN_ONLY.includes(n.to)).map(n => <Button key={n.to} variant="ghost" asChild className={`nav-item ${path===n.to ? 'active' : ''}`}><Link to={n.to} title={n.label} activeOptions={{ exact: true }}><n.icon size={18}/><span>{n.label}</span></Link></Button>)}</nav></>}
   </div><div className="sidebar-bottom"><div className="connection-summary"><Radio size={16}/><span>{user ? `${online} de ${lines.length} líneas en línea` : 'Modo demostración'}</span>{(!user || online > 0) && <span className="status-dot"/>}</div><div className="profile-row"><span className="person-avatar">{accountInitials}</span><div><strong>{account}{user && <em className="role-tag">{role === 'admin' ? 'Administrador' : role === 'supervisor' ? 'Supervisor' : 'Asesor'}</em>}</strong><small>{user ? (user.user_metadata['username'] as string | undefined ?? user.email) : 'Vista de ejemplo'}</small></div><Button variant="ghost" size="icon" title={user ? 'Cerrar sesión' : 'Iniciar sesión'} onClick={() => { if(user) void signOut(); else { setDemo(false); window.location.href='/acceso'; } }}><LogOut size={16}/></Button></div></div>
  </aside>
  <div className="crm-main"><header className="topbar"><div className="flex items-center gap-3"><Button variant="ghost" size="icon" className="collapse-control" title="Alternar menú" onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen/> : <PanelLeftClose/>}</Button><Link to="/app" className="topbar-brand" aria-label="respondo, bandeja"><BrandLogo/></Link><span className="breadcrumb-slash">/</span><strong>{current?.label ?? 'CRM'}</strong></div><div className="topbar-actions"><ThemeToggle/><span className="business-clock"><span className="status-dot"/>Horario Colombia</span><Button variant="ghost" size="icon" title="Buscar conversaciones" onClick={() => { document.querySelector<HTMLInputElement>('#conversation-search')?.focus(); }}><Search/></Button><Notifications/><Help advisor={advisor} admin={admin && !viewAs}/><span className="top-avatar" title={account}>{accountInitials}</span></div></header>
   {demo && <div className="demo-ribbon"><span><span className="demo-dot"/>MODO DEMOSTRACIÓN · Datos ficticios, nada se envía a WhatsApp</span><button type="button" onClick={() => setDemo(false)}>Salir de la demostración<ArrowUpRight size={13}/></button></div>}{viewAs && <div className="demo-ribbon"><span><Eye size={13}/>Viendo la Bandeja como {viewAs.name} · Solo lectura</span><Link to="/app/equipo" onClick={() => setViewAs(null)}>Volver a mi vista<ArrowUpRight size={13}/></Link></div>}{error && <div className="access-warning">{error}</div>}{(!ready || (user && !profileReady)) && !error ? <div className="empty-state"><Respi mood="loading"/>respondo</div> : blocked ? <NoAccess/> : children}
  </div>
 </div>;
}

function AppGate({ onDemo }: { onDemo: () => void }) {
 return <main className="auth-page"><div className="auth-brand"><BrandLogo/></div><section className="auth-form"><Respi className="gate-respi"/><h1>Inicia sesión para continuar</h1><p>El CRM es privado. Ingresa con la cuenta que te entregó el administrador de tu equipo.</p><Button asChild size="lg" className="w-full"><Link to="/acceso">Iniciar sesión</Link></Button><Button variant="outline" className="w-full mt-3" onClick={onDemo}>Ver demostración con datos ficticios</Button><Button variant="link" asChild><Link to="/">Volver al inicio</Link></Button></section></main>;
}

function NoAccess() {
 const { viewAs, role } = useAuth(); const advisor = role !== 'supervisor';
 return <main className="standard-page"><div className="empty-chat"><h2>No tienes acceso</h2><p>{viewAs ? `${viewAs.name} no puede abrir esta sección: los asesores solo usan la Bandeja.` : advisor ? 'Esta sección es solo para el administrador. Tu cuenta solo puede usar la Bandeja.' : 'Esta sección es solo para el administrador.'}</p><Button asChild><Link to="/app">Ir a mi Bandeja</Link></Button></div></main>;
}
