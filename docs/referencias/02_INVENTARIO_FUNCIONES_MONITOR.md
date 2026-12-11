# 02 · Inventario COMPLETO de funciones del Monitor WhatsApp (ALVAGARA)

> Este documento enumera **cada función** del programa original (extensión Chrome + servidor FastAPI/SQLite + dashboard + exportadores + arranque automático) y dice **dónde debe vivir en el CRM**.
> Cada fila tiene un código (`A1`, `B3`, …) que el prompt de Lovable (archivo 01) usa como lista de verificación: **ninguna se puede omitir**.
> La fuente de verdad es el código en `codigo_original_referencia/` (las rutas están entre paréntesis). La lógica de análisis ya está portada a TypeScript en `04_REGLAS_ANALISIS.ts` (verificada contra el Python con 4 conversaciones de prueba: 0 diferencias).

Leyenda de la columna **CRM**: ✅ se conserva igual · 🔁 se adapta (cambia la forma, no el resultado) · ⛔→✏️ regla original que cambia a propósito (ver sección J).

---

## A. Captura de datos (extensión Chrome MV3 · `extension/`)

| Cód. | Función | Detalle exacto | CRM |
|---|---|---|---|
| A1 | Lectura en modo **solo lectura** | Lee de la memoria de WhatsApp Web con la librería wa-js (`WPP.chat.list({onlyUsers:true})`, `WPP.chat.getMessages`). No abre chats, no llama `markIsRead`/`markIsUnread`/`sendSeen`/`openChat*`, no envía nada. Los clientes no ven doble check azul. | ⛔→✏️ (J1) |
| A2 | Intervalo de lectura | Cada `interval_min` minutos (default 10, mínimo 2). Alarma `chrome.alarms` "collect" como aviso principal (Chrome frena los `setInterval` de pestañas en segundo plano) y `setInterval` solo de respaldo; no se lee dos veces seguidas (separación mínima = 80 % del intervalo). | 🔁 el puente recibe eventos en tiempo real; conservar un "barrido de reconciliación" periódico |
| A3 | Lectura rápida por evento | Al evento `chat.new_message` espera 20 s (ráfaga) y lee; máximo 1 lectura rápida por minuto. Objetivo: que la alerta "cliente esperando" se entere en ~1 min de que el asesor ya respondió. | ✅ (en el CRM llega al instante por evento) |
| A4 | Cursor incremental | `/api/cursor?line=` devuelve `last_t` y `unread_count` por chat; solo se leen chats cuyo `last_t` o `unread_count` cambió. Ventana inicial `backfill_days` (default 3). Lee 80 mensajes si el chat ya es conocido, 400 si no (y reintenta con 400 si el primero leído es posterior al cursor). | 🔁 |
| A5 | Filtro de mensajes de sistema | Se descartan: `e2e_notification, notification, notification_template, gp2, protocol, broadcast_notification, debug, pinned_message, keep_in_chat, reaction, poll_update`. | ✅ |
| A6 | Serialización de mensaje | `id, t, from_me, type, body, duration, ack, forwarded, call`. `body` = texto (máx. 3000) o `caption` (máx. 1000); **nunca** miniaturas base64. Llamadas (`call_log`): `{outcome, duration, video, fields[]}` (resultado, duración, videollamada). | ✅ |
| A7 | Metadatos del chat | `chat_id, phone` (resuelve el número real de ids `@lid` con `contact.phoneNumber` / `getPnLidEntry`; si es un @usuario oculto → sin teléfono), `saved_name`, `push_name` (o `verifiedName`), `title`, `is_business_contact`, `unread_count`, `archived`, `pinned`, `labels` (nombres de etiquetas de WhatsApp Business), `last_t`. | ✅ |
| A8 | Envío por lotes | Lotes de 15 chats (`partial:true`) y un envío final con `total_chats, unread_chats, took_ms`. Pausa de 150 ms entre chats (suave con el navegador). | 🔁 |
| A9 | Reintento | Si el servidor no responde o la clave es incorrecta: no lee y reintenta en 1 minuto; reporta estado `error_servidor`. Lo no entregado se vuelve a leer porque el cursor lo manda el servidor. | ✅ cola con reintentos |
| A10 | Directorio de contactos | Cada 12 h (según `dir_at` del cursor) envía toda la lista de chats (nombre, número, etiquetas, archivado, última actividad; **sin mensajes**) en lotes de 200 a `/api/directory`. Tabla aparte para no alterar el cursor. | ✅ `directory_entries` |
| A11 | Relectura tras desconexión (resync) | Si una línea lleva > 2 h sin lecturas, el servidor abre una ventana de 24 h con `resync_from = min(última lectura, último mensaje) − 2 h`; la extensión relee todos los chats con actividad posterior y el servidor ignora lo repetido. Sirve para cambio de teléfono / re-vinculación. | ✅ `resync_windows` |
| A12 | Reporte de estado (heartbeat) | En cada alarma: versión de extensión, pestañas de WhatsApp (`status`, `discarded`, `frozen`, `page`= estado `cargando / sin_sesion / lista / error_servidor / sin_libreria / sin_extension / recargada`), versión de WhatsApp Web, línea detectada. **Sin datos de clientes.** | ✅ |
| A13 | Autocuración de pestañas | Si la pestaña está descargada (`discarded`) o sin cargar (`unloaded`, típico tras reiniciar el PC) la recarga. `onStartup`: revisa pestañas al minuto (alarma `startup`). | 🔁 reconexión automática del puente |
| A14 | Carga tardía de wa-js | No va en `content_scripts`: `bridge.js` espera `#pane-side` + 8 s y pide a `background.js` inyectar `preconfig.js` + `wppconnect-wa.js` (mundo MAIN). `collector.js` reporta `sin_libreria` solo si la lista lleva > 3 min sin `window.WPP`. | 🔁 |
| A15 | Preconfiguración de wa-js | `deviceName:false, disableGoogleAnalytics:true, sendStatusToDevice:false, syncAllStatus:false, liveLocationLimit:0`, sin servidores de link-preview. | 🔁 |
| A16 | Pantalla de configuración | Línea, asesor, servidor, clave de acceso, intervalo, historial inicial; botones Guardar y **Probar conexión**; muestra último envío correcto/error y nº de chats. | 🔁 pantalla "Líneas" (gestión + estado) |
| A17 | Detección automática de la línea | `WPP.conn.getMyUserId()` identifica el número del perfil; el servidor lo confirma en la primera ingesta. | ✅ |

