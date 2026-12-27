# Prompt para Claude Code: CRM Respondo

## 1. Tu tarea

Vas a ayudarme a mejorar Respondo, mi CRM de WhatsApp, etapa por etapa. Empieza **solo por la Etapa 1**. Al terminar cada etapa, muéstrame qué cambiaste, cómo lo probaste y qué falta, y espera mi aprobación para seguir. Háblame en español.

- Carpeta del proyecto: `C:\Users\nicks\OneDrive\Escritorio\TRABAJO\alvagara-advisor-inbox`
- Puente de WhatsApp (repositorio aparte): `Makeitss/alvagara-whatsapp-bridge`

## 2. El producto y mis decisiones

- Se llama **Respondo** (la mascota es Respi). El negocio que lo usa es **ALVAGARA**. La página lleva al final, pequeño, "hecho por kixai".
- Debe ser un **CRM completo y listo para producción**: clientes, conversaciones, interacciones, pedidos y más.
- Los asesores responden WhatsApp desde el CRM. La IA redacta, la persona supervisa, envía o edita. Si no actúa en **5 minutos**, se envía solo.
- Cada asesor tiene su propia IA entrenada. El entrenamiento debe funcionar como mi proyecto de Lovable **"AI Chat Connect"**.
- Página pública con botón para unirse, sin registro abierto. La cuenta principal es ALVAGARA y los asesores son subusuarios que solo ven su Bandeja.
- El administrador puede ver la bandeja de cada asesor, con estadísticas y avisos cuando la IA contesta sola.

## 3. Reglas de trabajo

- Lee `AGENTS.md` antes de cambiar nada.
- El proyecto está conectado a Lovable. **No reescribas historial de Git** (nada de force push, rebase o amend sobre lo publicado).
- **No edites `drizzle/` ni `supabase/migrations/`.** Para cambiar la base, redáctame el mensaje que debo pegar en Lovable.
- No edites archivos marcados como generados (`src/integrations/supabase/*` generados, `routeTree.gen.ts`).
- No hagas commit ni push sin preguntarme. Lo que se suba a `main` se sincroniza con Lovable.
- No pongas claves en el código ni en el repositorio. No subas datos reales de clientes.
- No envíes mensajes de WhatsApp reales en pruebas sin mi permiso.

## 4. Estado actual (revisado el 12 de diciembre de 2026)

**Stack:** TanStack Start, React 19, TypeScript, Tailwind, shadcn/ui, Lovable Cloud (Supabase). Un solo commit: `Project-V1-RespondO`.

**Comprobado en una copia:** `tsc --noEmit` sin errores, `vite build` termina bien, pasan 4 pruebas y se omiten 5 de permisos (necesitan cuenta de prueba). `eslint src` marca unos 2.165 errores; la muestra revisada es de formato.

**No comprobado:** la base en vivo, las cuentas creadas, la app en el navegador y el puente.

**Funciona como código:** página pública, tema claro/oscuro, acceso con usuario (`usuario@alvagara.local`) o correo, permisos por fila (32 tablas con RLS), lectura de conversaciones (máximo 50), notas, formulario "Unirme", pantalla Líneas con QR, y `/api/public/wa-ingest` para `connection_update` y `heartbeat` con firma HMAC.

**No está programado, aunque se configure el puente y las claves:**
- Recibir mensajes: `wa-ingest` responde 501 a todo lo que no sea estado o latido.
- Enviar mensajes: el botón Enviar solo guarda notas internas.
- IA: no hay ningún llamado a un modelo, ni campos para la API key. El borrador es texto fijo.
- Envío automático, entrenamiento, tiempo real, alertas.
- Motor de análisis: está escrito en `docs/referencias/04_REGLAS_ANALISIS.ts`, pero no se usa.
- Pedidos, productos y pagos: no hay ni tablas.

**Maquetas:** Pipeline (no arrastra), Dashboard (4 indicadores y 3 asesores fijos), Clientes/Seguimiento/Oportunidades (la misma tabla de conversaciones), Entrenamiento IA (sin campos).

El README, `roadmap.md` y `CHECKLIST_FUNCIONES.md` están desactualizados.

## 5. Etapa 1: arreglos rápidos (sin cambiar la base)

No se ha modificado nada todavía.

