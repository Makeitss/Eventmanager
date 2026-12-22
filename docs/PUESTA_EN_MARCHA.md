# Puesta en marcha de Respondo

Pasos para llevar a producción lo que está en este repositorio. **El orden importa.** Nunca pegues claves en el chat de Lovable ni en un archivo del repositorio.

## 1. Preparar la base (antes de publicar)

Pega en Lovable:

```text
Crea una migración con exactamente este SQL, sin cambiar nada más:

CREATE OR REPLACE FUNCTION public.current_org() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT org_id FROM profiles WHERE id=auth.uid() AND active AND coalesce((auth.jwt()->'app_metadata'->>'must_change_password')::boolean,false)=false $$;
CREATE OR REPLACE FUNCTION public.is_manager() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.current_org() IS NOT NULL AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role IN ('admin','supervisor')) $$;
GRANT SELECT, INSERT ON public.access_requests TO service_role;
GRANT USAGE ON SEQUENCE public.audit_log_id_seq TO service_role;
GRANT USAGE ON SEQUENCE public.stage_history_id_seq TO service_role;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations, public.messages, public.ai_drafts;
```

## 2. Subir el código y publicar

Al subir a `main`, Lovable recibe el código solo. Después pega:

```text
El código nuevo ya llegó desde GitHub a la rama main. Úsalo tal como está: no lo reescribas ni cambies el diseño. Revisa que compile, dime si hay algún error antes de corregirlo, y publica la aplicación.
```

## 3. Cerrar la entrada directa de "Unirme" (después de publicar)

```text
Crea una migración con exactamente este SQL, sin cambiar nada más:

DROP POLICY "anyone can request access" ON public.access_requests;
REVOKE INSERT ON public.access_requests FROM anon, authenticated;
```

## 4. Equipo

1. En **Líneas**, agrega una línea real y asígnala a un asesor. En **Equipo**, comprueba que la cuenta solo tenga esa línea.
2. Ejecuta las pruebas de permisos (ver README) con una cuenta temporal y desactívala al terminar.
3. Restablece la contraseña de cada asesor para que cree la suya.
4. Cuando llegue un chat real, mueve su etapa en **Pipeline** y comprueba en su ficha (pestaña Actividad) que el cambio quedó en el historial.
5. En un chat real autorizado, pulsa **Llamar**, registra el resultado y comprueba que aparece en **Seguimiento → Llamadas**. Cada asesor debe tener en su navegador el WhatsApp de su propia línea: la llamada sale del número que esté abierto ahí.

### Conectar la IA y cargar el inventario

1. Crea claves nuevas en las consolas de Groq y NVIDIA. No uses las que se hayan compartido por chat.
2. En **Entrenamiento IA → General → Conexión con la IA**, pega cada una. Se comprueban y se guardan cifradas. Si una IA falla, responde la otra.
3. En **Comportamiento**, pulsa **Empezar con una plantilla**, ajústala y guarda. Agrega políticas (garantía, envíos, pagos, horario) en **Base de conocimiento**: lo que no esté escrito, Respi no lo contesta.
4. En **Inventario**, sube el Excel (.xlsx), un CSV o un texto. Revisa la vista previa y guarda. Las columnas de costo se descartan.
5. Pruébala en el **Probador**.
6. Deja **Contador de respuesta** apagado hasta haber leído varios días de borradores. Al encenderlo, Respi envía su borrador si nadie responde a tiempo.

Las claves se cifran con `SUPABASE_SERVICE_ROLE_KEY`: si esa clave cambia, hay que volver a escribirlas. El plan gratuito de Groq permite 100 solicitudes al día por modelo y cada borrador usa dos. La API gratuita de NVIDIA está pensada para pruebas: confirma sus condiciones antes de usarla con clientes reales. Los mensajes se envían a esos proveedores: tenlo en cuenta en la política de datos (Ley 1581).

Para frenar a Respi en una sola línea, apaga su interruptor en **Líneas**. El equipo puede seguir enviando.

Los borradores automáticos y el contador necesitan el puente versión 0.4.0 o posterior. El envío inmediato y la creación de líneas desde el CRM necesitan la 0.5.0. Los clientes que WhatsApp identifica con un código oculto (@lid) solo reciben bien los mensajes desde la 0.5.1.

## 5. Encender el puente de WhatsApp

El puente (`Makeitss/alvagara-whatsapp-bridge`) debe correr en un servidor que no se apague, **con una sola copia** y un volumen permanente en `/data`.

