# 01 · PROMPT MAESTRO PARA LOVABLE — CRM de WhatsApp con IA copiloto + monitoreo

> **Cómo usarlo:** adjunta a Lovable los archivos 02–06 y la carpeta `codigo_original_referencia/`, y pega **desde "PROMPT" hasta el final**. Está dividido en **bloques numerados (0–14)** y **8 fases de construcción**; si Lovable corta el mensaje por tamaño, pégalo por partes en este orden: Bloques 0–4 → 5–6 → 7–9 → 10–14 (y luego pide "continúa con la Fase N").

---

## PROMPT

### BLOQUE 0 · Rol, objetivo y archivos de referencia

Eres un arquitecto/a de software senior y desarrollador/a full-stack. Vas a construir **desde cero un CRM de WhatsApp funcional y listo para producción**, en español de Colombia (es-CO), zona horaria `America/Bogota`, moneda COP (`$4.800.000`).

**El CRM nace de un programa que ya existe y funciona: el "Monitor WhatsApp · ALVAGARA"** (extensión de Chrome + servidor FastAPI/SQLite + dashboard), que lee en modo solo lectura 3 líneas de WhatsApp Business y las analiza (tiempos de respuesta, SLA, etapas de venta, productos, alertas, exportes). **Debes conservar TODAS sus funciones** (no omitas ninguna) y agregar lo que lo convierte en un CRM: responder mensajes desde la plataforma, una IA copiloto que redacta las respuestas con supervisión humana y envío automático a los 5 minutos, embudo de ventas, tareas, equipo y administración.

**Archivos adjuntos — léelos ANTES de escribir código y úsalos como fuente de verdad:**

| Archivo | Para qué |
|---|---|
| `02_INVENTARIO_FUNCIONES_MONITOR.md` | Lista numerada (A1…K3) de **cada función** del Monitor. Es tu lista de verificación: al terminar, cada código debe estar implementado o explícitamente marcado como adaptado. |
| `03_ESQUEMA_BASE_DE_DATOS.sql` | Esquema Postgres completo (tablas, enums, índices, reglas de RLS). Créalo con migraciones. |
| `04_REGLAS_ANALISIS.ts` | Port a TypeScript del motor de análisis (etapas, esperando, SLA, tiempos en horario laboral, productos, pagos, ciudades, precios, llamadas, puntaje de oportunidad, prioridad de seguimiento, esquema y prompt del clasificador IA). **Úsalo tal cual** como módulo compartido de las Edge Functions (`_shared/analyzer.ts`); está verificado contra el original con conversaciones de prueba (0 diferencias). No lo reescribas con otra lógica. |
| `05_CONEXION_WHATSAPP_Y_BRIDGE.md` | Arquitectura del puente de WhatsApp, contratos de eventos, guardarraíles de envío y despliegue. |
| `06_FUNCIONALIDADES_CRM_REFERENCIA.md` | Lista de funciones típicas de un CRM de WhatsApp (✔ ya existe / ⭐ nuevo). |
| `codigo_original_referencia/` | Código fuente real del Monitor (Python, JS, HTML). Si algo del inventario no queda claro, **lee el código**; no inventes. |

Si algo de este prompt contradice a esos archivos, **manda el archivo** y me avisas de la diferencia al final de cada fase.

---

### BLOQUE 1 · Stack y arquitectura (obligatorio)

