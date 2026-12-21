# 003 — Página pública: beneficios y pasos sin cuadros de íconos idénticos

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio.

**Estado:** REQUIRES-APPROVAL

## Decisión del dueño (antes del paso 1)
Estas tarjetas las añadí yo en el rediseño del commit `3e9411b`, cuando pediste mejorar «botones, tarjetas, sombras». Hay dos caminos:
- **A. Quitarlas (recomendado):** los tres beneficios vuelven a ser una fila sin marco, separada por espacio y tipografía. El ícono queda sin cuadro de color y sin sombra. Así se ve menos a plantilla.
- **B. Mantenerlas:** el diseño queda como está, a pedido del dueño.

## Problema
- DEC-8 (criterio): tres bloques iguales, cada uno con ícono en un cuadro de color, título y texto. `src/styles.css:737-738`:
  `.respondo-public .public-benefits article { … padding: 20px; border-radius: 16px; background: var(--card); border: 1px solid var(--border); … }`
  `.respondo-public .public-benefits svg { box-sizing: content-box; width: 22px; height: 22px; padding: 11px; border-radius: 12px; background: var(--secondary); }`
- DEC-4 (criterio): sombras en elementos que no son una capa. `:741` añade una sombra a la tarjeta al pasar el mouse, y `:746` le pone borde y sombra al ícono de cada paso: `.respondo-public .public-steps svg { … border: 1px solid var(--border); box-shadow: var(--shadow-touch); … }`.
- KR-21 (criterio): la tarjeta de beneficio sube al pasar el mouse, pero no hace nada al hacer clic.

## Objetivo (camino A)
- Beneficio: sin `padding`, `border-radius`, `background`, `border`, `transition` ni efecto de `:hover`. Ícono de 28 px en `var(--primary)`, sin cuadro.
- Paso: el ícono, sin `padding`, `border`, `border-radius`, `background` ni `box-shadow`, de 26 px en `var(--primary)`. Se conserva el giro al pasar el mouse sobre el paso.

## Pasos
1. En `:737`, dejar solo `align-items: flex-start; gap: 16px;`.
2. Borrar la línea `:738` completa.
3. Borrar la línea `:741` completa.
4. En `:746`, dejar solo `width: 26px; height: 26px; transition: transform 240ms var(--pub-ease);`.
5. En el bloque `@media (max-width: 600px)`, borrar `.respondo-public .public-benefits article { padding: 16px; }`.

## Límites
No tocar los textos, el orden ni `public-page.tsx`.

## Verificación
Capturas de `/` a 1440 y a 390 px. Los beneficios deben leerse como tres columnas separadas por el espacio, sin marco. Ningún elemento de esa sección debe tener `box-shadow` (comprobar con DevTools).