1. Crea dos claves distintas. En PowerShell, ejecuta esto dos veces:

   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') })
   ```

2. Configura estas variables en el servidor del puente:

   | Variable | Valor |
   |---|---|
   | `CRM_BASE_URL` | Dirección pública del CRM, con `https://` |
   | `BRIDGE_API_KEY` | Primera clave |
   | `BRIDGE_HMAC_SECRET` | Segunda clave |
   | `LINES` | Vacío: las líneas se crean desde el CRM |

3. En Lovable, abre **Secrets** y crea `BRIDGE_URL` (dirección `https://` del puente), `BRIDGE_API_KEY` y `BRIDGE_HMAC_SECRET` con los mismos valores.

## 6. Vincular primero una línea que no sea crítica

Baileys no es oficial y WhatsApp puede restringir el número. En **Líneas → Agregar línea**, registra el número real que usarás para la prueba y elige su asesor. El CRM la crea también en el servidor del puente. Si el puente no respondía en ese momento, la tarjeta muestra **Crear en el puente**.

En **Líneas → Vincular → Regenerar QR**, escanea el código desde el celular de prueba. Escríbele desde otro teléfono y recarga la Bandeja: el mensaje debe aparecer.

### Probar el envío

Los envíos de cada línea empiezan apagados. Con un teléfono tuyo como «cliente»:

1. En **Líneas → Prueba**, pon un máximo por hora bajo (por ejemplo, 10) y activa los envíos.
2. Responde desde la Bandeja. El mensaje debe pasar de reloj a «enviado» y «entregado».
3. En **Configuración → Seguridad de los envíos**, pausa todo y comprueba que el botón Enviar se bloquea.

El puente tiene su propio tope, `MAX_SENDS_PER_HOUR` (40 si no lo cambias). Siempre manda el menor de los dos.

## 7. Pasar a las líneas reales

La base y el CRM ya no incluyen conversaciones ni líneas ficticias. Agrega cada línea real desde **Líneas → Agregar línea** y vincula una línea a la vez; no hace falta tocar el servidor. Cada tarjeta muestra su «Código en el puente» y avisa si el servidor no la tiene.

### Respi atiende sola (opcional)

1. En **Equipo**, crea la cuenta de Respi y asígnale su línea. En **Líneas**, crea y vincula esa línea con los envíos activados.
2. En **Entrenamiento IA → General**, abre «Respi atiende sola», elige la cuenta de Respi, marca las líneas que atiende y, en cada una, el asesor que recibe sus chats. Guarda y enciéndelo. Respi y ese asesor quedan como miembros de la línea, y los chats sin dueño de esa línea pasan a Respi. En «Quién recibe cada tipo de caso» elige el supervisor, el servicio técnico y la gerente comercial (si no, esos casos van al asesor de la línea). Cuando Respi pasa un chat, deja en Notas un resumen «Traspaso de Respi» y un seguimiento de 5 minutos (urgente) o 15 (normal).
   - Opcional: en cada línea, una **clave de Groq** propia para repartir las consultas. Si no tiene, usa la de la cuenta de Respi o la general.
   - En la Bandeja, el asesor ve lo que atiende Respi en la pestaña **Respi**, y lo que Respi le pasó en **Mías**.
3. Copia los textos de [ENTRENAMIENTO_RESPI.md](ENTRENAMIENTO_RESPI.md) y pruébalos en el probador de la pestaña de Respi.
4. Sube el límite de envíos por hora: en **Líneas**, el «Máximo por hora» de la línea de Respi, y en el servidor del puente `MAX_SENDS_PER_HOUR` (viene en 40). Cada respuesta y cada aviso de traspaso cuentan.
5. Respi atiende sola solo mientras el puente está en línea: el pulso del puente es su reloj.

## 8. Ajustes del día a día

1. En **Configuración**, pon el horario real (viene de lunes a viernes, de 9 a. m. a 6 p. m.). Los tiempos de espera, los avisos y el contador «solo en horario laboral» dependen de él.
2. Cada persona abre la campana y activa «Avisar aunque esté en otra pestaña». Los avisos solo funcionan con respondo abierto.
3. Publica tu política de tratamiento de datos y pide la autorización a tus clientes (Ley 1581). El texto debe revisarlo un abogado. En la ficha de cada cliente se registra la autorización y se descargan o eliminan sus datos.
4. Si eliminas a un cliente, bórralo también del celular: si la línea se vuelve a vincular, WhatsApp puede enviar otra vez ese historial.

### Monitoreo

