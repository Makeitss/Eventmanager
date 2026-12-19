# respondo · CRM ALVAGARA
## Solicitud actual
- [x] Tercera revisión de seguridad: una nota solo se borra o cambia con acceso vigente a la línea; el asesor que el cliente nombra recibe el chat solo si ya atiende esa línea.
- [x] Segunda revisión de seguridad: nadie cambia su organización; seguimientos visibles solo con acceso a la línea; etapa y contador de Respi solo para quien atiende el chat; cada asesor ve solo los nombres de su línea; «Unirme» no delata la actividad de otros.
- [x] Revisión de seguridad: un chat se ve solo con acceso vigente a su línea; traspasos, seguimientos y llamadas ajenas quedan restringidos; la ficha del cliente ya no se edita desde el navegador; el supervisor no envía mensajes; lo investigado por Respi va firmado.
- [ ] Publicar para que estas reglas del servidor lleguen a la aplicación publicada (las de la base ya están activas).
- [x] Limpiar los datos operativos y de prueba, conservando cuentas, roles, ajustes, inventario, entrenamiento, líneas y sus vinculaciones.
- [x] Bandeja del asesor sin encabezado, para que el chat ocupe toda la pantalla.
- [x] Al cerrar la sesión de una línea, sus chats salen de la Bandeja y se conservan en Clientes.
- [x] Botón «Eliminar línea» para el administrador: cierra la sesión y borra la línea en el puente.
- [ ] El servidor del puente debe aceptar `DELETE /lines/:id`; sin eso solo cierra la sesión y conserva el nombre de la línea (el repositorio del puente está en 0.4.0 y no lo incluye).
- [x] Confirmar que existen BRIDGE_URL, BRIDGE_API_KEY y BRIDGE_HMAC_SECRET con los nombres exactos; sus valores permanecen ocultos.
- [x] Solicitar la republicación para cargar los secretos en el servidor publicado, sin cambiar código, puente ni conexión; despliegue programado, pendiente de comprobar en Líneas. Dirección indicada por el propietario: https://wa.132-145-209-138.sslip.io (sin barra final), valor guardado no verificable con el listado de Secrets.
- [x] Diagnosticar el botón «Vincular»: faltaban la dirección y las claves seguras del puente.
- [x] Permitir abrir el diagnóstico de vinculación aunque falte configuración, sin cambiar permisos ni diseño.
- [ ] Comprobar QR y recepción firmada de NICK tras publicar: el propietario confirmó que el puente acepta su clave directamente.
- [x] Pausar Respi en NICK durante la vinculación y las pruebas; el usuario debe escanear el QR desde su celular.
- [ ] Publicar esta limpieza cuando se confirme la sincronización del commit externo 2d4efef, aún no disponible aquí.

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