- **Frontend:** React + Vite + TypeScript + Tailwind + shadcn/ui, React Query, React Router, formularios con `react-hook-form` + `zod`, gráficos con Recharts. **PWA instalable** y **mobile-first** (los asesores responderán también desde el celular). Tema claro/oscuro. Atajos de teclado en la bandeja.
- **Backend:** Lovable Cloud (Supabase): Postgres con **RLS en todas las tablas**, Auth, Realtime, Storage, **Edge Functions** (Deno) y tareas programadas (`pg_cron`/scheduled functions). Secretos solo en el servidor.
- **Puente de WhatsApp (servicio aparte, 24/7):** Node + TypeScript + Baileys, en la carpeta `whatsapp-bridge/` del repositorio (Dockerfile + docker-compose + README). Razón: las Edge Functions no mantienen sockets abiertos. **Todo lo que el CRM hace con WhatsApp pasa por una interfaz `WhatsAppProvider`** (`connect, getQR, send, onEvent, logout`) para poder cambiar una línea a la API oficial de WhatsApp Business (`cloud_api`) sin reescribir nada. Detalles y contratos: archivo 05.
- **IA:** Edge Functions que llaman a un proveedor configurable (Lovable AI Gateway por defecto; también `z.ai` y cualquier endpoint compatible con OpenAI). Salidas **estructuradas (JSON con esquema)**. La clave de API del asesor se guarda **cifrada en el servidor y jamás se devuelve al navegador**.
- **Tiempo real:** Realtime en `messages`, `conversations`, `ai_drafts`, `alert_events` (filtrado por RLS) para que la bandeja, los contadores y las alertas se actualicen sin recargar.
- **Multi-organización lista:** todas las tablas llevan `org_id`, aunque hoy haya una sola organización (ALVAGARA).

### BLOQUE 2 · Usuarios, roles y permisos

Roles en tabla aparte `user_roles` (nunca en `profiles`), función `has_role()` `SECURITY DEFINER`:
- **admin:** todo (usuarios, líneas, kill switch, exportes de datos personales, catálogos, entrenamiento de cualquier asesor).
- **supervisor / gerente:** ve todo, reasigna, ve métricas de todos los asesores, edita catálogos/alertas/SLA, ve y ajusta el entrenamiento de todos, recibe traspasos. No gestiona usuarios.
- **advisor (asesor):** ve y responde **solo** las conversaciones de sus líneas o asignadas a él; edita **solo su** entrenamiento de IA; ve su propio dashboard y el comparativo general sin datos personales de otros.

Auth con correo/contraseña, recuperación de contraseña, sesiones y cierre de sesión remoto; 2FA opcional. Primer usuario = admin (asistente de configuración inicial que crea la organización, las líneas y los asesores). Crear políticas RLS con la función `can_see_line(uid, line_id)` descrita al final del SQL y **escribir pruebas** que demuestren que un asesor no puede leer conversaciones de otra línea.

---

### BLOQUE 3 · Conexión de líneas WhatsApp (pantalla "Líneas")

Réplica ampliada de la pantalla de configuración de la extensión (A16/A17) y del estado por línea (E4/F5):
1. Alta de línea: número (10 dígitos, normalización B6), nombre, asesor titular, modo (`bridge` / `cloud_api` / `monitor_extension`), miembros.
2. **Vinculación por código QR** (modo `bridge`): mostrar el QR en vivo, refrescarlo, estados `pending_qr → connecting → online`, botones Reconectar / Cerrar sesión / Regenerar QR. Igual que en mi proyecto **AI Chat Connect**.
3. **Estado en vivo** de cada línea: 🟢/🔴 "Última lectura" (verde si hubo datos hace < 30 min), versión del puente y de WhatsApp, `problem` en palabras (usa `lineProblem()` del archivo 04), latencia de cola, mensajes enviados en la última hora.
4. Interruptores por línea: `send_enabled`, tope de envíos por hora (`send_rate_per_hour`).
5. Para el modo `monitor_extension`: mostrar la URL/clave de `wa-ingest` para que la extensión del Monitor pueda apuntar al CRM (línea de solo lectura).
6. Importación del historial del Monitor (instrucciones del archivo 05 §7).

---

### BLOQUE 4 · Ingesta y análisis (el "cerebro" del Monitor)

