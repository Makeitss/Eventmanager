# 007 — La bandeja salta de h1 a h3

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio.

**Estado:** —

## Problema
J-6 (detector, verificado): en `src/components/crm/inbox.tsx` los títulos van en este orden: `h1, h3, h3, h3, h3, h2, h3`. «Bandeja de conversaciones» es `h1`, y los títulos siguientes son `h3` sin un `h2` entre ellos. Un lector de pantalla pierde la estructura.

## Objetivo
Después del `h1`, el primer nivel debe ser `h2`. Cada `h3` debe quedar dentro de un `h2`.

## Pasos
1. Listar los títulos con `grep -n "<h[1-6]" src/components/crm/inbox.tsx`.
2. Pasar a `<h2>` cada `h3` que esté antes del primer `h2`, y ajustar su cierre.
3. Si el CSS los apunta como `h3`, darles el mismo estilo con el selector `h2` en `src/styles.css` (buscar con `grep -n "h3" src/styles.css`), para que no cambie cómo se ven.

## Límites
No debe cambiar nada de cómo se ve.

## Verificación
Captura de la bandeja antes y después: deben verse iguales. El orden de títulos ya no debe saltar niveles.
