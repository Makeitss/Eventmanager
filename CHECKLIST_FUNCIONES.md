# Checklist de funciones · ALVAGARA

Estado del código. Las pruebas automáticas usan datos aislados; la aplicación y la base de producción no incluyen datos ficticios. Falta comprobar la recepción y el envío con un WhatsApp real.

| Código | Función | Estado | Dónde / pendiente |
|---|---|---|---|
| A1 | Lectura en modo **solo lectura** | Adaptado | Cambió por decisión del proyecto: el CRM sí envía, con interruptores por línea y general; nunca marca como leído |
| A2 | Intervalo de lectura | Adaptado | Puente: recibe en tiempo real, sin intervalo |
| A3 | Lectura rápida por evento | Implementado | Puente → wa-ingest |
| A4 | Cursor incremental | Adaptado | Cola en disco del puente |
| A5 | Filtro de mensajes de sistema | Implementado | Puente |
| A6 | Serialización de mensaje | Implementado | Puente; solo texto, los adjuntos se ven como etiqueta |
| A7 | Metadatos del chat | Implementado | ingest.server.ts |
| A8 | Envío por lotes | Implementado | Evento chat_batch |
| A9 | Reintento | Implementado | El puente reintenta hasta que el CRM confirma |
| A10 | Directorio de contactos | Adaptado | El nombre llega con cada chat; no se importa la agenda completa |
| A11 | Relectura tras desconexión (resync) | Implementado | Historial al vincular |
| A12 | Reporte de estado (heartbeat) | Implementado | Evento heartbeat |
| A13 | Autocuración de pestañas | Adaptado | No aplica: el puente reconecta solo |
| A14 | Carga tardía de wa-js | Adaptado | No aplica con el puente |
| A15 | Preconfiguración de wa-js | Adaptado | No aplica con el puente |
| A16 | Pantalla de configuración | Implementado | Líneas: QR, estado y límites |
| A17 | Detección automática de la línea | Implementado | El número se toma al vincular |
| B1 | Endpoints | Adaptado | Funciones del servidor y /api/public/wa-ingest |
| B2 | Seguridad | Implementado | RLS, roles y firma HMAC |
| B3 | Ingesta idempotente | Implementado | ingest.server.ts |
| B4 | `same_chat` | Implementado | Une número y código oculto del mismo chat |
| B5 | `same_message` | Implementado | Único por línea e id de WhatsApp |
| B6 | Normalización de línea | Implementado | bridge.server.ts |
| B7 | Configuración (`config.json`) | Parcial | Configuración: horario, SLA, frías, alertas y conservación. Los catálogos de palabras se cambian en el código |
| B8 | Rango de fechas | Implementado | Dashboard, máximo 31 días |
| B9 | `build_conversations` | Implementado | ingest.server.ts → recompute |
| B10 | `/api/summary` | Implementado | reports.server.ts |
| B11 | `/api/conversations` | Implementado | Bandeja: búsqueda y filtros en la base |
| B12 | `/api/chat` | Implementado | Bandeja |
| B13 | Hilos de fondo | Adaptado | Señales del puente (latido y ai_tick) |
| C1 | Catálogo de **productos** (15) | Implementado | lib/analysis/rules.ts |
| C2 | **Modelos** de iPhone | Implementado | lib/analysis/rules.ts |
| C3 | **Formas de pago** (8) | Implementado | lib/analysis/rules.ts |
| C4 | **Ciudades** (≈ 60) | Implementado | lib/analysis/rules.ts |
| C5 | **Precios cotizados** | Implementado | lib/analysis/rules.ts |
| C6 | **Mayorista** | Implementado | lib/analysis/rules.ts |
| C7 | **Nombre del cliente** | Implementado | lib/analysis/rules.ts |
| C8 | **Mensaje automático** | Implementado | lib/analysis/rules.ts |
| C9 | **Tiempos de respuesta** | Implementado | lib/analysis/rules.ts |
| C10 | **Esperando respuesta** | Implementado | lib/analysis/rules.ts |
| C11 | **Etapas** (prioridad) | Implementado | lib/analysis/rules.ts |
| C12 | **Fría** | Implementado | lib/analysis/rules.ts |
| C13 | **Tema principal** | Implementado | lib/analysis/rules.ts |
| C14 | **Llamadas** | Implementado | Botón Llamar, registro, historial y análisis en Seguimiento → Llamadas (lib/calls.ts). La voz va por WhatsApp o el teléfono; no se graba |
| C15 | **Contadores** | Implementado | lib/analysis/rules.ts |
| C16 | **Resumen automático** | Implementado | lib/analysis/rules.ts |
| C17 | `fmt_secs` / `fmt_cop` | Implementado | lib/analysis/rules.ts |
| D1 | **Clasificador de conversaciones** (`classifier.py`) | Pendiente | La etapa sale de las reglas, no de la IA |
| D2 | **Revisión gradual** (`ia_worker.py`) | Pendiente | Depende de D1 |
| D3 | **Resumidor opcional** (`summarizer.py`) | Pendiente | El resumen sale de las reglas |
| D4 | **Estado de la IA en el dashboard** | Adaptado | Uso de Respi en el Dashboard |
| D5 | Botón **"🤖 Revisar con IA ahora"** por conversación | Pendiente | Depende de D1 |
| E1 | Cliente esperando | Implementado | lib/crm/alerts.ts |
| E2 | Notificación por asesor | Adaptado | Navegador, con respondo abierto; con la página cerrada no avisa |
| E3 | Recordatorios | Implementado | lib/crm/alerts.ts |
| E4 | Línea sin datos | Implementado | Campana y Dashboard |
| E5 | Banda naranja del dashboard | Adaptado | Campana y número en la pestaña del navegador |
| E6 | Ajustes | Implementado | Configuración; cada persona elige navegador, sonido y no molestar |
| E7 | Llamada perdida | Implementado | La llamada perdida cuenta como espera |
| F1 | Encabezado | Implementado | Dashboard |
| F2 | Banda de alertas | Adaptado | Ver E5 |
| F3 | Panel de IA | Adaptado | Ver D4 |
| F4 | **9 KPIs** | Implementado | Dashboard |
| F5 | Tabla **Por línea / asesor** | Implementado | Dashboard |
| F6 | **Glosario** desplegable "¿Qué significa cada columna?" | Implementado | Dashboard |
| F7 | Gráfica **Conversaciones nuevas por hora** | Adaptado | Un color, con filtro por línea |
| F8 | Gráfica **Conversaciones respondidas por hora** | Adaptado | Un color, con filtro por línea |
| F9 | Gráfica **Temas** y **Etapas** | Implementado | Dashboard |
| F10 | Tabla **Conversaciones (N)** | Adaptado | La lista de chats vive en la Bandeja |
| F11 | **Panel de conversación** (lateral) | Parcial | Bandeja; fotos, audios y documentos no se pueden abrir |
| F12 | Detalles | Parcial | Título con contador y formatos de Colombia; los filtros del Dashboard no van en la dirección |
| G1 | **Excel de conversaciones** (`/api/export.xlsx`) | Implementado | Dashboard → Exportar |
| G2 | **Base de clientes** (`exportar_clientes.py`) | Implementado | Dashboard → Exportar |
| G3 | **Conversaciones por línea** (`exportar_conversaciones.py <línea>`) | Implementado | Dashboard → Exportar |
| G4 | **Contactos para Google** (`exportar_contactos_google.py [--todas]`) | Adaptado | Un solo archivo con etiquetas por línea |
| G5 | **Lista de seguimiento** (`exportar_seguimiento.py`) | Implementado | Dashboard → Exportar |
| G6 | **Oportunidades de cierre** (`exportar_oportunidades.py`) | Implementado | Dashboard → Exportar |
| H1 | `instalar.bat` / `iniciar_monitor.bat` (venv, `pip install fastapi uvicorn openpyxl`, abrir navegador). | Adaptado | Docker del puente; todavía sin desplegar |
| H2 | `arranque_automatico.ps1` + `instalar_arranque.ps1`: al iniciar sesión espera 45 s, inicia el servidor si no responde, espera hasta 6 min el reporte de cada línea (`/api/estado_lineas`), y a las líneas sin pestaña les abre `web.whatsapp.com` en el perfil de Chrome cuyo nombre contiene el número. Registro en `arranque.log`. Modo `-Prueba`. | Adaptado | El puente reconecta las líneas al encender |
| H3 | Recomendaciones: PC sin suspensión, horario activo de Windows Update, "Mantener siempre activos estos sitios". | Adaptado | No aplica en un servidor |
| H4 | `.gitignore`: nunca versionar `datos/`, `*.db`, `*.xlsx`, `*.csv`, `config.json`. | Implementado | .gitignore |
| J1 | "Nunca enviar mensajes ni marcar como leído" | Adaptado | Envía solo con permiso; nunca marca como leído |
| J2 | "No cambiar ajustes de la cuenta de WhatsApp" | Implementado | El puente no cambia la cuenta |
| J3 | "Servidor solo en 127.0.0.1, sin CORS" | Adaptado | RLS, roles y HMAC |
| J4 | "No enviar datos a servicios externos; la IA solo local (Ollama)" | Adaptado | Decisión del dueño: Groq y NVIDIA, con datos personales ocultos |
| J5 | "Datos personales: no imprimir conversaciones en logs, no versionar datos" | Implementado | Sin contenido en registros; auditoría y derechos del cliente |
| K1 | Detección de venta cerrada | Parcial | La etapa se marca a mano |
| K2 | Comparativo diario y semanal | Pendiente | Fuera de la primera versión |
| K3 | API oficial de WhatsApp | Pendiente | Fuera de la primera versión |

## Verificación
- Pruebas automáticas, tipos y compilación correctos. Las 5 pruebas de permisos contra la base real están sin ejecutar.
- Las pruebas aisladas cubren recepción, envío, borradores, contador, exportes, borrado de datos y permisos por rol.
- Sin probar: un celular real, el puente en un servidor y correos de recuperación.