## B. Servidor y API (`backend/app.py`)

| Cód. | Función | Detalle exacto | CRM |
|---|---|---|---|
| B1 | Endpoints | `GET /api/health`, `GET /api/cursor`, `POST /api/ingest`, `POST /api/directory`, `POST /api/heartbeat`, `GET /api/estado_lineas`, `GET /api/summary`, `GET /api/conversations`, `GET /api/chat`, `GET /api/export.xlsx`, `GET /api/clientes.xlsx`, `GET /api/alerts`, `POST /api/ia/revisar`, `GET /api/ia/estado`, `POST /api/summarize`. | 🔁 Edge Functions + consultas a la BD |
| B2 | Seguridad | Token `X-Token` en la extensión; escucha solo `127.0.0.1`; sin CORS; middleware que rechaza `Host` ≠ localhost (anti DNS-rebinding); el log nunca imprime números ni mensajes. | ⛔→✏️ (J3) |
| B3 | Ingesta idempotente | `INSERT … ON CONFLICT DO UPDATE` con `COALESCE`: **nunca borra y no pisa nombre/título/etiquetas con vacío**; `last_t = MAX`; mensaje existente solo actualiza `ack/body/duration/extra`. Cuenta mensajes nuevos. Registra fila en `syncs` salvo lotes parciales. | ✅ |
| B4 | `same_chat` | Si WhatsApp cambia el id de un chat (`número@c.us` ↔ `@lid`) se guarda en el chat existente con el mismo teléfono (no parte la conversación). | ✅ |
| B5 | `same_message` | Reconoce el mismo mensaje con otro id (cambio de chat id) por clave (3.ª parte del id) + remitente + hora. | ✅ |
| B6 | Normalización de línea | `norm_line`: solo dígitos; si son 12 y empiezan por 57 → quita el 57. | ✅ |
| B7 | Configuración (`config.json`) | `host, port, token (autogenerado), lines {número: asesor}, business_hours {start 09:00, end 18:00, days [0..4]}, sla_minutes 15, cold_after_hours 24, auto_reply_patterns, followup_patterns, ollama {enabled,url,model,model_day,model_night,every_minutes,timeout_sec,num_ctx,num_thread_day,num_thread_night,pause_seconds_day,pause_seconds_night,settle_minutes,days_back,batch,max_minutes_per_round,only_after_hours}, alerts {…}, no_reply_hours (3)`. | 🔁 tabla `org_settings` + pantalla Configuración |
| B8 | Rango de fechas | `day_range(date_from,date_to)`: días calendario de Colombia (UTC-5), por defecto hoy. | ✅ |
| B9 | `build_conversations` | Analiza cada chat con mensajes en el rango; **mezcla la IA**: si `ai_summary_t ≥ last_t` la etapa/tema/evidencia/mayorista salen de la IA (`stage_source = "IA"`); si no, `"reglas (IA pendiente)"`; si solo hubo saludo automático `"reglas (no requiere IA)"`. Nombre = guardado → perfil → detectado. `is_new` = primer mensaje de todos los tiempos dentro del rango. | ✅ |
| B10 | `/api/summary` | KPIs, tabla por línea, conversaciones nuevas por hora, **respondidas por hora**, temas, etapas, formas de pago, modelos (top 15), ciudades (top 10), estado de la IA, última lectura, versión de extensión/WhatsApp y `problem` si la línea lleva > `stale_line_minutes` sin datos. (Detalle en sección F.) | ✅ |
| B11 | `/api/conversations` | Filtros: `stage`, `only` ∈ {waiting, unread, cold, wholesale, calls, missed_calls}, `q` (búsqueda de texto libre sobre toda la fila: número, nombre, producto, ciudad…). Devuelve además los campos `_txt` (tiempos formateados). | ✅ |
| B12 | `/api/chat` | Meta del chat + todos los mensajes + análisis completo. | ✅ |
| B13 | Hilos de fondo | `_alert_loop` (cada minuto, espera inicial 60 s), `ia_worker.worker`, `_summary_loop`. Selección automática de puerto libre. | 🔁 pg_cron / Edge Functions programadas |

