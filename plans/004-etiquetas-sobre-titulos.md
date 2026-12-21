# 004 — Página pública: etiquetas en mayúsculas sobre cada título

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio.

**Estado:** REQUIRES-APPROVAL

## Decisión del dueño (antes del paso 1)
Seis secciones llevan una etiqueta pequeña en mayúsculas sobre el título, por ejemplo «MENOS VUELTAS. MÁS CONVERSACIONES.». En el rediseño pediste no cambiar ningún texto, así que esta decisión es tuya:
- **A. Dejar una sola** (la del inicio, «CONVERSACIONES QUE CONECTAN») como parte de la marca, y quitar las demás. Cambia el contenido de la página.
- **B. Mantenerlas todas,** pero escritas en minúscula normal y sin espaciado extra, para que pesen menos. No cambia ningún texto.
- **C. Dejarlas como están,** como sistema de la marca.

## Problema
- DEC-7 (criterio): una etiqueta sobre cada título, puesta por defecto.
- C-4 (detector): el mismo patrón se repite 3 veces o más.
- ST-5 (criterio, suave): mayúsculas con espaciado extra.
- Dónde está: `src/components/crm/public-page.tsx`, en cada `<span className="section-eyebrow">` (búscalos con `grep -n section-eyebrow src/components/crm/public-page.tsx`), y en `.public-final div>span`.
- Estilo actual: `src/styles.css:727` `.respondo-public .hero-eyebrow, .respondo-public .section-eyebrow { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; }`.

## Pasos (camino B)
1. En `:727`, cambiar `letter-spacing: 0.08em` por `letter-spacing: 0` y añadir `text-transform: none; font-weight: 600;`.
2. En `public-page.tsx`, el texto está escrito en mayúsculas en el propio código: pasar cada etiqueta a mayúscula inicial y el resto en minúscula, sin cambiar ninguna palabra. Por ejemplo, «Menos vueltas. Más conversaciones.».
3. Hacer lo mismo con `.public-final div>span` (`:776`) y su texto «UN EQUIPO MÁS TRANQUILO EMPIEZA AQUÍ».

## Pasos (camino A)
Borrar los `<span className="section-eyebrow">…</span>` de las secciones `como-funciona`, `ia`, `equipos` y `public-faq`, y el `<span>` de `public-final`. Conservar `hero-eyebrow`.

## Límites
No cambiar los títulos ni los párrafos.

## Verificación
Captura de `/` a 1440 y a 390 px. En el camino B, ninguna etiqueta debe quedar en mayúsculas. En el A, solo debe quedar la del inicio.