1. **Configuración** (`components/crm/views.tsx`, `Settings`): muestra siempre 15 y 24 porque no carga lo leído de `org_settings`, y al guardar sobrescribe lo real. Cargar los valores y bloquear Guardar mientras cargan.
2. **Texto entre chats** (`components/crm/inbox.tsx`): el borrador no se borra al cambiar de conversación. Guardar un borrador por conversación.
3. **Notas** (`inbox.tsx`, `addNote`): guardar una nota desde la ficha borra la respuesta que se está escribiendo.
4. **Datos inventados** (`inbox.tsx`, `ClientAnalysis`): "iPhone 16 Pro · 256 GB" y la guía son fijos. Usar las columnas reales (`products`, `models`, `payments`, `prices`, `stage_evidence`, `auto_summary`, `contacts.email`) y mostrar "Sin datos" si faltan. Ampliar `lib/crm/data.ts` y `demo.ts`.
5. **Mismo dato falso** en las tarjetas de Pipeline y en la tabla de Clientes (`views.tsx`).
6. **Borrador de Respi:** es un texto fijo. Mostrarlo solo en modo demostración.
7. **Filtro "Mías":** hoy es igual a "Todas". Debe usar la conversación asignada al usuario o su línea.
8. **Búsqueda:** el texto buscado incluye la palabra fija "iPhone", así que devuelve todo.
9. **Solicitudes de "Unirme":** nadie las ve. Agregar en Configuración una lista de `access_requests` (`full_name`, `business`, `whatsapp`, `email`, `created_at`, `reviewed`) con botón "Marcar revisada". La RLS ya permite a administrador y supervisor leer y actualizar.
10. **QR** (`lib/bridge.functions.ts`, `getLineQr`): exigir `is_manager`, igual que `runLineAction`.
11. **Página pública** (`public-page.tsx`): dice que cada asesor vincula su QR, pero el asesor no puede entrar a Líneas. Pregúntame antes; mi decisión anterior es que el asesor solo ve su Bandeja.
12. **Detalles** (`shell.tsx`): notificaciones siempre vacías (mostrar clientes esperando), iniciales "AD" fijas, y "Ayuda" abre la documentación de Lovable.
13. **Sesión** (`lib/crm/auth.tsx`): cada evento de autenticación vuelve a la pantalla de carga. Probar si al volver a la pestaña se pierde lo escrito; si pasa, recargar el perfil solo cuando cambie el usuario.

**Listo cuando:** compila, pasan las pruebas, y probaste en el navegador cada punto en modo demostración. Lo que requiera sesión real, dime cómo probarlo.

## 6. Etapas siguientes

### Etapa 2: equipo y permisos
1. Pantalla Equipo: crear asesores (desde el servidor), asignar rol y línea.
2. Cambio obligatorio de contraseña en el primer ingreso.
3. "Ver como" asesor para el administrador.
4. Ejecutar las 5 pruebas de permisos con una cuenta temporal.
5. Protección contra spam en "Unirme".

**Listo cuando:** un asesor nuevo entra y ve únicamente sus chats.

### Etapa 3: conectar WhatsApp
1. Revisar el puente y compararlo con `wa-ingest`. **Ojo:** `docs/referencias/05_CONEXION_WHATSAPP_Y_BRIDGE.md` usa otros nombres de eventos, cabeceras y estados que el código actual.
2. Programar `message_upsert`, `message_ack`, `call` y el historial, sin duplicados.
3. Integrar `04_REGLAS_ANALISIS.ts`.
4. Desplegar el puente en un servidor 24/7 y configurar `BRIDGE_URL`, `BRIDGE_API_KEY` y `BRIDGE_HMAC_SECRET`.
5. Vincular una sola línea que no sea crítica (el puente no es oficial y Meta puede restringir el número).

**Listo cuando:** un mensaje desde un celular aparece guardado en el CRM.

### Etapa 4: Bandeja viva y envío manual
1. Tiempo real y paginación.
2. Envío por el puente desde el servidor, sin duplicados.
3. Interruptor general, interruptor por línea y límite por hora.
4. Estados enviado, entregado, leído y fallido.

**Listo cuando:** recibo y respondo un chat sin recargar.

### Etapa 5: CRM comercial
1. Ficha única del cliente, editable.
2. Pipeline arrastrable con historial.
3. Asignar, traspasar, etiquetas, tareas y recordatorios.
4. Catálogo, pedidos, ventas, garantías y metas (requiere tablas nuevas vía Lovable).

### Etapa 6: IA copiloto
1. Configuración por asesor: proveedor, modelo, API key guardada en el servidor, prompt y base de conocimiento.
2. Revisar AI Chat Connect antes de diseñar el entrenamiento.
3. Borradores que el asesor aprueba, edita o descarta.
4. La IA no inventa precios ni disponibilidad.

### Etapa 7: envío automático a los 5 minutos
1. Contador en el servidor, no en el navegador.
2. Cancelar si el cliente vuelve a escribir o el asesor responde.
3. Bloquear reclamos, garantías, pagos, datos sensibles y precios que no estén en el catálogo.
4. Pausa por chat, por línea y general. Registro de cada envío automático.

**Listo cuando:** hay pruebas de que un borrador nunca se envía dos veces.

### Etapa 8: cierre
Dashboard completo, alertas, exportes, privacidad (Ley 1581), auditoría, documentación y publicación.

## 7. Decisiones pendientes

- ¿Pedidos y catálogo entran en la primera versión?
- ¿Cada asesor vincula su QR o solo el administrador?
- ¿Qué servidor usaré para el puente?

## 8. Cómo empezar

Lee `AGENTS.md` y los archivos de la Etapa 1, confirma que los errores siguen ahí, muéstrame un plan corto y luego ejecútalo.