## C. Motor de análisis sin IA (`backend/analyzer.py` → `04_REGLAS_ANALISIS.ts`)

| Cód. | Función | Regla exacta |
|---|---|---|
| C1 | Catálogo de **productos** (15) | iPhone, Samsung, Xiaomi/Redmi/Poco, Motorola, Google Pixel, Otros celulares, MacBook, Portátil, iPad/Tablet, Nintendo, PlayStation/Xbox, Reloj, Audífonos, Starlink, Accesorios (regex). Se usan primero los productos que **pide el cliente**; si no hay, los que **ofrece el asesor** (ignorando mensajes de > 600 caracteres = listas de precios). Ordenados por nº de menciones y luego por primera aparición. |
| C2 | **Modelos** de iPhone | `iphone 11–19 / X / XR / XS` + `pro max / pro / plus / air / mini / e`. |
| C3 | **Formas de pago** (8) | Vanti Listo, Addi, Sistecrédito, Crédito/cuotas, Contado/efectivo, Transferencia (Nequi, Daviplata, Bancolombia…), Tarjeta/datáfono, Abono/separar. |
| C4 | **Ciudades** (≈ 60) | Solo las que escribe el cliente; con nombre canónico con tilde. |
| C5 | **Precios cotizados** | Solo de mensajes del asesor (no automáticos). Formatos `$4.800.000`, `4.800.000`; `$4.800` (300–20.000 con `$`) se interpreta como miles → 4.800.000; rango válido 50.000–40.000.000. |
| C6 | **Mayorista** | `revend, mayorist, al por mayor, cantidad mínima, para (mi|un|el) negocio, cámara de comercio, distribu, por cantidad, precio de mayor`. |
| C7 | **Nombre del cliente** | `mi nombre es / me llamo / habla(s) con` + 1–2 palabras capitalizadas (solo mensajes del cliente). Nombre del asesor: lo mismo o `Soy Nombre Apellido`. |
| C8 | **Mensaje automático** | Tipos `automated_greeting_message`, `away_message` o el texto contiene un patrón de `auto_reply_patterns`. No cuenta como respuesta del asesor. En un empate de segundo el saludo va **después** del mensaje del cliente. |
| C9 | **Tiempos de respuesta** | Solo dentro del **horario laboral** (09:00–18:00 lun–vie, `business_seconds`): 1.ª respuesta, promedio, mediana, máxima, nº de respuestas, **fuera de SLA** (> `sla_minutes`), cuánto tarda el cliente en contestar, duración total. También se guardan los tiempos en reloj corrido (`*_raw_sec`). |
| C10 | **Esperando respuesta** | El último mensaje "humano" es del cliente. **No cuenta como espera**: (a) mensajes de cortesía del cliente tras la última respuesta ("gracias", "ok", "listo 👍", stickers…) → `closed_reason="cortesía"`; (b) el asesor cerró/traspasó (`HANDOFF_RE`: "el gerente se comunicará…", "quedo atento", "feliz día"…) y el cliente solo confirmó con un mensaje corto sin `?` ni números → `"traspaso / despedida"`. Espera medida en horario laboral (`waiting_sec`) y en reloj corrido (`waiting_raw_sec`). |
| C11 | **Etapas** (prioridad) | `Visita agendada` > `En financiación` > `Pasado a gerente` > `Cotizado` > `En conversación`. Además: **`Solo mensaje automatizado`** (nadie del equipo escribió) y **`Sin respuesta`** (el asesor fue el último y el cliente no volvió: ≥ `no_reply_hours`=3 h o mensaje de seguimiento "¿aún estás interesado?"). Visita = lugar+compromiso o "te esperamos" y **no** una llamada. Financiación = proveedor (Vanti/Addi/Sistecrédito/crédito…) **y** trámite en proceso (recibo del gas, cédula, PPT, cupo, estudio, aprobado, documentos…). Cada etapa guarda `stage_evidence` (frase de 160 caracteres). Etapas manuales extra: `Venta cerrada`, `Perdido`. |
| C12 | **Fría** | El último mensaje es del asesor y pasaron > `cold_after_hours` (24 h), salvo `Venta cerrada`. |
| C13 | **Tema principal** | Primer producto, o "Compra mayorista", o "Sin producto identificado". |
| C14 | **Llamadas** | Del tipo `call_log`: del cliente/del asesor, **perdidas** (resultado contiene miss/reject/declin/unanswer/busy/cancel/timeout/perdid, o hay detalle sin resultado ni duración), videollamadas, segundos en llamada. |
| C15 | **Contadores** | `n_msgs, n_in, n_out, n_out_auto, n_audio (ptt/audio), n_media (image/video/document/sticker)`. |
| C16 | **Resumen automático** | "Mayorista/Cliente · interesado en … · pago: … · ciudad · cotizado: … · 📞 llamadas (…) · etapa: … · ⚠ esperando respuesta hace X (en horario laboral)". |
| C17 | `fmt_secs` / `fmt_cop` | `s`, `min`, `h mm min`, `d h` (≥ 48 h); pesos con puntos. |

