import { useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import logo from '@/assets/respondo-logo.png.asset.json';
import darkLogo from '@/assets/respondo-logo-dark.png.asset.json';
import mascot from '@/assets/respi-logo.png.asset.json';

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  if (compact) return <img className="respi-logo" src={mascot.url} alt="Respi" width={44} height={44}/>;
  return <span className="brand-logo-pair"><img className="respondo-logo logo-light" src={logo.url} alt="respondo" width={180} height={44}/><img className="respondo-logo logo-dark" src={darkLogo.url} alt="respondo" width={180} height={44}/></span>;
}

export type RespiMood = 'idle' | 'thinking' | 'happy' | 'alert' | 'sleeping' | 'loading' | 'splash';
export function Respi({ mood = 'idle', className = '', followPointer = false }: { mood?: RespiMood; className?: string; followPointer?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const [eyes, setEyes] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!followPointer) return;
    const move = (e: PointerEvent) => { const box = ref.current?.getBoundingClientRect(); if (box) setEyes({ x: Math.max(-6, Math.min(6, (e.clientX - box.x - box.width / 2) / 70)), y: Math.max(-4, Math.min(4, (e.clientY - box.y - box.height / 2) / 70)) }); };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, [followPointer]);
  return <svg ref={ref} viewBox="0 0 300 310" role="img" aria-label={`Respi${mood === 'thinking' ? ' pensando' : mood === 'sleeping' ? ' descansando' : ''}`} className={`respi respi-${mood} ${className}`}>
    <g className="respi-body">
      <path className="respi-antenna" d="M184 66 207 32"/><circle className="respi-light" cx="211" cy="25" r="13"/>
      <rect className="respi-shell" x="17" y="130" width="35" height="57" rx="17" transform="rotate(-12 34 158)"/>
      <rect className="respi-shell" x="246" y="160" width="35" height="57" rx="17" transform="rotate(18 263 188)"/>
      <ellipse className="respi-shell" cx="150" cy="168" rx="124" ry="121"/>
      <ellipse className="respi-face" cx="150" cy="168" rx="80" ry="83"/>
      <g transform={`translate(${eyes.x} ${eyes.y})`} className="respi-eyes">
        {mood === 'sleeping' ? <><path d="M105 158q12 12 24 0"/><path d="M172 158q12 12 24 0"/></> : <><ellipse className="respi-eye" cx="117" cy="150" rx="7" ry="10"/><path className="respi-wink" d="M171 161q15-15 29 3"/></>}
        <path className="respi-smile" d="M130 188q14 23 35 9"/>
      </g>
      {mood === 'alert' && <path className="respi-brow" d="m104 131 25-7"/>}
    </g>
    {mood === 'thinking' && <g className="respi-thoughts"><circle cx="117" cy="295" r="4"/><circle cx="150" cy="295" r="4"/><circle cx="183" cy="295" r="4"/></g>}
    {mood === 'sleeping' && <text className="respi-zzz" x="235" y="60">z z z</text>}
    {mood === 'happy' && <g className="respi-confetti"><path d="m45 35 8 8m204 270 8 8m61 268 8-8m264 80 8-8m140 15 0 9"/></g>}
  </svg>;
}

/** Tapa toda la pantalla mientras se abre o se cierra la sesión: nada del CRM se asoma antes de tiempo. Dura lo que dure la carga, sin esperas añadidas. */
export function Splash({ text }: { text: string }) {
  return <main className="splash" role="status"><div className="splash-stage" aria-hidden="true"><i className="splash-ring"/><i className="splash-ring"/><i className="splash-bubble"/><i className="splash-bubble"/><i className="splash-bubble"/><Respi mood="splash"/><i className="splash-shadow"/></div><strong>{text}<span className="splash-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></strong></main>;
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { const value = localStorage.getItem('respondo-theme') === 'dark'; setDark(value); document.documentElement.classList.toggle('dark', value); }, []);
  return <Button variant="ghost" size="icon" title={dark ? 'Activar modo claro' : 'Activar modo oscuro'} aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'} aria-pressed={dark} onClick={() => { const value = !dark; setDark(value); document.documentElement.classList.toggle('dark', value); localStorage.setItem('respondo-theme', value ? 'dark' : 'light'); }}>{dark ? <Sun/> : <Moon/>}</Button>;
}