1. En **Configuración → Monitoreo**, escribe los números de tus propias líneas, asesores y proveedores. Dejan de contar como clientes, sin borrar nada.
2. En **Anuncios de origen**, copia el mensaje exacto de cada anuncio de WhatsApp que tengas activo. El Dashboard muestra por semana qué anuncio trae clientes que cotizan y compran.
3. **Revisar los chats con IA** viene apagado porque gasta cupo de tu clave. Encendido, trabaja solo fuera del horario laboral. Apagado, puedes pedirlo en cada chat con **Revisar con IA**.
4. Los chats que ya estaban se recalculan solos con las reglas nuevas, unos diez por minuto y por línea. Hasta que terminen, los totales de mayoristas, ventas y anuncios pueden cambiar.
5. Para llevar los resultados a otra herramienta, exporta **Resultados por anuncio (solo cifras)**: no trae datos de clientes.

### Anuncios

La sección **Anuncios** (solo administradores) revisa un video o una imagen antes de publicarlo en Meta. Viene de Andromeda Optimizer.

1. **Crea la tabla del historial.** Sin ella se puede analizar, pero no se guarda nada. Pega en Lovable:

```text
Crea una migración con exactamente este SQL, sin cambiar nada más, y actualiza los tipos generados:

CREATE TABLE public.ad_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  filename text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('video', 'imagen')),
  duration numeric NOT NULL DEFAULT 0,
  form jsonb NOT NULL,
  score numeric(4,1) NOT NULL CHECK (score BETWEEN 0 AND 100),
  is_partial boolean NOT NULL DEFAULT false,
  thumb text,
  report jsonb NOT NULL,
  summary jsonb NOT NULL,
  periods jsonb NOT NULL DEFAULT '[]'::jsonb,
  whatsapp_ad text
);
CREATE INDEX ad_reviews_org_created_idx ON public.ad_reviews (org_id, created_at DESC);
CREATE INDEX ad_reviews_created_by_idx ON public.ad_reviews (created_by);
ALTER TABLE public.ad_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ad_reviews FROM anon, authenticated;
GRANT SELECT ON public.ad_reviews TO authenticated;
GRANT ALL ON public.ad_reviews TO service_role;
CREATE POLICY "ad_reviews_admin_read" ON public.ad_reviews FOR SELECT TO authenticated
  USING (org_id = (SELECT public.current_org()) AND (SELECT public.has_role((SELECT auth.uid()), 'admin')));
```

2. **Conecta Gemini.** Crea una clave en aistudio.google.com/apikey y pégala al final de la página Anuncios, nunca en Lovable. Con la clave gratuita, Google puede usar lo que recibe para mejorar sus productos.
3. **Prueba** con un anuncio ya publicado. Videos MP4 (H.264), MOV o WebM; los AVI no se abren en el navegador.
4. Cada semana, copia los resultados del Administrador de anuncios en el informe. Con ocho anuncios medidos aparece qué funciona en tu cuenta.

## Si algo falla

| Señal | Causa probable |
|---|---|
| Líneas dice «Puente sin configurar» | Faltan los Secrets del paso 5.3 |
| Líneas dice «El puente no responde» | El servidor está apagado o `BRIDGE_URL` está mal |
| «Ninguna IA pudo responder ahora» | Las dos llegaron a su límite o están caídas: espera o cambia de plan |
| No aparecen borradores solos | El puente es anterior a 0.4.0, la línea está desconectada o Respi está en pausa en ese chat o en esa línea |
| «Las claves de IA guardadas ya no se pueden leer» | Cambió la clave de servicio: escríbelas otra vez |
| El puente registra `status 401` | `BRIDGE_HMAC_SECRET` no es igual en los dos lados |
| El puente registra `status 404` | La línea no existe en el CRM, o `CRM_BASE_URL` está mal |
| Una línea dice «El servidor del puente todavía no tiene esta línea» | Toca **Crear en el puente**. Si dice «versión anterior», actualiza el puente a la 0.5.0 |
| Al eliminar una línea dice «versión anterior» | La sesión de WhatsApp sí se cerró, pero el puente no acepta `DELETE /lines/:id`: actualízalo para que también borre la línea |
| El envío tarda unos segundos | El puente es anterior a 0.5.0 y simula «escribiendo…» en cada mensaje |
| Un mensaje queda «No enviado» o dice «El puente no confirmó el envío», sobre todo a clientes nuevos | El puente es anterior a 0.5.1 y envía al número del cliente en vez de a su código oculto: actualízalo. Si sigue, revisa `sudo docker logs --tail 50 alvagara-bridge-1` |
| Líneas dice «rechaza la clave» | `BRIDGE_API_KEY` no es igual en Lovable y en el servidor |
| Los mensajes tardan unos 15 segundos en aparecer | Falta la última línea del paso 1 (tiempo real) o se cortó la conexión |
| Un mensaje queda en «Enviando» | El puente no contestó. Se resuelve solo en unos minutos: «enviado» o «No enviado». No lo repitas antes |

En los fallos del puente, los mensajes recibidos esperan en la cola del puente y entran cuando se corrige.