1. Edge Function **`wa-ingest`** con los contratos del archivo 05: validación de firma HMAC + timestamp anti-replay; `chat_batch` con el **mismo payload del `/api/ingest` del Monitor**; `message_upsert`, `message_ack`, `connection_update`, `directory`, `heartbeat`, `call`.
2. Reglas de ingesta **idénticas** a B3–B6 y A11: idempotente, nunca borra, no pisa con vacío, une `@c.us`↔`@lid` por teléfono, reconoce el mismo mensaje por clave+remitente+hora, normaliza la línea, ventana de resync (24 h tras > 2 h sin lecturas, margen 2 h), registra `sync_log`.
3. Tras cada ingesta, recalcular la conversación con `analyze()` del archivo 04 y guardar: etapa, evidencia, productos, modelos, pagos, ciudades, precios, mayorista, resumen automático, métricas (`metrics jsonb`), `waiting`, `cold`, etc.
4. **`recompute-conversations`** (cada minuto): `waiting`/`cold`/`waiting_sec` dependen del reloj, no solo de los mensajes; generar y resolver `alert_events`.
5. **Clasificación con IA (`ai-classify`)** exactamente como D1–D5: 5 preguntas sí/no + tema/modelo/mayorista/resumen/siguiente paso/temperatura/evidencia con el esquema del archivo 04; **el código calcula la etapa** (`stageFromAnswers`); cola gradual (primero "Revisar con IA ahora", luego hoy, luego `days_back`), espera `settle_minutes`, pausas distintas de día/noche, saltar conversaciones sin mensajes humanos, backoff en error. Los catálogos (productos, pagos, ciudades, patrones, nombre del negocio y de la gerente) se leen de `rule_catalogs`/`org_settings` y son **editables en Configuración** (los valores por defecto son los de ALVAGARA).
6. La etapa puede cambiarse **a mano** (arrastrando en el Kanban o desde la ficha); queda en `stage_history` con fuente (`reglas | IA | manual`) y evidencia, y una etapa manual **no la pisa la IA** hasta que llegue un mensaje nuevo que la contradiga.

---

### BLOQUE 5 · Bandeja de conversaciones (módulo principal, estilo WhatsApp Web + CRM)

Tres columnas en escritorio (lista · chat · panel de cliente); en móvil, pantallas apiladas con navegación inferior.

**Columna 1 — Lista**
- Filtros rápidos (chips con contador): **Mías · Todas · ⚠ Esperando · Sin leer · Frías · Mayoristas · 📞 Con llamadas · 📞 Perdidas**, selector de línea, de etapa, de asesor, de etiquetas, rango de fechas, búsqueda de texto libre (nombre, número, producto, ciudad, contenido de mensajes; `pg_trgm`).
- Cada fila: avatar/inicial, nombre (o `+57 311 …`, o "Oculto por WhatsApp"), último mensaje con quién lo escribió, hora, pastillas (N sin leer, **esperando 23 min** en naranja/rojo, nueva, mayorista, 📞, etapa con color, 🤖 si tiene borrador de IA pendiente con su cuenta regresiva), asesor asignado.
- Orden por última actividad; las que esperan, destacadas; paginación/scroll infinito virtualizado (miles de chats).

**Columna 2 — Chat**
- Burbujas estilo WhatsApp (los del asesor a la derecha en verde; los mensajes automáticos atenuados en cursiva), separadores por día, hora, **ticks de entrega** (enviado/entregado/leído), notas de voz con reproductor y duración, imágenes/documentos/stickers/ubicación/contacto, mensajes eliminados y "no disponible", **registros de llamada** ("📞 Llamada del cliente · NO contestada", "📹 Videollamada · contestada, 3 min") exactamente como el panel del Monitor (F11).
- **Composer:** texto, emojis, adjuntar imagen/documento, **respuestas rápidas con `/`**, plantillas con variables (`{nombre}`, `{asesor}`, `{producto}`), nota interna (no se envía), programar envío. Enviar con Enter. Estado "enviando / enviado / falló (reintentar)". Todo envío pasa por `wa-send` y sus guardarraíles (archivo 05 §5).
- Indicador "otro asesor está viendo/escribiendo en este chat" (presencia con Realtime) para evitar respuestas duplicadas.
- Botones: Asignar/Reasignar, Traspasar a gerente (con nota), Marcar resuelto/archivar, Silenciar, **🤖 Revisar con IA ahora** (D5), copiar enlace `wa.me`.

