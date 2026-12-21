# 006 — Botones desactivados que no hacen nada en la caja de mensajes

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio.

**Estado:** REQUIRES-APPROVAL

## Decisión del dueño (antes del paso 1)
- **A. Quitarlos** hasta que funcionen: la caja de mensajes muestra solo lo que sirve.
- **B. Mantenerlos** como aviso de que esas funciones vienen pronto.

## Problema
XP-33 y UR-1 (criterio): la versión en uso muestra controles que no funcionan, con texto interno. En `src/components/crm/inbox.tsx`, en la caja de mensajes:
`<Button variant="ghost" size="icon" title="Adjuntos · pendiente de conexión" disabled><Paperclip size={18}/></Button><Button variant="ghost" size="icon" title="Nota de voz · pendiente de conexión" disabled><Mic size={18}/></Button>`

## Pasos (camino A)
1. Borrar los dos `<Button … disabled>`: el de `Paperclip` y el de `Mic`.
2. Quitar `Paperclip` y `Mic` de la importación de lucide-react (línea 6), si no se usan en otra parte del archivo (comprobar con grep).
3. Si `<span className="composer-divider"/>` queda junto al botón del emoji sin nada entre ellos, dejarlo: separa el emoji de «Respuesta rápida».

## Límites
No tocar el envío ni la nota interna.

## Verificación
En la bandeja quedan solo el emoji, «Respuesta rápida» y «Enviar». `npx tsc --noEmit` debe terminar sin errores.
