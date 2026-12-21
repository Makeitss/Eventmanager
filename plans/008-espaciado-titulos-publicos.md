# 008 — Página pública: letras demasiado juntas en los títulos grandes

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio.

**Estado:** —

## Problema
C-6 (detector, confirmado a criterio): espaciado negativo en Nunito, que es redondeada, hace que las letras se peguen en los títulos grandes. Lo añadí yo en el commit `3e9411b`.
- `src/styles.css:729` `… .hero-headline { font-size: clamp(34px, 4.6vw, 58px); line-height: 1.05; letter-spacing: -0.025em; }`
- `:743` `… h2 { font-size: clamp(30px, 3.6vw, 46px); line-height: 1.1; letter-spacing: -0.02em; }`
- `:761` `.respondo-public .team-stats strong { font-size: 46px; letter-spacing: -0.02em; }`
- También la regla general `.respondo-public :is(h1, h2, h3) { … letter-spacing: -0.015em; }` (cerca de `:715`).

## Objetivo
`letter-spacing: -0.01em` en los tres primeros y `0` en la regla general.

## Pasos
1. En `:729`, `:743` y `:761`, cambiar el valor de `letter-spacing` por `-0.01em`.
2. En la regla `.respondo-public :is(h1, h2, h3)`, cambiar `-0.015em` por `0`.

## Verificación
Captura de `/` a 1440 px, de cerca, en «Tu equipo respira.»: ninguna letra debe tocar a la siguiente.
