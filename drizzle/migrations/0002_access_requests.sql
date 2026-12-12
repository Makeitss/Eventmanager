CREATE TABLE public.access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 100),
  business text NOT NULL CHECK (char_length(business) BETWEEN 2 AND 120),
  whatsapp text NOT NULL CHECK (whatsapp ~ '^\+?[0-9 ]{7,20}$'),
  email text NOT NULL CHECK (char_length(email) <= 255 AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  reviewed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.access_requests TO anon, authenticated;
GRANT SELECT, UPDATE ON public.access_requests TO authenticated;
ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone can request access" ON public.access_requests FOR INSERT TO anon, authenticated WITH CHECK (reviewed = false);
CREATE POLICY "managers read requests" ON public.access_requests FOR SELECT TO authenticated USING ((select public.is_manager()));
CREATE POLICY "managers update requests" ON public.access_requests FOR UPDATE TO authenticated USING ((select public.is_manager())) WITH CHECK ((select public.is_manager()));
CREATE INDEX access_requests_created_idx ON public.access_requests (created_at desc);