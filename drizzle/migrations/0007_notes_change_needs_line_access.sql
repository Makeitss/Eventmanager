DROP POLICY IF EXISTS notes_delete ON public.notes;
CREATE POLICY notes_delete ON public.notes FOR DELETE TO authenticated
  USING (author_id = (SELECT auth.uid()) AND public.can_see_conversation(conversation_id));

DROP POLICY IF EXISTS notes_update ON public.notes;
CREATE POLICY notes_update ON public.notes FOR UPDATE TO authenticated
  USING (author_id = (SELECT auth.uid()) AND public.can_see_conversation(conversation_id))
  WITH CHECK (author_id = (SELECT auth.uid()) AND public.can_see_conversation(conversation_id));