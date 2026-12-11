# 05 · Cómo se conecta WhatsApp al CRM (arquitectura, puente y contratos)

## 1. Por qué hace falta un "puente" aparte

Lovable (React + Lovable Cloud/Supabase) corre el frontend y **funciones Edge sin estado y de corta vida**. Una sesión de WhatsApp necesita un **proceso que se quede siempre prendido** (socket abierto, credenciales de sesión, reconexión). Por eso, igual que en tu proyecto anterior del bot (panel en Lovable + carpeta `whatsapp-bridge/` con Baileys), el sistema se divide en dos:

```
 ┌────────────────────┐   HTTPS + firma HMAC    ┌──────────────────────────┐
 │  PUENTE WhatsApp   │ ───── eventos ────────► │  Lovable Cloud           │
 │  (Node, 24/7)      │                         │  Edge Functions + BD     │
 │  1 sesión por línea│ ◄──── órdenes de envío ─│  (wa-ingest, wa-send, …) │
 │  VPS / Railway/Fly │                         │            ▲             │
 └────────┬───────────┘                         └────────────┼─────────────┘
          │ WebSocket multi-dispositivo                      │ Realtime
          ▼                                                  ▼
    WhatsApp (3 líneas)                          Frontend React (asesores, gerente)
```

El puente debe correr en un servidor que no se apague (VPS pequeño, Railway, Fly.io, Render con disco persistente). **No** en el PC de la oficina.

## 2. Tres formas de conectar una línea (`whatsapp_lines.mode`)

| Modo | Qué es | Puede enviar | Riesgo / nota |
|---|---|---|---|
| `bridge` (**recomendado para arrancar**) | Puente Node con **Baileys** (WhatsApp Web multi-dispositivo). Se vincula escaneando un QR, igual que "AI Chat Connect". | Sí | No oficial: Meta puede restringir números con comportamiento de bot. Mitigaciones obligatorias abajo (§5). |
| `cloud_api` | **WhatsApp Business Platform (API oficial / Cloud API)**; si el número ya usa la app de WhatsApp Business, existe el esquema de **coexistencia**. | Sí | Oficial y estable, pero: plantillas aprobadas para escribir fuera de la ventana de 24 h, cobro por conversación/mensaje, y un número en la API pierde algunas funciones de la app. Es el destino a largo plazo (el propio Monitor lo anota como idea pendiente). |
| `monitor_extension` | La **extensión Chrome del Monitor** (solo lectura) enviando a `wa-ingest` en vez de a `127.0.0.1`. | **No** | Útil para conservar el historial/monitoreo de una línea sin tocarla. Requiere cambiar `host_permissions` y `server` de la extensión al dominio del CRM, y aceptar que los datos salen del PC (ver J3/J4 del inventario). |

**Requisito de diseño:** un `WhatsAppProvider` abstracto (interfaz) con `connect()`, `getQR()`, `send()`, `onEvent()`, `logout()`, para poder cambiar de `bridge` a `cloud_api` por línea sin tocar el resto del CRM.

## 3. Contrato puente → CRM (`POST {SUPABASE_URL}/functions/v1/wa-ingest`)

Cabeceras: `X-Line: <10 dígitos>`, `X-Timestamp: <epoch s>` (rechazar si difiere > 5 min = anti-replay), `X-Signature: sha256=<HMAC-SHA256(secreto_compartido, timestamp + "." + cuerpo_crudo)>`. Sin firma válida → 401. El secreto vive en secretos del servidor (nunca en el repositorio ni en el navegador).

Cuerpo: `{ "event": "...", "line": "3112519377", ... }`