## D. IA (en el original: Ollama local · en el CRM: proveedor configurable)

| Cód. | Función | Detalle exacto | CRM |
|---|---|---|---|
| D1 | **Clasificador de conversaciones** (`classifier.py`) | La IA **no elige la etapa**: responde 5 preguntas sí/no (`cotizado, paso_a_gerente, financiacion_iniciada, visita_agendada, cliente_dejo_de_responder`) + `tema` (lista cerrada), `modelo`, `mayorista`, `resumen` (≤ 25 palabras), `siguiente_paso` (≤ 15 palabras), `temperatura` (caliente/tibio/frío), `evidencia` (frase copiada). El **programa** calcula la etapa con `stage_from_answers`. Salida con esquema JSON forzado, temperatura 0, últimos 40 mensajes, textos > 350 caracteres recortados, mensajes marcados `[AUTOMÁTICO]`. | ✅ `ai-classify` (prompt y esquema en el .ts) |
| D2 | **Revisión gradual** (`ia_worker.py`) | Una conversación a la vez con pausas. Orden: (1) las pedidas con **"Revisar con IA ahora"**, (2) las de hoy sin revisar o con mensajes nuevos (las más recientes primero), (3) días anteriores hasta `days_back` (2). Espera `settle_minutes` (10) desde el último mensaje. Horario laboral: modelo liviano, pocos hilos, pausa 30 s; fuera de horario: modelo grande, pausa 2 s. Conversaciones sin mensajes humanos se marcan resueltas sin IA. En error: espera 120 s. Estado: en curso, últimas, segundos, revisadas hoy, errores, cola. | 🔁 cola `ai_review_queue` + cron |
| D3 | **Resumidor opcional** (`summarizer.py`) | `resumen`, `producto`, `nombre_cliente`, `siguiente_paso`, `temperatura`; configurable `every_minutes, batch, max_minutes_per_round, only_after_hours, days_back`. | ✅ (se fusiona con D1) |
| D4 | **Estado de la IA en el dashboard** | Barra de progreso, ✅ procesadas, ⏳ faltan, % listo, tiempo estimado, "no requieren IA", última revisión, revisadas hoy, en fila, último error, botón "🔄 Actualizar con lo revisado por IA (N nuevas)" (consulta cada 30 s). | ✅ |
| D5 | Botón **"🤖 Revisar con IA ahora"** por conversación | Pone la conversación de primera en la fila. | ✅ |