**Columna 3 — Panel de cliente (CRM)**
- Ficha editable: nombre, teléfono (el número oculto se muestra como tal), ciudad, correo, etiquetas, campos personalizados, mayorista sí/no, consentimiento de contacto.
- Bloque de análisis (solo lectura + corrección manual): **etapa** con su fuente (🤖 IA / reglas / manual) y la **evidencia** ("frase copiada"), tema, productos, modelos, forma de pago, ciudades, **precios cotizados**, resumen automático y resumen IA, **siguiente paso sugerido**, temperatura, **puntaje de oportunidad** con "por qué puede cerrar", prioridad de seguimiento.
- Tiempos: 1.ª respuesta, promedio, máxima, "cliente tarda", duración, fuera de SLA, conteo de mensajes/llamadas/notas de voz.
- Pestañas: **Notas · Tareas (seguimiento) · Historial de actividad · Archivos · Otras líneas donde escribió este cliente** (un cliente = un número, B/G2).

---

### BLOQUE 6 · COPILOTO DE IA con supervisión humana y envío a los 5 minutos (requisito central)

**Idea:** cuando entra un mensaje de un cliente, la IA lee la conversación completa, **redacta la respuesta** y se la **propone al asesor**. El asesor la ve, y puede **enviarla tal cual, editarla y enviarla, o descartarla**. Como el asesor no siempre puede estar pendiente, cada borrador tiene un **contador de 5 minutos**; **si nadie lo envía ni lo descarta, se envía solo**.

**Flujo (máquina de estados de `ai_drafts`)**
1. **Disparo:** llega un mensaje del cliente (`message_upsert`) en una conversación con `ai_mode ∈ {copilot, auto}`, línea con `send_enabled`, sin `ai_paused_until` vigente y sin `do_not_contact`. Esperar **debounce de 15–20 s** por si el cliente manda varios mensajes seguidos; agrupar.
2. **Generación (`ai-suggest`):** contexto = últimos ~40 mensajes (usa `chatText()` del archivo 04), ficha y análisis de la conversación, y el **entrenamiento del asesor asignado** (prompt, tono, información del negocio, reglas, base de conocimiento relevante, ejemplos). Salida JSON estructurada:
   `{ reply, alternatives[2], intent, confidence, needs_human, block_reason, guidance:{ tono, siguiente_mejor_accion, objeciones_probables[], datos_que_faltan[], banderas[], resumen_para_asesor }, fuentes_usadas[] }`.
   **La IA no inventa precios, disponibilidad ni políticas:** solo usa lo que está en la base de conocimiento; si falta, `needs_human=true` y lo dice en `block_reason`.
3. **Estado `pending`:** se crea el borrador con `scheduled_send_at = now() + countdown_seconds` (por defecto **300 s**, configurable por asesor de 1 a 30 min). Solo puede existir **un borrador vivo por conversación** (índice único). Notificar al asesor (toast + sonido + notificación del navegador/push) y mostrar el borrador en la bandeja.
4. **Cuenta regresiva visible** (anillo/barra con `mm:ss`) en tres sitios: panel del chat, fila de la lista (🤖 4:12) y una cola global "Borradores pendientes". Debe calcularse **contra `scheduled_send_at` del servidor** (corrigiendo el desfase del reloj del navegador) y sincronizarse por Realtime entre asesores. Aviso a los 60 s ("se enviará en 1 minuto").
5. **Acciones del asesor:** **Enviar ahora** (→ `sent`), **Editar** (→ `editing`: **el contador se pausa** mientras el editor está abierto, con latido cada 5 s; si no hay latido por 2 min se reanuda con el tiempo restante), **Enviar editado** (→ `sent_edited`, se guarda el texto original y el final y la distancia de edición), **Descartar** (→ `discarded`, con motivo opcional), **Regenerar** (con instrucción libre: "más corto", "más formal", "pregunta por el presupuesto"), **elegir una alternativa**, **Pausar IA en este chat** (`ai_paused_until`), y cambiar el modo de la conversación (`off / copilot / auto`).
6. **Envío automático:** la función programada **`draft-dispatcher`** (cada minuto; ideal cada 15 s) toma los borradores `pending` vencidos con `FOR UPDATE SKIP LOCKED`, aplica los **guardarraíles** y los envía con `source='ai_auto_sent'` → estado `auto_sent`. Debe ser **atómica e idempotente** (jamás dos envíos del mismo borrador, aunque la función corra dos veces o el asesor pulse "Enviar" justo en ese segundo: gana el primero y el otro se ignora con mensaje claro).
7. **Invalidaciones (`stale`/`discarded` automático):** (a) el cliente escribe otro mensaje antes de que venza → el borrador queda `stale` y se genera uno nuevo; (b) el asesor responde manualmente desde el composer **o desde el celular de la línea** (llega un mensaje `from_me` por sincronización) → el borrador se descarta con motivo `answered_manually`; (c) se cambia de asesor/etapa a "Pasado a gerente" o se activa `ai_paused_until`.
8. **Guardarraíles que bloquean el auto-envío** (el borrador pasa a `blocked`, **no se envía solo**, queda esperando a una persona y se crea la alerta `ai_needs_human`): `needs_human=true` (reclamos, garantías/devoluciones, datos de pago o documentos sensibles, "quiero hablar con un humano/gerente", temas legales, precio/disponibilidad que no está en la base de conocimiento), confianza menor a `min_confidence` (si está configurada), fuera de horario cuando `auto_send_business_hours_only`, kill switch global o de línea, `do_not_contact`, tope `max_auto_per_hour` por asesor y `send_rate_per_hour` por línea, separación aleatoria de 2–6 s entre mensajes y "escribiendo…" simulado antes de enviar. **Estos valores son configurables, con valores por defecto seguros.**
9. **Auditoría total:** cada borrador guarda quién lo resolvió y cómo (`sent`, `sent_edited`, `auto_sent`, `discarded`, `stale`, `blocked`, `failed`), tiempos, modelo, versión del prompt, tokens y latencia. Cada envío automático genera una entrada visible en el historial del chat ("🤖 Enviado automáticamente a los 5 min") y una notificación al asesor.
10. **Aprendizaje:** al editar o descartar, guardar en `ai_feedback` el original vs. el final. En el módulo de entrenamiento mostrar "lo que más corriges" y proponer ajustes al prompt (el asesor los acepta o no).