| `event` | Payload | Qué hace el CRM |
|---|---|---|
| `chat_batch` | **Idéntico al `/api/ingest` del Monitor**: `{line_detected, advisor, collected_at, partial, total_chats, unread_chats, took_ms, chats:[{chat_id, phone, saved_name, push_name, title, is_business_contact, unread_count, archived, pinned, labels[], last_t, messages:[{id,t,from_me,type,body,duration,ack,forwarded,call}]}]}` | Upsert idempotente (reglas B3–B5 del inventario), recalcula análisis de las conversaciones tocadas, registra `sync_log` si `partial=false`. Así la extensión del Monitor y el puente comparten el mismo endpoint. |
| `message_upsert` | `{chat_id, phone, push_name, message:{…igual que arriba…}, contact:{…}}` | Inserta en tiempo real, actualiza conversación, **dispara `ai-suggest`** si el mensaje es del cliente y `ai_mode≠off`. |
| `message_ack` | `{wa_message_id, ack}` | Actualiza ticks (1 enviado, 2 entregado, 3 leído); cierra `outbound_queue`. |
| `connection_update` | `{state: "qr"\|"connecting"\|"open"\|"close"\|"logged_out"\|"banned", qr?, reason?, wa_version?}` | Actualiza `whatsapp_lines.status`/`last_qr`; si `logged_out`/`banned` crea `alert_events` crítica. |
| `directory` | `{entries:[{chat_id,phone,saved_name,push_name,title,is_business_contact,archived,labels[],last_t}], done, total}` | Upsert en `directory_entries` (lotes de 200, cada 12 h). |
| `heartbeat` | `{bridge_version, wa_version, uptime_s, queue_len, tabs?}` | Actualiza `last_heartbeat_at` y `heartbeat`. Sin datos de clientes. |
| `call` | `{chat_id, from_me, outcome, duration, video, t}` | Inserta mensaje `call_log` (con `extra`). |

Reglas de ingesta que deben conservarse (inventario B3–B6, A11): no borrar; no pisar con vacío; unir `@c.us`↔`@lid` por teléfono; reconocer el mismo mensaje por clave+remitente+hora; normalizar la línea (quitar `57`); ventana de **resync** de 24 h si hubo > 2 h sin lecturas.

## 4. Contrato CRM → puente (envío)

El puente expone (solo accesible con el mismo HMAC o una API key en `Authorization: Bearer`):

- `POST /lines/:line/send` `{ to: "57311…@s.whatsapp.net" | chat_id, text, client_msg_id, typing_ms? }` → `{ ok, wa_message_id }`. **Idempotente por `client_msg_id`**.
- `GET  /lines/:line/qr` → `{ qr, expires_in }` (el frontend lo muestra y refresca; el QR nuevo también llega por `connection_update`).
- `POST /lines/:line/connect` · `POST /lines/:line/logout` · `GET /lines/:line/status` · `GET /health`.

Edge Functions del CRM:

| Función | Responsabilidad |
|---|---|
| `wa-ingest` | Recibe eventos del puente (§3), valida firma, aplica reglas de ingesta, recalcula análisis (`analyzer.ts`), emite alertas. |
| `wa-send` | Toma de `outbound_queue` (o se invoca directo al pulsar "Enviar"): verifica interruptores (kill switch global/por línea, `do_not_contact`, tope por hora), registra el mensaje saliente (`source`), llama al puente, reintenta con backoff (3 intentos), marca `failed` con motivo. |
| `ai-suggest` | Genera el borrador (ver archivo 01, módulo "Copiloto"). Se dispara tras un mensaje del cliente con **debounce de 15–20 s** (por si manda varios seguidos) y descarta borradores previos de esa conversación. |
| `draft-dispatcher` | **Programada cada minuto (y con un chequeo extra cada 15 s)**: toma borradores `pending` con `scheduled_send_at ≤ now()` usando `FOR UPDATE SKIP LOCKED`, valida guardarraíles y los manda a `wa-send` con `source='ai_auto_sent'`. Debe ser **atómica e idempotente** (un borrador nunca se envía dos veces). |
| `recompute-conversations` | Cron cada minuto: recalcula `waiting`, `cold`, `waiting_sec` (cambian con el reloj aunque no lleguen mensajes), genera/resuelve `alert_events`. |
| `ai-classify` | Revisión gradual con IA (cola `ai_review_queue`, "Revisar con IA ahora"). |
| `export-*` | Los 6 exportes (XLSX/CSV) — se generan en la función y se entregan por URL firmada de Storage. |