## E. Alertas (`backend/alerts.py`)

| Cód. | Función | Detalle exacto | CRM |
|---|---|---|---|
| E1 | Cliente esperando | Cada minuto, **solo en horario laboral** (`only_business_hours`): chats con `waiting` y `waiting_sec ≥ wait_minutes` (15) y reloj corrido ≤ `ignore_after_hours` (48). Más antiguos primero. | ✅ |
| E2 | Notificación por asesor | Una por asesor: "⚠ {asesor}: N clientes esperando respuesta" + hasta 3 nombres con su tiempo. Al hacer clic abre el dashboard filtrado por ese asesor. | 🔁 notificación del navegador + sonido + banda en la app |
| E3 | Recordatorios | Cada `repeat_minutes` (30) mientras sigan esperando; aviso inmediato si entra un cliente nuevo a la lista; al responderle se "olvida". | ✅ |
| E4 | Línea sin datos | Si una línea no envía datos hace > `stale_line_minutes` (30): "🔴 {asesor}: sin datos hace N min" + **explicación en palabras** (`line_problem`: reinicio del PC, sin pestaña, Chrome durmió la pestaña, pide QR, wa-js incompatible, extensión sin recargar, clave incorrecta, cargando…). | ✅ (textos adaptados al puente) |
| E5 | Banda naranja del dashboard | Pestañas por asesor con contador; tabla Cliente/Esperando/Etapa/Resumen; clic abre la conversación; se refresca cada minuto; el título de la pestaña muestra `(N)`; "fuera de horario: sin notificaciones". Admite `?advisor=` y `?only=` en la URL. | ✅ |
| E6 | Ajustes | `enabled, wait_minutes, repeat_minutes, ignore_after_hours, stale_line_minutes, only_business_hours, windows_notification`. | ✅ pantalla Configuración |
| E7 | Llamada perdida | Cuenta como señal en la espera y se marca "📞 llamada perdida" en la alerta. | ✅ |

