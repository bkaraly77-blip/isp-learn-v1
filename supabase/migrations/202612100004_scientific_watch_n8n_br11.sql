-- ============================================================================
-- ISP-Learn — J2 Phase 3 : Veille scientifique connectée (M06) & Contrat n8n borné (BR-11)
-- Références : ADR-003 (Volet A), BR-06, BR-07, BR-11, BR-15, BR-16, D-02, D-18
-- ============================================================================

-- 1. Table de veille scientifique avec garde-fous structurels D-02, D-18 et BR-11
CREATE TABLE IF NOT EXISTS public.scientific_watch_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_fr text NOT NULL CHECK (char_length(trim(title_fr)) BETWEEN 1 AND 240),
  title_ar text NULL CHECK (title_ar IS NULL OR char_length(trim(title_ar)) BETWEEN 1 AND 240),
  summary_fr text NOT NULL CHECK (char_length(trim(summary_fr)) >= 1),
  summary_ar text NULL CHECK (summary_ar IS NULL OR char_length(trim(summary_ar)) >= 1),
  source_name text NOT NULL CHECK (char_length(trim(source_name)) BETWEEN 1 AND 160),
  source_url text NOT NULL CHECK (source_url ~ '^https://[^[:space:]]+$'),
  source_references jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(source_references) = 'array'),
  published_at timestamptz NOT NULL,
  domain_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  status public.isp_editorial_status NOT NULL DEFAULT 'DRAFT',
  status_reason text NULL CHECK (status_reason IS NULL OR char_length(trim(status_reason)) <= 1000),
  ingested_by_actor_type text NOT NULL DEFAULT 'HUMAN_USER' CHECK (
    ingested_by_actor_type IN ('HUMAN_USER', 'N8N_AUTOMATION')
  ),
  last_actor_type text NOT NULL DEFAULT 'HUMAN_USER' CHECK (
    last_actor_type IN ('HUMAN_USER', 'N8N_AUTOMATION')
  ),
  author_user_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  scientific_reviewer_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  pedagogical_reviewer_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz NULL,
  non_clinical_disclaimer boolean NOT NULL DEFAULT true CHECK (non_clinical_disclaimer = true),
  contains_real_patient_data boolean NOT NULL DEFAULT false CHECK (contains_real_patient_data = false),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_scientific_watch_n8n_bounded_status CHECK (
    last_actor_type <> 'N8N_AUTOMATION'
    OR status IN ('DRAFT'::public.isp_editorial_status, 'IN_REVIEW'::public.isp_editorial_status)
  ),
  CONSTRAINT chk_scientific_watch_n8n_no_human_review CHECK (
    last_actor_type <> 'N8N_AUTOMATION'
    OR (
      scientific_reviewer_id IS NULL
      AND pedagogical_reviewer_id IS NULL
      AND reviewed_at IS NULL
    )
  ),
  CONSTRAINT chk_scientific_watch_published_requires_human_review CHECK (
    status <> 'PUBLISHED'::public.isp_editorial_status
    OR (
      last_actor_type = 'HUMAN_USER'
      AND scientific_reviewer_id IS NOT NULL
      AND pedagogical_reviewer_id IS NOT NULL
      AND reviewed_at IS NOT NULL
    )
  )
);

COMMENT ON TABLE public.scientific_watch_items IS
  'Veille scientifique ISP-Learn (M06). BR-11 : N8N_AUTOMATION est strictement borné à DRAFT / IN_REVIEW sans revue ni publication.';

