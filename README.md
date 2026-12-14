# Respondo · CRM de ALVAGARA

CRM de WhatsApp en español de Colombia. El código de la primera versión está completo; falta publicarlo, encender el puente y probarlo con un WhatsApp real. Los pasos están en `docs/PUESTA_EN_MARCHA.md`.

## Qué hace
- **Bandeja:** recibe y envía texto, con búsqueda, filtros, notas, asignación, etapas y seguimientos. Las fotos, audios y documentos solo se ven como etiqueta.
- **Respi:** redacta respuestas sin inventar y solo da precios del inventario (Groq, con NVIDIA de respaldo). Una persona las envía o, si el contador está encendido, salen al vencer. Se pausa por chat, por línea o para todos.
- **Inventario:** se carga desde Excel, CSV o texto y le muestra al asesor el precio del producto que menciona el cliente.
- **Dashboard y exportes:** tiempos, horas de movimiento, etapas y seis descargas (solo el administrador).
- **Avisos:** clientes esperando y líneas caídas, mientras respondo esté abierto.
- **Datos personales:** autorización, descarga y eliminación por cliente, conservación y registro de actividad.

## Cómo está armado
- `src/routes`: páginas. `src/components/crm`: pantallas. `src/lib/crm`: consultas del navegador, siempre con RLS.
- `src/lib/*.server.ts`: lo que solo corre en el servidor. `src/lib/analysis/rules.ts`: reglas de etapas, tiempos y puntajes.
- `drizzle/migrations`: base de datos; la cambia Lovable.
- El puente de WhatsApp es otro repositorio: `Makeitss/alvagara-whatsapp-bridge`.
- `AGENTS.md`: reglas que no se deben romper. `CHECKLIST_FUNCIONES.md`: estado de cada función.

## Pruebas
`npx vitest run`, `npx tsc --noEmit` y `npm run build`.

Nunca subas al repositorio claves, bases de datos, exportes ni datos reales de clientes.

## Pruebas de permisos

Comprueban contra la base real que un asesor solo ve sus chats. Necesitan una línea real vinculada y una cuenta temporal creada en Equipo con rol Asesor y solo esa línea, que ya haya cambiado su contraseña. Define `CRM_TEST_USERNAME` y `CRM_TEST_PASSWORD` en la terminal (nunca en un archivo del repositorio), ejecuta `npm test` y después desactiva la cuenta. Sin esas variables, las 5 pruebas se omiten.
