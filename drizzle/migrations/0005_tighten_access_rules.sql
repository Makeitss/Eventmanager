-- Cada cuenta solo consulta su propio rol; el servidor (sin usuario) puede consultar cualquiera.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS
$$ select (auth.uid() is null or _user_id = auth.uid()) and exists (select 1 from user_roles where user_id = _user_id and role = _role) $$;

-- Igual con el acceso a las líneas: nadie averigua a qué líneas entra otra persona.
CREATE OR REPLACE FUNCTION public.can_see_line(uid uuid, target_line uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS
$$ SELECT (auth.uid() IS NULL OR uid = auth.uid()) AND EXISTS(SELECT 1 FROM whatsapp_lines l JOIN profiles p ON p.org_id=l.org_id AND p.id=uid AND p.active WHERE l.id=target_line AND (l.advisor_id=uid OR EXISTS(SELECT 1 FROM line_members m WHERE m.line_id=l.id AND m.user_id=uid) OR EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=uid AND r.role IN ('admin','supervisor')))) $$;

-- Un chat se ve solo con acceso vigente a su línea: tenerlo asignado ya no alcanza.
CREATE OR REPLACE FUNCTION public.can_see_conversation(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS
$$ SELECT EXISTS(SELECT 1 FROM conversations c WHERE c.id=target AND c.org_id=public.current_org() AND public.can_see_line(auth.uid(),c.line_id)) $$;

ALTER POLICY "conversations_read" ON public.conversations
  USING (org_id=(select public.current_org()) AND public.can_see_line((select auth.uid()),line_id));

-- La ficha del cliente se cambia solo por el servidor, que cuida «no contactar» y el consentimiento.
DROP POLICY IF EXISTS contacts_update ON public.contacts;
REVOKE UPDATE ON public.contacts FROM authenticated;

-- Seguimientos: los cambia o borra quien los tiene, o un administrador.
ALTER POLICY tasks_update ON public.tasks
  USING (org_id=(select public.current_org()) AND (assigned_to=(select auth.uid()) OR public.has_role((select auth.uid()),'admin')))
  WITH CHECK (org_id=(select public.current_org()) AND (assigned_to=(select auth.uid()) OR public.has_role((select auth.uid()),'admin')));
ALTER POLICY tasks_delete ON public.tasks
  USING (org_id=(select public.current_org()) AND (assigned_to=(select auth.uid()) OR public.has_role((select auth.uid()),'admin')));