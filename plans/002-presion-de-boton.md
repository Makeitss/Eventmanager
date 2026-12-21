# 002 — Respuesta al presionar los botones: scale(0.96)

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio.

**Estado:** TOUCHES-DS (`src/styles.css`: `.respondo-primary`, el estilo del botón principal en toda la app).

## Problema
KR-10 (criterio): un botón presionado debe encogerse a exactamente `scale(0.96)`. Hoy hay dos valores distintos:
- `src/styles.css:542` `.respondo-primary:active { transform: translateY(0) scale(.98); }`
- `src/styles.css:719` `.respondo-public :is(a.inline-flex, .public-final a, .team-heading a):active { transform: scale(0.97); }`

## Objetivo
`scale(0.96)` en los dos lugares, con su transición de 160 ms (KR-16: la respuesta directa dura entre 100 y 160 ms).

## Pasos
1. En `:542`, cambiar `scale(.98)` por `scale(.96)`.
2. En `:719`, cambiar `scale(0.97)` por `scale(0.96)`.
3. En `:540`, la transición de `.respondo-primary` es `transform 240ms ease-out`: cambiarla por `transform 160ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 240ms ease-out`.

## Límites
No cambiar el desplazamiento de `:hover` ni las sombras.

## Verificación
Presionar «Unirme» en `/` y «Enviar» en la bandeja: deben encogerse un poco y volver enseguida. Con «reducir movimiento» activado, no deben moverse (la regla de `:711` sigue vigente).
