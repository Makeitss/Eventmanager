# Planes de unslop

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio. Auditoría del 21 de diciembre de 2026. Se revisó `src/` entero (354 avisos del detector, más la revisión a criterio). Ejecutados el 21 de diciembre de 2026 con las decisiones del dueño: 001 B, 003 A, 004 B y 006 A (los botones quedan ocultos con `MEDIA_READY = false` en `inbox.tsx`, no borrados).

Orden: primero los del sistema de diseño, porque los demás dependen de ellos.

| # | Plan | Estado | Ejecutado |
|---|---|---|---|
| 001 | Escala tipográfica del CRM (B: tokens de 8 a 14 px, sin cambiar tamaños) | TOUCHES-DS | este commit |
| 002 | Presión de botón a scale(0.96) | TOUCHES-DS | este commit |
| 003 | Beneficios y pasos sin cuadros de íconos | aprobado por el dueño | este commit |
| 004 | Etiquetas en mayúsculas sobre los títulos | aprobado por el dueño | este commit |
| 005 | Ícono del botón «Respuesta rápida» | — | este commit |
| 006 | Botones desactivados en la caja de mensajes | aprobado por el dueño | este commit |
| 007 | Niveles de título en la bandeja | — | este commit |
| 008 | Espaciado de los títulos públicos | — | este commit |

Se ejecutan con `unslop execute plans/NNN-….md`. Los marcados REQUIRES-APPROVAL necesitan antes la decisión del dueño.
