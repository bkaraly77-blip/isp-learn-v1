-- ============================================================================
-- ISP-Learn — P0 Fix: Restore anon SELECT grant & clean public read RLS policy
-- on public.editorial_resources (aligned with 202612110002_editorial_assessments_rls.sql)
-- ============================================================================

GRANT SELECT ON TABLE public.editorial_resources TO anon;

DROP POLICY IF EXISTS "Public can read published editorial resources" ON public.editorial_resources;
DROP POLICY IF EXISTS editorial_resources_select_public_published ON public.editorial_resources;

CREATE POLICY editorial_resources_select_public_published
  ON public.editorial_resources
  FOR SELECT
  TO anon
  USING (
    status IN (
      'PUBLISHED'::public.isp_editorial_status,
      'UPDATE_NEEDED'::public.isp_editorial_status
    )
  );
