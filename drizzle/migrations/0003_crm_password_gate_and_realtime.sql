CREATE OR REPLACE FUNCTION public.current_org() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT org_id FROM profiles WHERE id=auth.uid() AND active AND coalesce((auth.jwt()->'app_metadata'->>'must_change_password')::boolean,false)=false $$;
CREATE OR REPLACE FUNCTION public.is_manager() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.current_org() IS NOT NULL AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role IN ('admin','supervisor')) $$;
GRANT SELECT, INSERT ON public.access_requests TO service_role;
GRANT USAGE ON SEQUENCE public.audit_log_id_seq TO service_role;
GRANT USAGE ON SEQUENCE public.stage_history_id_seq TO service_role;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations, public.messages, public.ai_drafts;