DROP POLICY "anyone can request access" ON public.access_requests;
REVOKE INSERT ON public.access_requests FROM anon, authenticated;