## F. Dashboard (`backend/static/index.html`) — cada elemento visible

| Cód. | Elemento | Detalle |
|---|---|---|
| F1 | Encabezado | Filtros **Desde / Hasta**, selector de **línea** ("Todas las líneas" + `311 251 9377 · Daniel`), botones **Actualizar**, **⬇ Excel**, **⬇ Base de clientes**. Auto-refresco cada 2 min (si el panel de chat no está abierto). |
| F2 | Banda de alertas | Ver E5. |
| F3 | Panel de IA | Ver D4 (o "IA local apagada: etapas y temas por reglas"). |
| F4 | **9 KPIs** | Conversaciones · Nuevas · ⚠ Esperando respuesta* · Con mensajes sin leer* · Frías (sin respuesta del cliente)* · 1.ª respuesta promedio · Respuesta promedio · Respuestas fuera de SLA · 📞 Llamadas (N perdidas)*. (*clic = filtra la tabla de conversaciones.) Cada KPI con tooltip explicativo. |
| F5 | Tabla **Por línea / asesor** | Línea · Asesor · Conversaciones · Nuevas · Sin leer (ahora) · Esperando (pastilla naranja) · Frías · Mayoristas · 1.ª respuesta · Resp. prom. · Fuera SLA (pastilla roja) · Llamadas (cliente/asesor + perdidas) · Msgs cliente/asesor · **Última lectura** (🟢 < 30 min / 🔴, "hace N min", tooltip con versión de extensión y de WhatsApp Web, y el `problem` en rojo). Encabezados con tooltip. |
| F6 | **Glosario** desplegable "¿Qué significa cada columna?" | Textos: Conversaciones, Nuevas, Sin leer (ahora), Esperando, Frías, Mayoristas, 1.ª respuesta, Resp. prom., Fuera SLA, Llamadas, Msgs cliente/asesor, Última lectura (copiar tal cual de `AYUDA` en el HTML). |
| F7 | Gráfica **Conversaciones nuevas por hora** | Barras apiladas 0–23 h por asesor (hora del primer mensaje del cliente). |
| F8 | Gráfica **Conversaciones respondidas por hora** | Barras apiladas por asesor: chats a los que una persona escribió en esa hora (sin automáticos, llamadas, revocados ni `ciphertext`). |
| F9 | Gráfica **Temas** y **Etapas** | Barras horizontales (alto dinámico por nº de etiquetas). |
| F10 | Tabla **Conversaciones (N)** | Buscador (300 ms), filtro `only` (Todas / ⚠ Esperando / Sin leer / Frías / Mayoristas / 📞 Con llamadas / 📞 Perdidas), filtro de etapa. Columnas: Línea+asesor · Cliente (nombre, +57 número, pastillas: N sin leer, esperando X, nueva, mayorista, 📞) · Resumen (IA o automático + "➜ siguiente paso") · Etapa (🤖 IA / reglas, tooltip con evidencia) · Último (fecha + quién) · 1.ª resp. · Resp. prom. · Msgs in/out. Clic → panel. |
| F11 | **Panel de conversación** (lateral) | Encabezado con nombre, número, línea, asesor, etapa (fuente), tema, evidencia, botón "Revisar con IA ahora", resumen, tiempos (1.ª respuesta, promedio, cliente tarda, duración). Mensajes estilo WhatsApp (verdes los del asesor, automáticos atenuados en cursiva, notas de voz con segundos, llamadas con "contestada, N min / NO contestada", videollamada, imagen/video/documento/sticker/eliminado/no disponible), hora, scroll al final. |
| F12 | Detalles | `document.title` con contador, parámetros de URL, formatos `es-CO`, números `311 251 9377`. |