CREATE INDEX IF NOT EXISTS idx_scientific_watch_items_status_published
  ON public.scientific_watch_items (status, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_scientific_watch_items_updated_at
  ON public.scientific_watch_items (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_scientific_watch_items_domain_ids
  ON public.scientific_watch_items USING GIN (domain_ids);

-- 2. Détection sécurisée de l'appelant technique N8N_AUTOMATION
CREATE OR REPLACE FUNCTION public.isp_is_n8n_automation_caller()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  setting_actor text;
  jwt_raw text;
  jwt_claims jsonb;
BEGIN
  setting_actor := current_setting('app.isp_actor_type', true);
  IF setting_actor = 'N8N_AUTOMATION' THEN
    RETURN true;
  END IF;

  jwt_raw := current_setting('request.jwt.claims', true);
  IF jwt_raw IS NOT NULL AND char_length(trim(jwt_raw)) > 0 THEN
    jwt_claims := jwt_raw::jsonb;
    IF COALESCE(jwt_claims ->> 'actor_type', '') = 'N8N_AUTOMATION'
       OR COALESCE(jwt_claims ->> 'isp_technical_role', '') = 'N8N_AUTOMATION' THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;

-- 3. Triggers : horodatage et verrouillage éditorial BR-11 / BR-06 / BR-07 / BR-16
DROP TRIGGER IF EXISTS trg_scientific_watch_items_set_updated_at ON public.scientific_watch_items;
CREATE TRIGGER trg_scientific_watch_items_set_updated_at
  BEFORE UPDATE ON public.scientific_watch_items
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_set_updated_at();

CREATE OR REPLACE FUNCTION public.isp_enforce_scientific_watch_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  is_n8n_caller boolean;
  audit_action_name text;
BEGIN
  is_n8n_caller := public.isp_is_n8n_automation_caller();

  IF is_n8n_caller AND NEW.last_actor_type <> 'N8N_AUTOMATION' THEN
    RAISE EXCEPTION 'BR-11: N8N_AUTOMATION caller cannot impersonate HUMAN_USER'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.last_actor_type = 'N8N_AUTOMATION' OR is_n8n_caller THEN
    IF NEW.status NOT IN ('DRAFT'::public.isp_editorial_status, 'IN_REVIEW'::public.isp_editorial_status) THEN
      RAISE EXCEPTION 'BR-11: N8N_AUTOMATION is strictly confined to DRAFT or IN_REVIEW status'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.scientific_reviewer_id IS NOT NULL
       OR NEW.pedagogical_reviewer_id IS NOT NULL
       OR NEW.reviewed_at IS NOT NULL THEN
      RAISE EXCEPTION 'BR-11: N8N_AUTOMATION cannot approve or record human validation reviews'
        USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE'
       AND OLD.status NOT IN ('DRAFT'::public.isp_editorial_status, 'IN_REVIEW'::public.isp_editorial_status) THEN
      RAISE EXCEPTION 'BR-11: N8N_AUTOMATION cannot modify watch items outside DRAFT or IN_REVIEW'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.non_clinical_disclaimer IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'D-02: non_clinical_disclaimer must remain true on scientific_watch_items'
      USING ERRCODE = '22023';
  END IF;

  IF NEW.contains_real_patient_data IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'D-18 / BR-15: contains_real_patient_data must remain false on scientific_watch_items'
      USING ERRCODE = '22023';
  END IF;

  IF NEW.status = 'PUBLISHED'::public.isp_editorial_status THEN
    IF NEW.last_actor_type <> 'HUMAN_USER'
       OR NEW.scientific_reviewer_id IS NULL
       OR NEW.pedagogical_reviewer_id IS NULL
       OR NEW.reviewed_at IS NULL THEN
      RAISE EXCEPTION 'BR-06 / BR-07 / BR-11: PUBLISHED watch items require human actor and dual human review'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IN (
      'REVISION_REQUIRED'::public.isp_editorial_status,
      'SUSPENDED'::public.isp_editorial_status,
      'UPDATE_NEEDED'::public.isp_editorial_status,
      'ARCHIVED'::public.isp_editorial_status
    ) AND (NEW.status_reason IS NULL OR char_length(trim(NEW.status_reason)) = 0) THEN
      RAISE EXCEPTION 'An explicit status_reason is mandatory for transition to %', NEW.status
        USING ERRCODE = '22023';
    END IF;

    audit_action_name := CASE
      WHEN NEW.status = 'PUBLISHED'::public.isp_editorial_status THEN 'CONTENT_PUBLISHED'
      WHEN NEW.status = 'SUSPENDED'::public.isp_editorial_status THEN 'CONTENT_SUSPENDED'
      ELSE 'EDITORIAL_TRANSITION'
    END;

    INSERT INTO public.audit_logs (
      actor_user_id,
      actor_type,
      action,
      target_type,
      target_id,
      reason,
      metadata
    )
    VALUES (
      public.isp_current_user_id(),
      CASE
        WHEN NEW.last_actor_type = 'N8N_AUTOMATION' THEN 'N8N_AUTOMATION'
        WHEN public.isp_current_user_id() IS NULL THEN 'SYSTEM'
        ELSE 'HUMAN_USER'
      END,
      audit_action_name,
      'scientific_watch_item',
      NEW.id::text,
      NEW.status_reason,
      jsonb_build_object(
        'fromStatus', OLD.status::text,
        'toStatus', NEW.status::text,
        'sourceName', NEW.source_name
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_scientific_watch_items_guard ON public.scientific_watch_items;
CREATE TRIGGER trg_scientific_watch_items_guard
  BEFORE INSERT OR UPDATE ON public.scientific_watch_items
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_enforce_scientific_watch_guard();

-- 4. Row Level Security (DENY ALL par défaut)
ALTER TABLE public.scientific_watch_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scientific_watch_items FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.scientific_watch_items FROM PUBLIC;
GRANT SELECT ON TABLE public.scientific_watch_items TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.scientific_watch_items TO authenticated;

-- Lecture publique (anon) : exclusivement PUBLISHED et conforme D-02 / D-18
DROP POLICY IF EXISTS scientific_watch_select_public_published ON public.scientific_watch_items;
CREATE POLICY scientific_watch_select_public_published
  ON public.scientific_watch_items
  FOR SELECT
  TO anon
  USING (
    status = 'PUBLISHED'::public.isp_editorial_status
    AND non_clinical_disclaimer = true
    AND contains_real_patient_data = false
  );

-- Lecture authentifiée : apprenant limité exclusivement à PUBLISHED ; n8n limité à ses DRAFT/IN_REVIEW ; rôles éditoriaux selon périmètre
DROP POLICY IF EXISTS scientific_watch_select_authenticated ON public.scientific_watch_items;
CREATE POLICY scientific_watch_select_authenticated
  ON public.scientific_watch_items
  FOR SELECT
  TO authenticated
  USING (
    (
      status = 'PUBLISHED'::public.isp_editorial_status
      AND non_clinical_disclaimer = true
      AND contains_real_patient_data = false
    )
    OR (
      public.isp_is_n8n_automation_caller()
      AND ingested_by_actor_type = 'N8N_AUTOMATION'
      AND status IN ('DRAFT'::public.isp_editorial_status, 'IN_REVIEW'::public.isp_editorial_status)
    )
    OR (
      NOT public.isp_is_n8n_automation_caller()
      AND author_user_id = public.isp_current_user_id()
      AND public.isp_current_user_has_role('AUTEUR'::public.isp_role)
    )
    OR (
      NOT public.isp_is_n8n_automation_caller()
      AND public.isp_current_user_has_any_role(
        ARRAY[
          'RELECTEUR_SCIENTIFIQUE',
          'RELECTEUR_PEDAGOGIQUE',
          'RESPONSABLE_EDITORIAL',
          'ADMINISTRATEUR'
        ]::public.isp_role[]
      )
    )
  );

-- Ingestion n8n bornée (BR-11) : uniquement DRAFT ou IN_REVIEW, zéro revue humaine
DROP POLICY IF EXISTS scientific_watch_insert_n8n_bounded ON public.scientific_watch_items;
CREATE POLICY scientific_watch_insert_n8n_bounded
  ON public.scientific_watch_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.isp_is_n8n_automation_caller()
    AND ingested_by_actor_type = 'N8N_AUTOMATION'
    AND last_actor_type = 'N8N_AUTOMATION'
    AND status IN ('DRAFT'::public.isp_editorial_status, 'IN_REVIEW'::public.isp_editorial_status)
    AND scientific_reviewer_id IS NULL
    AND pedagogical_reviewer_id IS NULL
    AND reviewed_at IS NULL
    AND non_clinical_disclaimer = true
    AND contains_real_patient_data = false
  );

DROP POLICY IF EXISTS scientific_watch_update_n8n_bounded ON public.scientific_watch_items;
CREATE POLICY scientific_watch_update_n8n_bounded
  ON public.scientific_watch_items
  FOR UPDATE
  TO authenticated
  USING (
    public.isp_is_n8n_automation_caller()
    AND ingested_by_actor_type = 'N8N_AUTOMATION'
    AND status IN ('DRAFT'::public.isp_editorial_status, 'IN_REVIEW'::public.isp_editorial_status)
  )
  WITH CHECK (
    public.isp_is_n8n_automation_caller()
    AND ingested_by_actor_type = 'N8N_AUTOMATION'
    AND last_actor_type = 'N8N_AUTOMATION'
    AND status IN ('DRAFT'::public.isp_editorial_status, 'IN_REVIEW'::public.isp_editorial_status)
    AND scientific_reviewer_id IS NULL
    AND pedagogical_reviewer_id IS NULL
    AND reviewed_at IS NULL
    AND non_clinical_disclaimer = true
    AND contains_real_patient_data = false
  );

-- Insertion humaine éditoriale (interdite à N8N_AUTOMATION)
DROP POLICY IF EXISTS scientific_watch_insert_human_editorial ON public.scientific_watch_items;
CREATE POLICY scientific_watch_insert_human_editorial
  ON public.scientific_watch_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    NOT public.isp_is_n8n_automation_caller()
    AND ingested_by_actor_type = 'HUMAN_USER'
    AND last_actor_type = 'HUMAN_USER'
    AND status = 'DRAFT'::public.isp_editorial_status
    AND author_user_id = public.isp_current_user_id()
    AND scientific_reviewer_id IS NULL
    AND pedagogical_reviewer_id IS NULL
    AND reviewed_at IS NULL
    AND non_clinical_disclaimer = true
    AND contains_real_patient_data = false
    AND public.isp_current_user_has_any_role(
      ARRAY['AUTEUR', 'RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    )
  );

-- Mise à jour humaine éditoriale (interdite à N8N_AUTOMATION)
DROP POLICY IF EXISTS scientific_watch_update_human_editorial ON public.scientific_watch_items;
CREATE POLICY scientific_watch_update_human_editorial
  ON public.scientific_watch_items
  FOR UPDATE
  TO authenticated
  USING (
    NOT public.isp_is_n8n_automation_caller()
    AND (
      (
        author_user_id = public.isp_current_user_id()
        AND public.isp_current_user_has_role('AUTEUR'::public.isp_role)
        AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)
      )
      OR public.isp_current_user_has_any_role(
        ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
      )
    )
  )
  WITH CHECK (
    NOT public.isp_is_n8n_automation_caller()
    AND last_actor_type = 'HUMAN_USER'
    AND non_clinical_disclaimer = true
    AND contains_real_patient_data = false
    AND (
      (
        author_user_id = public.isp_current_user_id()
        AND public.isp_current_user_has_role('AUTEUR'::public.isp_role)
        AND status IN (
          'DRAFT'::public.isp_editorial_status,
          'IN_REVIEW'::public.isp_editorial_status,
          'REVISION_REQUIRED'::public.isp_editorial_status
        )
        AND scientific_reviewer_id IS NULL
        AND pedagogical_reviewer_id IS NULL
        AND reviewed_at IS NULL
      )
      OR public.isp_current_user_has_any_role(
        ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
      )
    )
  );

-- Suppression réservée uniquement à ADMINISTRATEUR sur un brouillon DRAFT
DROP POLICY IF EXISTS scientific_watch_delete_admin_draft_only ON public.scientific_watch_items;
CREATE POLICY scientific_watch_delete_admin_draft_only
  ON public.scientific_watch_items
  FOR DELETE
  TO authenticated
  USING (
    NOT public.isp_is_n8n_automation_caller()
    AND status = 'DRAFT'::public.isp_editorial_status
    AND public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  );

-- 5. RPC lecture seule des identifiants retirés (SUSPENDED / ARCHIVED) pour purge immédiate du cache local
CREATE OR REPLACE FUNCTION public.isp_list_withdrawn_watch_ids(p_updated_since timestamptz DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  status public.isp_editorial_status,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT
    sw.id,
    sw.status,
    sw.updated_at
  FROM public.scientific_watch_items sw
  WHERE sw.status IN ('SUSPENDED'::public.isp_editorial_status, 'ARCHIVED'::public.isp_editorial_status)
    AND (p_updated_since IS NULL OR sw.updated_at >= p_updated_since)
  ORDER BY sw.updated_at DESC;
$$;

REVOKE ALL ON FUNCTION public.isp_list_withdrawn_watch_ids(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.isp_list_withdrawn_watch_ids(timestamptz) TO anon, authenticated;
