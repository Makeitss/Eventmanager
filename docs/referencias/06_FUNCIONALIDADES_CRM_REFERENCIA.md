# 06 · Lista de funcionalidades de un CRM de WhatsApp (referencia para "como donabastatos")

> ⚠️ **Pendiente de confirmar:** busqué la página que mencionaste como "donabastatos" y **no la encontré** (ni con esa escritura ni con variantes). Esta lista se basa en lo que tienen en común los CRM de WhatsApp conocidos (p. ej. Kommo: bandeja compartida de varios números, embudo de ventas por etapas, agente de IA que responde y califica leads, captura automática de datos del lead). **Si me pasas la URL correcta, la comparo punto por punto y ajusto este archivo y el prompt.**

Marca ✔ lo que ya cubre el Monitor + el plan del prompt, y ⭐ lo que es nuevo y debe construirse.

## Bandeja y conversación
- ✔ Bandeja compartida multi-línea con filtros (mías / todas / esperando / sin leer / frías / mayoristas / llamadas) y búsqueda.
- ⭐ Responder desde el CRM (texto) con estados de entrega (✓ ✓✓ azul opcional).
- ⭐ Adjuntar y enviar imágenes, documentos y notas de voz; ver multimedia recibida.
- ⭐ Respuestas rápidas con atajo `/` y plantillas con variables (`{nombre}`, `{asesor}`, `{producto}`).
- ⭐ Notas internas dentro del chat (no se envían al cliente) y menciones a compañeros.
- ⭐ Asignar / reasignar conversación, traspasar a gerente con nota; "tomar" una conversación.
- ⭐ Marcar como no leído / resuelto / archivar; fijar; silenciar.
- ⭐ Indicadores de "otro asesor está escribiendo / viendo este chat" (evita respuestas duplicadas).
- ⭐ Programar envío de un mensaje.

## Embudo y datos del cliente
- ✔ Etapas del embudo del Monitor (+ Venta cerrada / Perdido) con vista **Kanban** arrastrable ⭐ y vista lista.
- ✔ Ficha del cliente: nombre, teléfono, productos, modelos, ciudad, forma de pago, precios cotizados, mayorista, etiquetas, resumen y siguiente paso.
- ⭐ Campos personalizados, etiquetas propias, valor estimado de la oportunidad, fuente del lead.
- ⭐ Historial de actividad (cambios de etapa, asignaciones, envíos, llamadas).
- ✔ Detección y fusión de duplicados por teléfono (`@c.us`↔`@lid`).
- ⭐ Tareas y recordatorios de seguimiento con fecha/hora y alerta (reemplaza el Excel de seguimiento).

## IA
- ⭐ Borrador de respuesta por conversación con contador de 5 min y envío automático (el requisito central).
- ⭐ "Cómo hablar con este cliente": tono, objeciones probables, qué dato falta pedir, siguiente mejor acción, 2 alternativas.
- ✔ Resumen, temperatura y siguiente paso por conversación (clasificador del Monitor).
- ⭐ Entrenamiento por asesor (como AI Chat Connect): prompt, base de conocimiento, ejemplos, pruebas.
- ⭐ Métricas de la IA: % enviados tal cual / editados / descartados / automáticos, tiempo ahorrado.
- ⭐ Traducción y corrección de ortografía del borrador del asesor (opcional).

## Automatización
- ⭐ Mensaje de bienvenida y de ausencia fuera de horario.
- ⭐ Reglas "si pasa X, hacer Y" (p. ej. cliente sin respuesta 24 h → crear tarea + mensaje de seguimiento sugerido).
- ⭐ Campañas / difusiones a una lista segmentada (con límites y consentimiento; **riesgo alto de baneo en modo `bridge`**: solo con `cloud_api` y plantillas aprobadas).
- ⭐ Reasignación automática (round-robin por línea / horario).

## Monitoreo y gestión (lo que ya existía)
- ✔ Dashboard de KPIs, por línea/asesor, horas pico, temas, etapas, formas de pago, modelos, ciudades.
- ✔ Alertas de clientes esperando, líneas sin datos, llamadas perdidas, SLA.
- ✔ Seguimiento priorizado y Oportunidades de cierre con puntaje.
- ✔ Exportes XLSX/CSV (6) y contactos para Google.
- ⭐ Comparativo diario/semanal por asesor y ranking.
- ⭐ Detección de venta cerrada por comprobantes/facturas; registro de ventas y monto.

## Administración y cumplimiento
- ⭐ Usuarios, roles (admin / supervisor / asesor) y permisos por línea.
- ⭐ Registro de auditoría, 2FA, cierre de sesión remoto.
- ⭐ Habeas Data (Ley 1581 de 2012): autorización, finalidad, retención, acceso/rectificación/supresión, exportar y borrar un contacto.
- ⭐ Copias de seguridad y restauración; modo mantenimiento.
- ⭐ API/Webhooks salientes para integrar con otros sistemas (facturación, Google Sheets).