**Panel "Cómo hablar con este cliente" (guía para el asesor, aunque no use el borrador)**
Visible junto al chat, se actualiza con cada mensaje: tono recomendado, **siguiente mejor acción**, **objeciones probables** y cómo responderlas, **datos que faltan** (ciudad, modelo, forma de pago, documentos), alternativas de respuesta (2), **banderas** (cliente molesto, mayorista, intención de compra alta, riesgo de abandono), y el **resumen en 2 líneas** de la conversación. Si el asesor escribe un mensaje propio, un botón "Mejorar redacción" lo corrige y suaviza sin cambiar el sentido.

**Métricas del copiloto** (pantalla Dashboard → pestaña IA): % enviados tal cual / editados / descartados / automáticos / bloqueados, tiempo medio de respuesta con y sin IA, ahorro de tiempo estimado, borradores por asesor y por línea, errores.

---

### BLOQUE 7 · SECCIÓN "ENTRENAMIENTO IA" — debe funcionar IGUAL que mi proyecto **AI Chat Connect**

**Antes de construir esta sección, abre y analiza mi otro proyecto de Lovable llamado "AI Chat Connect"** (está en mi cuenta; si puedes referenciarlo o hacerle remix, hazlo) y **replica su funcionamiento**: misma estructura de pantalla, mismos campos, mismas validaciones y el mismo flujo. Esa es mi fuente de verdad para esta sección; solo adáptala a que ahora hay **varios asesores/líneas**, cada uno con **su propia IA entrenada**. Si algún detalle no se puede ver en ese proyecto, usa esta especificación mínima:

1. **Una pestaña por asesor/línea** (el admin y el supervisor ven todas; el asesor solo la suya).
2. **Proveedor de IA:** selector (Lovable AI / z.ai / compatible OpenAI), **modelo**, **API key** (campo enmascarado, se guarda cifrada en el servidor, botón "Probar conexión", nunca se muestra de vuelta) y URL base opcional.
3. **Prompt de comportamiento** (system prompt) con editor grande, plantilla inicial para ventas por WhatsApp de ALVAGARA y contador de caracteres.
4. **Personalidad y reglas:** tono, idioma, firma, "siempre haz / nunca hagas", reglas de escalamiento (cuándo pasar a humano o a la gerente), horarios y políticas del negocio, formas de pago (Vanti Listo, Addi, Sistecrédito, contado, transferencias), direcciones y horarios de la tienda.
5. **Base de conocimiento:** FAQ, catálogo/precios, políticas, textos y documentos (PDF/TXT/CSV subidos a Storage y troceados), con activar/desactivar cada ítem y búsqueda semántica o por palabras clave para traer solo lo relevante al prompt.
6. **Ejemplos de conversaciones ("así sí responde bien"):** pares cliente→respuesta ideal; botón **"Usar esta conversación como ejemplo"** desde la bandeja.
7. **Vinculación de WhatsApp por QR** de la línea de ese asesor (la misma de la pantalla Líneas) con el estado de conexión — como en AI Chat Connect.
8. **Probador (playground):** chat de simulación donde el asesor escribe como si fuera el cliente y ve cómo respondería la IA **con el entrenamiento actual**, mostrando qué fragmentos de la base de conocimiento usó; opción de cargar una conversación real como contexto.
9. **Versionado:** cada guardado crea una versión (`ai_prompt_versions`) con comparación y **restaurar versión anterior**.
10. **Parámetros del copiloto por asesor:** modo por defecto (`off/copilot/auto`), **segundos del contador (por defecto 300)**, **envío automático al vencer (sí/no)**, solo en horario laboral, tope de automáticos por hora, confianza mínima, "escribiendo…" simulado, temas que **siempre** requieren humano.
11. **Métricas del asesor** (aceptación, ediciones frecuentes, descartes) y **sugerencias de mejora** del prompt basadas en `ai_feedback`.
12. Interruptor general **"Activar/Pausar mi IA"** visible en la barra superior.

---

### BLOQUE 8 · MONITOREO (todo el dashboard del Monitor, sin perder nada)

Pantalla **Dashboard** idéntica en funciones a F1–F12 del inventario, en tiempo casi real:
- Filtros Desde/Hasta (días de Colombia, por defecto hoy), línea, asesor; botones Actualizar, Excel, Base de clientes; auto-refresco.
- **Banda de alertas** (E5) con pestañas por asesor y contador, tabla Cliente/Esperando/Etapa/Resumen, clic abre la conversación, título del navegador con `(N)`.
- **9 KPIs** con tooltip y clic que filtra: Conversaciones · Nuevas · ⚠ Esperando · Sin leer · Frías · 1.ª respuesta promedio · Respuesta promedio · Fuera de SLA · 📞 Llamadas (perdidas).
- **Tabla Por línea/asesor** con todas las columnas de F5, 🟢/🔴 "Última lectura" y el problema en palabras; **glosario** desplegable con los textos de `AYUDA` del HTML original.
- Gráficas: **nuevas por hora**, **respondidas por hora** (sin automáticos), **temas**, **etapas** (y agrega formas de pago, modelos top 15, ciudades top 10 que el endpoint ya calcula).
- Tabla de conversaciones con filtros (F10) y panel lateral de conversación (F11).
- **Panel de estado de la IA** (D4): progreso, procesadas/faltan/% listo/tiempo estimado, última revisión, revisadas hoy, cola, errores, botón "Actualizar con lo revisado por IA (N nuevas)".
- ⭐ **Nuevo:** comparativo diario y semanal por asesor, ranking, tendencia de SLA y de tiempos de respuesta.
- Todas las cifras deben calcularse con **las mismas reglas** que `04_REGLAS_ANALISIS.ts` (tiempos solo dentro del horario laboral 09:00–18:00 lun–vie, SLA 15 min, fría 24 h, etc.), y esos valores se editan en Configuración.

### BLOQUE 9 · Alertas y notificaciones

Implementa E1–E7: **cliente esperando** > `wait_minutes` (15) solo en horario laboral, repetición cada 30 min, aviso inmediato a nuevos, se olvidan al responder, tope de 48 h; **línea sin datos** > 30 min con explicación; **llamada perdida**. Canales: banda en la app, **notificación del navegador (Web Push) con sonido**, y opcionalmente correo. Nuevas: **borrador por vencer (60 s)**, **borrador enviado automáticamente**, **IA necesita humano**, **línea desvinculada/baneada**. Preferencias por usuario (qué alertas y por qué canal) y "no molestar".

