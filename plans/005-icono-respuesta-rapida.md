# 005 — El botón «Respuesta rápida» usa el ícono de IA sin ser IA

Canon: UNSLOP public-2026.11.06-1, checksum 2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f. Detector unslop 1.0.3 sin enlaces verificados: lo de la máquina es pista del detector; el resto, criterio.

**Estado:** —

## Problema
ST-2 (criterio): un destello (`Sparkles`) como señal de IA en algo que no es IA. Las respuestas rápidas son textos fijos, no los escribe Respi.
- `src/components/crm/quick-replies-menu.tsx:2` `import { Sparkles } from 'lucide-react';`
- `:15` `<Button …><Sparkles size={15}/><span>Respuesta rápida</span></Button>`

## Objetivo
Ícono `MessageSquareText` de lucide-react, el mismo set que el resto de la bandeja, en tamaño 15.

## Convención
`src/components/crm/inbox.tsx:6` importa los íconos de `lucide-react` con su nombre.

## Pasos
1. Cambiar la importación de `Sparkles` por `MessageSquareText`.
2. Cambiar `<Sparkles size={15}/>` por `<MessageSquareText size={15}/>`.

## Límites
No tocar otros `Sparkles` que sí marcan a Respi (los de `ai-draft.tsx` y `respi.tsx`).

## Verificación
`npx vitest run src/test/quick-replies-menu.test.tsx` debe pasar. En la bandeja, el botón debe mostrar el ícono de mensaje.