## 5. Guardarraíles obligatorios del envío (aplican al manual, al borrador y al automático)

1. **Interruptores:** `org_settings.global_send_kill_switch`, `whatsapp_lines.send_enabled`, `ai_training_profiles.auto_send_enabled`, `conversations.ai_mode` y `ai_paused_until`. Cualquiera en "apagado" detiene el envío automático (y el kill switch global también el manual).
2. **Tope por hora y por línea** (`send_rate_per_hour`) y separación mínima entre mensajes (p. ej. 2–6 s aleatorios) para no parecer un bot.
3. **Indicador "escribiendo…"** proporcional a la longitud antes de enviar (si `typing_delay`).
4. **Un solo borrador vivo por conversación** (índice único). Si el cliente escribe de nuevo antes de que venza el contador → el borrador queda `stale` y se genera uno nuevo con el contexto actualizado.
5. **Banderas de la IA que impiden el auto-envío** (el borrador queda esperando a una persona y se crea alerta `ai_needs_human`): cliente molesto o reclamo, devolución/garantía, datos de pago o documentos sensibles, petición de hablar con un humano/gerente, precio o disponibilidad que **no esté en la base de conocimiento**, tema legal, cualquier cosa fuera del entrenamiento. Configurable por asesor.
6. **Opcional** `auto_send_business_hours_only`: fuera de horario el borrador espera hasta que abra el negocio (o se envía un mensaje de ausencia predefinido).
7. **`do_not_contact` / consentimiento revocado**: bloquea todo envío saliente.
8. **Registro de auditoría** de cada envío: quién/qué lo originó, texto original de la IA vs texto final, hora, contador restante.
9. **Marcar como leído:** por defecto **no** se envían confirmaciones de lectura (como el Monitor original). Opción `send_read_receipts`.
10. **Aviso de baneo:** si el puente detecta `banned`/`logged_out`, se pausa todo el envío de esa línea y se alerta al admin.

## 6. Despliegue del puente (lo que Lovable debe generar en la carpeta `whatsapp-bridge/`)

- Node 20 + TypeScript + `@whiskeysockets/baileys` + `express` + `pino` (logs **sin PII**).
- `Dockerfile` y `docker-compose.yml` con volumen persistente `/data/sessions/<línea>` (las credenciales de sesión **cifradas en reposo**), `restart: always`, healthcheck en `/health`.
- Variables: `CRM_BASE_URL`, `BRIDGE_SHARED_SECRET`, `BRIDGE_API_KEY`, `LINES=3112519377,3112057873,3112139319`, `SESSION_ENCRYPTION_KEY`.
- Al arrancar: reabre todas las sesiones guardadas (equivale a `arranque_automatico.ps1`), publica `heartbeat` cada minuto, `connection_update` en cada cambio, y reconexión con backoff exponencial.
- Tras reconectar: pide historial reciente y lo envía como `chat_batch` (resync).
- README con pasos para desplegar en Railway/Fly/VPS y cómo vincular cada línea desde la pantalla "Líneas" del CRM (QR).

## 7. Migración del historial del Monitor

El Monitor guarda todo en `backend/datos/monitor.db` (SQLite). Debe existir un script único `scripts/migrar_monitor_a_crm.py` que lea `chats`, `messages`, `directory`, `syncs` y los envíe a `wa-ingest` como `chat_batch`/`directory` con `source='import_monitor'` en lotes de 200 chats, conservando `ai_summary` y `ai_summary_t`. (El archivo `monitor.db` contiene datos personales: **no se sube a Lovable ni a GitHub**; se ejecuta localmente contra el CRM ya desplegado.)