---

### BLOQUE 10 · Embudo, seguimiento y oportunidades (G5/G6 como pantallas vivas)

- **Pipeline Kanban** con las etapas del Monitor en este orden: En conversación · Solo mensaje automatizado · Cotizado · Pasado a gerente · En financiación · Visita agendada · Sin respuesta · **Venta cerrada** · **Perdido** (editables). Tarjetas con cliente, producto/modelo, precio cotizado, asesor, tiempo de espera, temperatura; arrastrar para cambiar etapa (queda en `stage_history`); totales por columna; vista lista alternativa.
- **Seguimiento** (réplica de `exportar_seguimiento.py`): una vista por asesor, ordenada por prioridad **1 Urgente / 2 Alta / 3 Media / 4 Baja** (`followUpPriority`), con "Abrir chat", último mensaje y de quién, siguiente paso (IA), y **columnas editables ¿Contactado? (Sí/No/No contestó) · Fecha de contacto · Resultado/notas** guardadas en `tasks`. Crear tareas y recordatorios con fecha/hora y alerta.
- **Oportunidades de cierre** (réplica de `exportar_oportunidades.py`): puntaje 0–100 con `opportunityScore()`, niveles Alta ≥ 60 / Media 35–59, "Por qué puede cerrar", "Acción sugerida", una vista por asesor.
- **Clientes** (réplica de `exportar_clientes.py`): base unificada **un cliente por número**, fuente "Conversación leída / Directorio de WhatsApp", líneas y asesores combinados, "Oculto por WhatsApp" cuando no hay número; importar/exportar.

### BLOQUE 11 · Exportes (los 6, más descargas)

Botones y Edge Functions que generen y entreguen por URL firmada: (1) Excel de conversaciones (35 columnas + hoja Resumen por línea), (2) Base de clientes (Resumen/Clientes/Por línea con las mismas fórmulas), (3) Conversaciones de una línea (Resumen/Conversaciones/Mensajes), (4) CSV de contactos para Google (`First Name, Last Name, Notes, Labels, Phone 1 - Label, Phone 1 - Value`, etiqueta `Clientes {asesor}`, por línea o unificado sin repetidos), (5) Lista de seguimiento por asesor, (6) Oportunidades de cierre por asesor. Mismo formato visual (encabezado verde `#128C7E`, filtros, paneles congelados, lista desplegable Sí/No/No contestó). Solo roles autorizados; cada exporte queda en `audit_log` con aviso de datos personales (Ley 1581 de 2012).

### BLOQUE 12 · Configuración (equivale a `config.json`)

Pantallas para: horario laboral y días; SLA; horas para "fría"; horas para "sin respuesta"; patrones de mensajes automáticos y de seguimiento; **catálogos editables** (productos, modelos, formas de pago, ciudades, regex de mayorista/visita/financiación/gerente/cortesía/traspaso) con **probador de reglas** (pegar un chat y ver la etapa resultante); alertas (todos los campos de E6); parámetros de la IA de revisión (modelos de día/noche, `settle_minutes`, `days_back`, pausas); nombre del negocio y de la gerente (se inyectan en los prompts); interruptores globales (**kill switch de envío**, auto-envío global, confirmaciones de lectura **apagadas por defecto**); retención de datos; plantillas y respuestas rápidas; etiquetas; usuarios y roles; registro de auditoría.

### BLOQUE 13 · Privacidad, seguridad y cumplimiento (Ley 1581 de 2012, Habeas Data)

- RLS en **todas** las tablas; ninguna clave en el frontend; secretos en el servidor; HTTPS; CORS restringido al dominio del CRM; validación con `zod` en cada Edge Function; límites de tasa; sanitización de HTML/Markdown de mensajes; **logs sin números ni contenido de mensajes**.
- Datos personales: aviso/autorización de tratamiento, `consent_status`, `do_not_contact`, **derechos de acceso, rectificación y supresión** (pantalla de solicitudes y botón "exportar/eliminar datos de este contacto" con borrado lógico + purga programada), retención configurable, cifrado de credenciales de sesión del puente y de las API keys.
- Auditoría de: envíos, exportes, ver número oculto, cambios de configuración, cambios de entrenamiento de IA, inicios de sesión.
- Al enviar datos a la IA, enviar **solo el contexto necesario** (últimos mensajes + ficha mínima) y registrar el proveedor. Opción de proveedor "local/compatible OpenAI" para quien no quiera nube.
- **Nunca** subir a Lovable/GitHub datos reales de clientes ni `monitor.db`; usar datos de ejemplo ficticios en el seed.