## G. Exportes (6)

| Cód. | Exporte | Contenido exacto |
|---|---|---|
| G1 | **Excel de conversaciones** (`/api/export.xlsx`) | Hoja *Conversaciones* con 35 columnas: Línea, Asesor, Número, Nombre, Etapa, Tema, Productos, Modelos, Mayorista, Forma de pago, Ciudad, Precios cotizados, Sin leer, Esperando, Espera actual, Fría, Nueva, Inicio, Último mensaje, Duración, 1.ª respuesta, Resp. promedio, Resp. máxima, Fuera de SLA, Msgs cliente/asesor/automáticos, Notas de voz, Llamadas (cliente/asesor/perdidas), Tiempo en llamada, Etiquetas, Resumen, Resumen IA. Hoja *Resumen por línea*. Encabezado verde `#128C7E`, filtros, panel congelado. |
| G2 | **Base de clientes** (`exportar_clientes.py`) | Une conversaciones leídas + directorio, **un cliente por número** (si el número está oculto, por id). Hojas *Resumen* (totales con fórmulas, por asesor, notas), *Clientes* (23 columnas, líneas y asesores combinados, primer/último contacto, productos/modelos/ciudades/pagos fusionados) y *Por línea*. Fuente: "Conversación leída" / "Directorio de WhatsApp". "Oculto por WhatsApp" cuando no hay teléfono. |
| G3 | **Conversaciones por línea** (`exportar_conversaciones.py <línea>`) | Hojas *Resumen*, *Conversaciones* (22 columnas) y *Mensajes* (cada mensaje con fecha, quién escribe, tipo, texto; llamadas descritas). |
| G4 | **Contactos para Google** (`exportar_contactos_google.py [--todas]`) | CSV `First Name, Last Name, Notes, Labels, Phone 1 - Label, Phone 1 - Value`; etiqueta "Clientes {asesor}" (y "Clientes ALVAGARA" en el unificado); número `+57…`; omite números ocultos y repetidos; un archivo por línea o uno unificado sin repetidos con una etiqueta y una nota por línea. |
| G5 | **Lista de seguimiento** (`exportar_seguimiento.py`) | Una hoja por asesor ordenada por prioridad: **1 Urgente** (esperando) · **2 Alta** (caliente IA o Visita/Financiación/Gerente) · **3 Media** (Cotizado/En conversación/tibio) · **4 Baja**. Columnas: Prioridad, Nombre, Teléfono, **Abrir chat (enlace `wa.me`)**, Etapa, Temperatura, Esperando (h), Tema, Productos, Modelos, Precio, Mayorista, Último contacto, Último mensaje de, Último mensaje, Siguiente paso (IA), Resumen, **¿Contactado? (lista Sí/No/No contestó), Fecha de contacto, Resultado/notas**. Hoja *Resumen* con conteos por prioridad y asesor. |
| G6 | **Oportunidades de cierre** (`exportar_oportunidades.py`) | Puntaje 0–100 (+40 visita, +40 financiación, +20 gerente, +20 cotizado, +30 caliente / +12 tibio / −15 frío, +20 abonar/separar o +10 forma de pago, +8 modelo, +5 ciudad, +8 con ≥ 4 mensajes (+12 con ≥ 8), +15 esperando, −10 dejó de responder). **Alta ≥ 60, Media 35–59.** Excluye "Solo mensaje automatizado" y chats sin mensajes del cliente. Columnas incluyen "Por qué puede cerrar" y "Acción sugerida". Una hoja por asesor + *Resumen*. |

En el CRM estos 6 exportes son **botones en la UI y vistas dentro de la app** (G5 y G6 son pantallas "Seguimiento" y "Oportunidades" con las mismas columnas y una columna editable "¿Contactado?/Fecha/Resultado" que se guarda en `tasks`), y además se pueden descargar en XLSX/CSV.

