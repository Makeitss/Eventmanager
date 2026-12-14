# respondo · CRM ALVAGARA
## Solicitud actual
- [ ] Retirar el modo demostración y todas las conversaciones, clientes, mensajes y líneas ficticias.
- [ ] Conservar cuentas, roles, organización, ajustes, inventario y entrenamiento real de Respi.
- [ ] Permitir registrar líneas reales y comprobar el CRM vacío con los permisos intactos.
- [ ] Publicar solo después de verificar esta limpieza; la sincronización del commit externo 2d4efef sigue sin confirmarse aquí.

## Desarrollo del CRM
- [x] Identidad reforzada: logo protagonista, lenguaje de conversaciones y marca coherente en páginas públicas, acceso y CRM.
- [x] Identidad visual Respondo: logos y Respi, página pública, tema claro/oscuro y presentación del CRM, sin cambiar funciones.
- [x] Fundación inicial: diseño, navegación, acceso por correo, perfiles, roles, 31 tablas, RLS probado y 40 conversaciones ficticias.
- [x] Cuentas, roles, líneas por persona, cambio obligatorio de contraseña y «Ver como».
- [x] Recepción y envío por el puente, análisis por reglas, Pipeline, Seguimiento, Oportunidades y Clientes.
- [x] Respi con respaldo entre IA, inventario y contador de respuesta.
- [x] Dashboard, avisos, exportes, datos personales y registro de actividad.
- [x] Pipeline con pronóstico, tasa de cierre, próximo paso y ventas detenidas; llamadas: hacerlas, registrarlas y analizarlas.
- [x] Clientes en tarjetas: quién atendió a cada uno, ficha editable por páginas y con descarga de toda la base.
- [x] Respi da precios exactos del inventario; si no está, propone qué decir sin inventar la cifra.
- [x] Análisis para el administrador: cifras en vivo del equipo y una IA que las explica.
- [x] Respi siempre le propone al asesor qué decir y cómo; consejos a pedido, investigación de fichas técnicas en internet con su fuente, avisos que se quitan y panel del cliente ocultable.
- [ ] Publicar: base, código, puente y línea de prueba (`docs/PUESTA_EN_MARCHA.md`).
- [ ] Ejecutar las 5 pruebas de permisos contra la base real.
- [ ] Después: adjuntos, avisos con la página cerrada, clasificación con IA, pedidos y garantías, doble factor.

## Dependencias externas
- Para líneas reales: despliegue del puente 24/7 y vinculación desde los celulares.
- Para usuarios reales: correos e invitaciones, recepción y confirmación de mensajes de acceso.
- Historial real: importador local, sin subir monitor.db.