### BLOQUE 14 · "Listo para producción": calidad, observabilidad y entrega

- Estados de carga, vacío y error en toda pantalla; manejo de reconexión de Realtime; accesibilidad (teclado, contraste); i18n centralizado (es-CO).
- Rendimiento: índices del esquema, paginación del servidor, listas virtualizadas, consultas agregadas del dashboard con vistas/funciones SQL (no traer todos los mensajes al navegador).
- **Observabilidad:** tabla de errores de Edge Functions y pantalla "Salud del sistema" (estado de cada línea, cola de envío, cola de IA, último `draft-dispatcher`, borradores atascados). Alerta si el dispatcher no corre en 3 min.
- **Pruebas:** unitarias del `analyzer.ts` (casos: cotizado, gerente + "Listoo dalee", visita + "gracias" + llamada perdida, "¿aún estás interesado?", horario laboral con mensaje a las 7 p. m.), de RLS, de la máquina de estados de `ai_drafts` (doble envío, invalidación por nuevo mensaje, pausa al editar, kill switch) y un flujo e2e: *mensaje entrante → borrador → contador → envío automático → ack*.
- **Datos de ejemplo (seed)** ficticios: 3 líneas, 3 asesores, 40 conversaciones variadas que ejerciten todas las etapas, esperas, llamadas perdidas y borradores.
- **Documentación:** `README.md` (arquitectura, variables de entorno, cómo desplegar el puente, cómo vincular una línea, cómo migrar el historial del Monitor, cómo rotar secretos), `CHECKLIST_FUNCIONES.md` que recorra **cada código A1…K3 del inventario** con estado (✅ implementado / 🔁 adaptado / ⏳ pendiente) y dónde está en la app.

---

## FASES DE CONSTRUCCIÓN (hazlas en este orden y deja la app funcionando al terminar cada una)

1. **Fundación:** proyecto, diseño (verde `#128C7E` como acento, estilo limpio tipo WhatsApp/CRM), Auth, roles, esquema SQL + RLS + seed, layout con navegación (Bandeja, Pipeline, Dashboard, Seguimiento, Oportunidades, Clientes, Líneas, Entrenamiento IA, Configuración).
2. **Líneas + ingesta:** pantalla Líneas, `wa-ingest`, `whatsapp-bridge/` (QR, eventos, heartbeat), importación del historial del Monitor, `analyzer.ts` integrado.
3. **Bandeja de solo lectura + Dashboard de monitoreo + alertas** (paridad total con el Monitor: Bloques 5 sin envío, 8 y 9).
4. **Envío manual** (`wa-send`, guardarraíles, cola, acks, respuestas rápidas, plantillas, notas, asignación, traspaso).
5. **Copiloto de IA:** `ai-suggest`, `ai_drafts`, contador de 5 min, `draft-dispatcher`, invalidaciones, panel "Cómo hablar con este cliente", métricas.
6. **Entrenamiento IA** (Bloque 7, replicando AI Chat Connect) y `ai-classify` (cola gradual).
7. **Embudo, seguimiento, oportunidades, clientes, tareas y los 6 exportes** (Bloques 10 y 11).
8. **Endurecimiento:** privacidad/habeas data, auditoría, salud del sistema, pruebas, documentación y `CHECKLIST_FUNCIONES.md` (Bloques 13 y 14).

**Reglas finales:** no omitas ninguna función del inventario; no simplifiques las reglas del analizador; no guardes secretos en el cliente; no crees tablas sin RLS; no pongas roles en `profiles`; no envíes ningún mensaje automático sin pasar por los guardarraíles; y **al terminar cada fase dime exactamente qué quedó hecho, qué es una adaptación y qué falta**.