## H. Operación y arranque

| Cód. | Función | CRM |
|---|---|---|
| H1 | `instalar.bat` / `iniciar_monitor.bat` (venv, `pip install fastapi uvicorn openpyxl`, abrir navegador). | 🔁 Despliegue del puente en un servidor (Docker + reinicio automático) |
| H2 | `arranque_automatico.ps1` + `instalar_arranque.ps1`: al iniciar sesión espera 45 s, inicia el servidor si no responde, espera hasta 6 min el reporte de cada línea (`/api/estado_lineas`), y a las líneas sin pestaña les abre `web.whatsapp.com` en el perfil de Chrome cuyo nombre contiene el número. Registro en `arranque.log`. Modo `-Prueba`. | 🔁 supervisor del puente: reconectar sesiones al arrancar, alerta si una sesión no vuelve |
| H3 | Recomendaciones: PC sin suspensión, horario activo de Windows Update, "Mantener siempre activos estos sitios". | 🔁 desaparecen al correr en servidor |
| H4 | `.gitignore`: nunca versionar `datos/`, `*.db`, `*.xlsx`, `*.csv`, `config.json`. | ✅ nunca subir datos reales al repositorio |

## I. Datos que se guardan (resumen de tablas)

`chats` (línea, chat_id, phone, saved_name, push_name, title, is_business_contact, unread_count, archived, pinned, labels, last_t, first_seen, updated_at, ai_summary, ai_summary_t) · `messages` (id, line, chat_id, t, from_me, type, body, duration, ack, forwarded, extra) · `directory` · `syncs` · `resync`. → ver `03_ESQUEMA_BASE_DE_DATOS.sql`.

## J. Reglas inquebrantables del original y qué pasa con ellas en el CRM

| Cód. | Regla original | Decisión para el CRM |
|---|---|---|
| J1 | "Nunca enviar mensajes ni marcar como leído" | **Cambia a propósito**: el CRM debe poder responder. Se conserva la filosofía: (a) **por defecto no se marca leído** (`send_read_receipts=false`) salvo que el asesor lo active; (b) todo envío queda auditado con su origen (`crm_manual`, `ai_draft_sent`, `ai_auto_sent`); (c) kill switch global y por línea; (d) límite de envíos por hora; (e) las líneas en modo `monitor_extension` siguen siendo **solo lectura**. |
| J2 | "No cambiar ajustes de la cuenta de WhatsApp" | Se mantiene: el CRM/puente no cambia nombre, estado ni foto de la cuenta. |
| J3 | "Servidor solo en 127.0.0.1, sin CORS" | Cambia por el despliegue en servidor: HTTPS obligatorio, autenticación de usuarios, RLS por rol/línea, firma HMAC entre puente y CRM, secretos en el servidor, CORS restringido al dominio del CRM. |
| J4 | "No enviar datos a servicios externos; la IA solo local (Ollama)" | Cambia: la IA ahora es un proveedor externo configurable. Obligaciones nuevas: aviso de privacidad / autorización de tratamiento (Ley 1581 de 2012), no enviar a la IA más contexto del necesario, no guardar claves en el navegador, registro de qué proveedor procesó qué, opción de proveedor local/compatible OpenAI si se quiere volver a lo local. |
| J5 | "Datos personales: no imprimir conversaciones en logs, no versionar datos" | Se mantiene y se amplía: logs sin PII, `audit_log`, exportes solo para roles autorizados, retención configurable, derecho de acceso/rectificación/supresión. |

## K. Ideas pendientes del original (conviene incluirlas)

1. Detección de **"Venta cerrada"** más precisa (comprobantes, facturas) — hoy solo manual.
2. **Comparativo diario y semanal por asesor.**
3. Migrar a la **API oficial de WhatsApp Business** (coexistencia) si se requiere algo 100 % oficial → el CRM debe abstraer el proveedor de WhatsApp (ver archivo 05).
