-- Perfil: desde el navegador solo se cambian las preferencias de avisos. Organización, nombre y estado los cambia el servidor.
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM authenticated, anon;
GRANT UPDATE (notif_prefs) ON public.profiles TO authenticated;

-- Seguimientos: se ven solo con acceso vigente a la línea del chat, y se crean o cambian solo desde el servidor.
DROP POLICY IF EXISTS "tasks_read" ON public.tasks;
CREATE POLICY "tasks_read" ON public.tasks FOR SELECT TO authenticated
  USING (org_id = (select public.current_org())
    AND (conversation_id IS NULL OR public.can_see_conversation(conversation_id))
    AND (assigned_to = (select auth.uid()) OR (select public.is_manager())));
REVOKE INSERT, UPDATE, DELETE ON public.tasks FROM authenticated, anon;