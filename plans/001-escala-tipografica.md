# 001 — Escala tipográfica del CRM

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio.

**Estado:** REQUIRES-APPROVAL · TOUCHES-DS (`src/styles.css`: `body`, `@theme inline`)

## Decisión del dueño (antes del paso 1)
El CRM usa texto muy pequeño para que quepa más información. Hay dos caminos:
- **A. Subir el piso de lectura:** el texto del CRM pasa de 13 a 14 px, las etiquetas de 9–11 a 12 px como mínimo, y todo usa 7 tamaños fijos. Se lee mejor en pantallas pequeñas y al sol, pero cabe un poco menos en la bandeja.
- **B. Mantener la densidad:** solo se unifican los tamaños actuales en 7 tokens, sin subir ninguno. Cambia menos, pero sigue habiendo texto de 8–9 px.

## Problema
- J-10 (detector): `src/styles.css` usa 25 tamaños de letra distintos, elegidos bloque por bloque. Los más usados: 11 px (68 veces), 12 px (66), 9 px (46), 10 px (40) y 8 px (36). Además, 7 px aparece 9 veces.
- J-5 (detector, 241 avisos): el texto de lectura está por debajo de 14 px. Por ejemplo, `src/styles.css:129` `body { font-family: var(--font-sans); font-size: 13px; }`, `:149` `.nav-item { … font-size: 11px }` y `:153` `.nav-item em { font-size: 9px }`.
- Los tamaños de 7–9 px de `.workspace-preview` y `.preview-*` son la maqueta de la página pública: es decorativa y queda fuera de este plan.

## Objetivo
Siete tokens en `@theme inline` (camino A; para B, poner en cada token el valor actual más cercano):
`--text-2xs: 12px; --text-xs: 13px; --text-sm: 14px; --text-base: 15px; --text-lg: 17px; --text-xl: 20px; --text-2xl: 28px;`
Ningún `font-size` literal fuera de esos tokens, salvo en la maqueta `.workspace-preview`.

## Convención del repositorio
Los tokens de color ya viven en `@theme inline` y se usan como `var(--…)`. Ejemplo: `src/styles.css:91` `--font-sans: "Inter", "Arial", sans-serif;`.

## Pasos
1. Añadir los 7 tokens en `@theme inline`, junto a `--font-sans`.
2. Cambiar `body { font-size: 13px }` por `font-size: var(--text-sm)` (o `var(--text-xs)` en el camino B).
3. Recorrer cada `font-size: Npx` de `src/styles.css`, excepto los selectores `.workspace-preview`, `.preview-*` y `.respondo-public`, y cambiarlo por el token más cercano, sin bajar nunca de `--text-2xs`.
4. No tocar `line-height`, `font-weight` ni el espaciado.

## Límites
Solo `src/styles.css`. No tocar `src/components/ui/*` ni los textos.

## Verificación
- `grep -c "font-size: [0-9]" src/styles.css` solo debe encontrar tamaños dentro de `.workspace-preview`, `.preview-*` y `.respondo-public`.
- Revisar en pantalla, a 390 y a 1440 px de ancho: Bandeja, Clientes, Configuración y Entrenamiento IA. Nada debe cortarse ni salirse de su caja (comparar con capturas de antes).
- `npx vitest run` debe pasar entero.
