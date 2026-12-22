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