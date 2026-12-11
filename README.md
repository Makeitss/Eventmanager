# ALVAGARA CRM

CRM de WhatsApp en español de Colombia. **Fundación inicial; no listo para producción.**

## Qué funciona
- Bandeja con conversaciones, búsqueda, filtros y ficha de cliente, con vistas para computador y celular.
- Registro, inicio y cierre de sesión por correo, confirmación obligatoria y página pública de recuperación de contraseña.
- Primer usuario con correo verificado: administrador. Los siguientes usuarios requieren invitación (gestión de invitaciones todavía pendiente).
- 31 tablas de Lovable Cloud con permisos explícitos y RLS. Roles separados de perfiles y acceso por organización/línea.
- Notas internas guardadas en Cloud y leídas después de recargar.
- 40 conversaciones ficticias y tres líneas desconectadas, con envíos desactivados.
- Vistas iniciales Pipeline, Dashboard, Seguimiento, Oportunidades, Clientes, Líneas, Entrenamiento y Configuración.

## Adaptaciones
El proyecto utiliza TanStack Start y su enrutador nativo en lugar de React Router. La lógica interna del servidor debe implementarse con funciones de TanStack Start y los eventos externos con páginas API públicas firmadas, en lugar de funciones Edge de Deno. El puente de WhatsApp debe seguir siendo un servicio independiente, con su propia persistencia y despliegue.

No se ha modificado la lógica del analizador: el original permanece en `docs/referencias/04_REGLAS_ANALISIS.ts`; su integración está pendiente de la Fase 2. Las etapas, puntajes y tiempos de la demostración son datos ficticios, no resultados del motor.

## Arquitectura inicial
- `src/routes`: páginas con metadatos propios.
- `src/components/crm`: navegación compartida, bandeja y vistas iniciales.
- `src/lib/crm`: acceso, consultas y datos ficticios explícitos.
- `drizzle/migrations`: esquema aplicado mediante Lovable Database.
- `docs/referencias`: requisitos originales y motor de análisis, como fuente de verdad.
- `CHECKLIST_FUNCIONES.md`: inventario completo y estado real.
- `roadmap.md`: ocho fases de construcción.

## Datos y seguridad
Sin iniciar sesión se muestran datos locales ficticios. Con sesión y perfil autorizado, los datos se leen desde Cloud con RLS; nunca se sustituye una consulta privada fallida por datos ficticios. No hay mensajes reales ni archivos SQLite de clientes en el repositorio. Las referencias de claves de IA no son consultables desde el navegador. El envío y la IA permanecen desactivados.

## Pruebas
`bunx vitest run --maxWorkers=2` ejecuta las pruebas locales. `src/test/crm-rls.test.ts` requiere una cuenta temporal verificada con rol asesor, miembro únicamente de la línea ficticia Daniel, y las variables `CRM_TEST_ACCESS_TOKEN`, `CRM_TEST_USER_ID`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. No guardar tokens en el repositorio. Las pruebas de RLS se omiten cuando no hay sesión de prueba.

## Pendiente de la Fase 1
Gestión e invitación de los tres asesores, asistente de configuración inicial, PWA, tema oscuro, autenticación de dos factores y cierre remoto de sesiones. La recepción de correos de registro/recuperación requiere comprobación con un usuario real.

## Fases 2–8
Puente, QR, ingesta firmada y resync; integración del analizador; monitoreo y alertas completos; envío manual seguro; IA con borradores, temporizador de 300 segundos y despacho atómico; entrenamiento basado en AI Chat Connect; gestión comercial, tareas y seis exportes; privacidad, auditoría, salud, pruebas completas y despliegue.

## Historial existente
No subir `monitor.db` ni datos personales reales a Lovable o al repositorio. El historial se importará mediante un script local firmado contra el CRM, todavía pendiente. No se han migrado usuarios o registros reales. Si existen usuarios en otra aplicación, deberán importarse sus identidades y perfiles sin contraseñas; verificarán su correo y elegirán una contraseña nueva.

## Publicación
La aplicación aún no está publicada. Publicar este código no despliega el puente ni habilita WhatsApp. El puente y la migración de datos tienen pasos independientes pendientes.
