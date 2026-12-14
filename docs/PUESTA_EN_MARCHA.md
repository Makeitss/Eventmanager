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

1. En **Equipo**, crea un asesor temporal con la línea «Daniel · Ejemplo». Entra con él y comprueba que solo ve esos chats.
2. Ejecuta las pruebas de permisos (ver README) y desactiva esa cuenta.
3. Restablece la contraseña de cada asesor para que cree la suya.
4. En **Pipeline**, mueve un chat de ejemplo y comprueba en su ficha (pestaña Actividad) que el cambio quedó en el historial.
5. En un chat de ejemplo, pulsa **Llamar**, registra una llamada sin hacerla y comprueba que aparece en **Seguimiento → Llamadas**. Cada asesor debe tener en su navegador el WhatsApp de su propia línea: la llamada sale del número que esté abierto ahí.

### Conectar la IA y cargar el inventario

1. Crea claves nuevas en las consolas de Groq y NVIDIA. No uses las que se hayan compartido por chat.
2. En **Entrenamiento IA → General → Conexión con la IA**, pega cada una. Se comprueban y se guardan cifradas. Si una IA falla, responde la otra.
3. En **Comportamiento**, pulsa **Empezar con una plantilla**, ajústala y guarda. Agrega políticas (garantía, envíos, pagos, horario) en **Base de conocimiento**: lo que no esté escrito, Respi no lo contesta.
4. En **Inventario**, sube el Excel (.xlsx), un CSV o un texto. Revisa la vista previa y guarda. Las columnas de costo se descartan.
5. Pruébala en el **Probador**.
6. Deja **Contador de respuesta** apagado hasta haber leído varios días de borradores. Al encenderlo, Respi envía su borrador si nadie responde a tiempo.

Las claves se cifran con `SUPABASE_SERVICE_ROLE_KEY`: si esa clave cambia, hay que volver a escribirlas. El plan gratuito de Groq permite 100 solicitudes al día por modelo y cada borrador usa dos. La API gratuita de NVIDIA está pensada para pruebas: confirma sus condiciones antes de usarla con clientes reales. Los mensajes se envían a esos proveedores: tenlo en cuenta en la política de datos (Ley 1581).

Para frenar a Respi en una sola línea, apaga su interruptor en **Líneas**. El equipo puede seguir enviando.

Los borradores automáticos y el contador necesitan el puente versión 0.4.0 o posterior.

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
   | `LINES` | `prueba:Prueba` |

3. En Lovable, abre **Secrets** y crea `BRIDGE_URL` (dirección `https://` del puente), `BRIDGE_API_KEY` y `BRIDGE_HMAC_SECRET` con los mismos valores.

## 6. Vincular primero una línea que no sea crítica

Baileys no es oficial y WhatsApp puede restringir el número. Crea una línea de prueba:

```text
Crea una migración con exactamente este SQL, sin cambiar nada más:

INSERT INTO public.whatsapp_lines(org_id,phone,display_name,status,send_enabled) VALUES('00000000-0000-4000-8000-000000000001','3000000009','Prueba','offline',false);
```

En **Líneas → Prueba → Vincular → Regenerar QR**, escanea el código desde el celular de prueba. Escríbele desde otro teléfono y recarga la Bandeja: el mensaje debe aparecer.

### Probar el envío

Los envíos de cada línea empiezan apagados. Con un teléfono tuyo como «cliente»:

1. En **Líneas → Prueba**, pon un máximo por hora bajo (por ejemplo, 10) y activa los envíos.
2. Responde desde la Bandeja. El mensaje debe pasar de reloj a «enviado» y «entregado».
3. En **Configuración → Seguridad de los envíos**, pausa todo y comprueba que el botón Enviar se bloquea.

El puente tiene su propio tope, `MAX_SENDS_PER_HOUR` (40 si no lo cambias). Siempre manda el menor de los dos.

## 7. Pasar a las líneas reales

Esto **borra para siempre** las 40 conversaciones ficticias. Hazlo después de las pruebas de permisos, que las usan.

```text
Crea una migración con exactamente este SQL, sin cambiar nada más:

DELETE FROM public.conversations WHERE chat_id LIKE 'demo-%';
DELETE FROM public.contacts c WHERE c.phone BETWEEN '3001000000' AND '3001000039' AND NOT EXISTS (SELECT 1 FROM public.conversations v WHERE v.contact_id=c.id);
UPDATE public.whatsapp_lines SET display_name=split_part(display_name,' · ',1);
```

Cambia `LINES` a `daniel:Daniel,daniela:Daniela,liliana:Liliana` y vincula una línea a la vez. El código de cada línea debe ser el primer nombre, en minúsculas y sin tildes, de la línea en el CRM.

## 8. Ajustes del día a día

1. En **Configuración**, pon el horario real (viene de lunes a viernes, de 9 a. m. a 6 p. m.). Los tiempos de espera, los avisos y el contador «solo en horario laboral» dependen de él.
2. Cada persona abre la campana y activa «Avisar aunque esté en otra pestaña». Los avisos solo funcionan con respondo abierto.
3. Publica tu política de tratamiento de datos y pide la autorización a tus clientes (Ley 1581). El texto debe revisarlo un abogado. En la ficha de cada cliente se registra la autorización y se descargan o eliminan sus datos.
4. Si eliminas a un cliente, bórralo también del celular: si la línea se vuelve a vincular, WhatsApp puede enviar otra vez ese historial.

## Si algo falla

| Señal | Causa probable |
|---|---|
| Líneas dice «Puente sin configurar» | Faltan los Secrets del paso 5.3 |
| Líneas dice «El puente no responde» | El servidor está apagado o `BRIDGE_URL` está mal |
| «Ninguna IA pudo responder ahora» | Las dos llegaron a su límite o están caídas: espera o cambia de plan |
| No aparecen borradores solos | El puente es anterior a 0.4.0, la línea está desconectada o Respi está en pausa en ese chat o en esa línea |
| «Las claves de IA guardadas ya no se pueden leer» | Cambió la clave de servicio: escríbelas otra vez |
| El puente registra `status 401` | `BRIDGE_HMAC_SECRET` no es igual en los dos lados |
| El puente registra `status 404` | El código de `LINES` no coincide con ninguna línea, o `CRM_BASE_URL` está mal |
| Los mensajes tardan unos 15 segundos en aparecer | Falta la última línea del paso 1 (tiempo real) o se cortó la conexión |
| Un mensaje queda en «Enviando» | El puente no contestó. Se resuelve solo en unos minutos: «enviado» o «No enviado». No lo repitas antes |

En los fallos del puente, los mensajes recibidos esperan en la cola del puente y entran cuando se corrige.
