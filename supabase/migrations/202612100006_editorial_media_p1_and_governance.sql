-- ============================================================================
-- ISP-Learn — J2 Phase 5 : Espace Éditorial (M11-M13), Double Validation (BR-06/07),
-- Médias Lourds P1 (`editorial_media_assets`) & Gouvernance Audit (`BR-16`)
-- Références : ADR-001, BR-06, BR-07, BR-08, BR-09, BR-11, BR-15, BR-16, D-02, D-18
-- ============================================================================

-- 1. Extension additive de public.editorial_resources (contenu éditorial FR/AR)
ALTER TABLE public.editorial_resources
  ADD COLUMN IF NOT EXISTS body_markdown_fr text NULL,
  ADD COLUMN IF NOT EXISTS body_markdown_ar text NULL;

-- 2. Extension sûre des actions audit_logs (ajout événements médias P1)
DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT con.conname
  INTO constraint_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'audit_logs'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%action%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.audit_logs DROP CONSTRAINT %I', constraint_name);
  END IF;

  ALTER TABLE public.audit_logs
    ADD CONSTRAINT audit_logs_action_check CHECK (
      action IN (
        'AUTH_SIGN_IN',
        'AUTH_SIGN_OUT',
        'PROFILE_UPDATED',
        'ROLE_ASSIGNED',
        'ROLE_REVOKED',
        'EDITORIAL_TRANSITION',
        'VALIDATION_REVIEW_RECORDED',
        'CONTENT_PUBLISHED',
        'CONTENT_SUSPENDED',
        'ADMIN_ACCESS',
        'MEDIA_ASSET_ATTACHED',
        'MEDIA_ASSET_REMOVED'
      )
    );
END
$$;

-- 3. Garde-fou d'insertion sur validation_reviews (IN_REVIEW + anti-auto-validation)
CREATE OR REPLACE FUNCTION public.isp_guard_validation_review_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  parent_status public.isp_editorial_status;
  parent_version text;
  parent_author_id uuid;
BEGIN
  SELECT er.status, er.version, er.author_user_id
  INTO parent_status, parent_version, parent_author_id
  FROM public.editorial_resources er
  WHERE er.id = NEW.resource_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target editorial resource % does not exist', NEW.resource_id
      USING ERRCODE = '23503';
  END IF;

  IF parent_version IS DISTINCT FROM NEW.version THEN
    RAISE EXCEPTION 'Validation review version (%) does not match editorial resource version (%)',
      NEW.version, parent_version
      USING ERRCODE = '22023';
  END IF;

  IF parent_status IS DISTINCT FROM 'IN_REVIEW'::public.isp_editorial_status THEN
    RAISE EXCEPTION 'BR-06 / BR-07: Validation reviews can only be recorded when resource status is IN_REVIEW'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.reviewer_id = parent_author_id THEN
    RAISE EXCEPTION 'BR-06 / BR-07: Self-validation by the resource author is forbidden'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validation_reviews_guard_insert ON public.validation_reviews;
CREATE TRIGGER trg_validation_reviews_guard_insert
  BEFORE INSERT ON public.validation_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_guard_validation_review_insert();

-- 4. Renforcement du trigger isp_enforce_editorial_transition :
--    - Immuabilité BR-09 incluant body_markdown_fr / body_markdown_ar
--    - Double validation humaine par 2 acteurs DISTINCTS (SCIENTIFIC <> PEDAGOGICAL)
--      et distincts de author_user_id (anti-auto-validation)
CREATE OR REPLACE FUNCTION public.isp_enforce_editorial_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  has_distinct_dual_approval boolean;
  has_rejection boolean;
  audit_action_name text;
BEGIN
  IF OLD.status IN ('PUBLISHED'::public.isp_editorial_status, 'ARCHIVED'::public.isp_editorial_status) THEN
    IF NEW.title_fr IS DISTINCT FROM OLD.title_fr
       OR NEW.title_ar IS DISTINCT FROM OLD.title_ar
       OR NEW.summary_fr IS DISTINCT FROM OLD.summary_fr
       OR NEW.summary_ar IS DISTINCT FROM OLD.summary_ar
       OR NEW.body_markdown_fr IS DISTINCT FROM OLD.body_markdown_fr
       OR NEW.body_markdown_ar IS DISTINCT FROM OLD.body_markdown_ar
       OR NEW.version IS DISTINCT FROM OLD.version
       OR NEW.canonical_slug IS DISTINCT FROM OLD.canonical_slug THEN
      RAISE EXCEPTION 'BR-09: PUBLISHED and ARCHIVED resource versions are immutable in place'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF OLD.status = 'ARCHIVED'::public.isp_editorial_status
     AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'ARCHIVED is a terminal editorial status'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IN ('READY_FOR_PUBLICATION'::public.isp_editorial_status, 'PUBLISHED'::public.isp_editorial_status)
       AND OLD.status <> 'SUSPENDED'::public.isp_editorial_status
       AND OLD.status <> 'UPDATE_NEEDED'::public.isp_editorial_status THEN
      SELECT
        EXISTS (
          SELECT 1
          FROM public.validation_reviews vr_sci
          JOIN public.validation_reviews vr_ped
            ON vr_ped.resource_id = vr_sci.resource_id
           AND vr_ped.version = vr_sci.version
          WHERE vr_sci.resource_id = NEW.id
            AND vr_sci.version = NEW.version
            AND vr_sci.track = 'SCIENTIFIC'::public.isp_review_track
            AND vr_sci.outcome = 'APPROVED'::public.isp_review_outcome
            AND vr_sci.actor_type = 'HUMAN_REVIEWER'
            AND vr_ped.track = 'PEDAGOGICAL'::public.isp_review_track
            AND vr_ped.outcome = 'APPROVED'::public.isp_review_outcome
            AND vr_ped.actor_type = 'HUMAN_REVIEWER'
            AND vr_sci.reviewer_id <> vr_ped.reviewer_id
            AND vr_sci.reviewer_id <> NEW.author_user_id
            AND vr_ped.reviewer_id <> NEW.author_user_id
        ),
        EXISTS (
          SELECT 1 FROM public.validation_reviews vr
          WHERE vr.resource_id = NEW.id
            AND vr.version = NEW.version
            AND vr.outcome = 'REJECTED'::public.isp_review_outcome
        )
      INTO has_distinct_dual_approval, has_rejection;

      IF has_rejection OR NOT has_distinct_dual_approval THEN
        RAISE EXCEPTION 'BR-06 / BR-07: Two distinct human reviewers (SCIENTIFIC and PEDAGOGICAL, neither being the author) without REJECTED review are required'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF NEW.status IN (
      'REVISION_REQUIRED'::public.isp_editorial_status,
      'SUSPENDED'::public.isp_editorial_status,
      'UPDATE_NEEDED'::public.isp_editorial_status,
      'ARCHIVED'::public.isp_editorial_status
    )
       AND (NEW.status_reason IS NULL OR char_length(trim(NEW.status_reason)) = 0) THEN
      RAISE EXCEPTION 'An explicit status_reason is mandatory for transition to %', NEW.status
        USING ERRCODE = '22023';
    END IF;

    IF NEW.status = 'PUBLISHED'::public.isp_editorial_status AND NEW.published_at IS NULL THEN
      NEW.published_at := now();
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
      CASE WHEN public.isp_current_user_id() IS NULL THEN 'SYSTEM' ELSE 'HUMAN_USER' END,
      audit_action_name,
      'editorial_resource',
      NEW.id::text,
      NEW.status_reason,
      jsonb_build_object(
        'fromStatus', OLD.status::text,
        'toStatus', NEW.status::text,
        'version', NEW.version
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

-- 5. Table métadonnées des médias lourds P1 (`editorial_media_assets`)
CREATE TABLE IF NOT EXISTS public.editorial_media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id uuid NOT NULL REFERENCES public.editorial_resources(id) ON DELETE CASCADE,
  resource_version text NOT NULL CHECK (char_length(trim(resource_version)) BETWEEN 1 AND 32),
  storage_bucket text NOT NULL DEFAULT 'editorial-media-p1' CHECK (storage_bucket = 'editorial-media-p1'),
  storage_path text NOT NULL UNIQUE CHECK (
    char_length(trim(storage_path)) BETWEEN 1 AND 512
    AND storage_path NOT LIKE '%..%'
  ),
  file_name text NOT NULL CHECK (
    char_length(trim(file_name)) BETWEEN 1 AND 255
    AND file_name NOT LIKE '%/%'
    AND file_name NOT LIKE '%\%'
    AND file_name NOT LIKE '%..%'
  ),
  mime_type text NOT NULL CHECK (
    mime_type IN ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')
  ),
  size_bytes bigint NOT NULL CHECK (
    size_bytes > 0
    AND (
      (mime_type = 'application/pdf' AND size_bytes <= 10485760)
      OR (mime_type IN ('image/png', 'image/jpeg', 'image/webp') AND size_bytes <= 5242880)
    )
  ),
  sha256_checksum text NULL CHECK (
    sha256_checksum IS NULL OR sha256_checksum ~ '^[a-f0-9]{64}$'
  ),
  title_fr text NOT NULL CHECK (char_length(trim(title_fr)) BETWEEN 1 AND 240),
  title_ar text NULL CHECK (title_ar IS NULL OR char_length(trim(title_ar)) <= 240),
  alt_text_fr text NULL CHECK (alt_text_fr IS NULL OR char_length(trim(alt_text_fr)) <= 500),
  alt_text_ar text NULL CHECK (alt_text_ar IS NULL OR char_length(trim(alt_text_ar)) <= 500),
  contains_real_patient_data boolean NOT NULL DEFAULT false CHECK (contains_real_patient_data = false),
  uploaded_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_editorial_media_image_alt CHECK (
    mime_type NOT LIKE 'image/%'
    OR (alt_text_fr IS NOT NULL AND char_length(trim(alt_text_fr)) > 0)
  )
);

COMMENT ON TABLE public.editorial_media_assets IS
  'Métadonnées des médias lourds P1 (PDF, schémas HD) stockés hors IndexedDB dans editorial-media-p1. Zéro donnée patient réelle (D-18 / BR-15).';

CREATE INDEX IF NOT EXISTS idx_editorial_media_assets_resource
  ON public.editorial_media_assets (resource_id, resource_version);

CREATE INDEX IF NOT EXISTS idx_editorial_media_assets_uploaded_by
  ON public.editorial_media_assets (uploaded_by);

-- Garde-fous mutation médias P1 : immuabilité BR-09, version cohérente, zéro donnée patient
CREATE OR REPLACE FUNCTION public.isp_guard_editorial_media_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  target_resource_id uuid;
  target_version text;
  parent_status public.isp_editorial_status;
  parent_version text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_resource_id := OLD.resource_id;
    target_version := OLD.resource_version;
  ELSE
    target_resource_id := NEW.resource_id;
    target_version := NEW.resource_version;

    IF NEW.contains_real_patient_data IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'D-18 / BR-15: editorial_media_assets.contains_real_patient_data must be false'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT er.status, er.version
  INTO parent_status, parent_version
  FROM public.editorial_resources er
  WHERE er.id = target_resource_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target editorial resource % does not exist', target_resource_id
      USING ERRCODE = '23503';
  END IF;

  IF parent_status IN ('PUBLISHED'::public.isp_editorial_status, 'ARCHIVED'::public.isp_editorial_status) THEN
    RAISE EXCEPTION 'BR-09: Media assets linked to PUBLISHED or ARCHIVED resources are immutable'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') AND parent_version IS DISTINCT FROM target_version THEN
    RAISE EXCEPTION 'Media asset resource_version (%) must match parent editorial resource version (%)',
      target_version, parent_version
      USING ERRCODE = '22023';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_editorial_media_assets_guard ON public.editorial_media_assets;
CREATE TRIGGER trg_editorial_media_assets_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.editorial_media_assets
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_guard_editorial_media_mutation();

-- Audit automatique BR-16 des ajouts / suppressions de médias lourds P1
CREATE OR REPLACE FUNCTION public.isp_audit_editorial_media_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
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
      COALESCE(public.isp_current_user_id(), NEW.uploaded_by),
      CASE WHEN COALESCE(public.isp_current_user_id(), NEW.uploaded_by) IS NULL THEN 'SYSTEM' ELSE 'HUMAN_USER' END,
      'MEDIA_ASSET_ATTACHED',
      'editorial_media_asset',
      NEW.id::text,
      NEW.title_fr,
      jsonb_build_object(
        'resourceId', NEW.resource_id::text,
        'version', NEW.resource_version,
        'mimeType', NEW.mime_type,
        'sizeBytes', NEW.size_bytes
      )
    );
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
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
      CASE WHEN public.isp_current_user_id() IS NULL THEN 'SYSTEM' ELSE 'HUMAN_USER' END,
      'MEDIA_ASSET_REMOVED',
      'editorial_media_asset',
      OLD.id::text,
      OLD.title_fr,
      jsonb_build_object(
        'resourceId', OLD.resource_id::text,
        'version', OLD.resource_version,
        'mimeType', OLD.mime_type
      )
    );
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_editorial_media_assets_audit ON public.editorial_media_assets;
CREATE TRIGGER trg_editorial_media_assets_audit
  AFTER INSERT OR DELETE ON public.editorial_media_assets
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_audit_editorial_media_change();

-- RLS stricte sur editorial_media_assets
ALTER TABLE public.editorial_media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.editorial_media_assets FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.editorial_media_assets FROM PUBLIC, anon;
REVOKE UPDATE, TRUNCATE ON TABLE public.editorial_media_assets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.editorial_media_assets TO authenticated;

DROP POLICY IF EXISTS editorial_media_assets_select_by_role ON public.editorial_media_assets;
CREATE POLICY editorial_media_assets_select_by_role
  ON public.editorial_media_assets
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.editorial_resources er
      WHERE er.id = editorial_media_assets.resource_id
        AND (
          er.status IN ('PUBLISHED'::public.isp_editorial_status, 'UPDATE_NEEDED'::public.isp_editorial_status)
          OR (
            er.author_user_id = public.isp_current_user_id()
            AND public.isp_current_user_has_role('AUTEUR'::public.isp_role)
          )
          OR public.isp_current_user_has_any_role(
            ARRAY[
              'RELECTEUR_SCIENTIFIQUE',
              'RELECTEUR_PEDAGOGIQUE',
              'RESPONSABLE_EDITORIAL',
              'ADMINISTRATEUR'
            ]::public.isp_role[]
          )
        )
    )
  );

DROP POLICY IF EXISTS editorial_media_assets_insert_editorial_roles ON public.editorial_media_assets;
CREATE POLICY editorial_media_assets_insert_editorial_roles
  ON public.editorial_media_assets
  FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = public.isp_current_user_id()
    AND contains_real_patient_data = false
    AND EXISTS (
      SELECT 1
      FROM public.editorial_resources er
      WHERE er.id = editorial_media_assets.resource_id
        AND er.status NOT IN ('PUBLISHED'::public.isp_editorial_status, 'ARCHIVED'::public.isp_editorial_status)
        AND (
          (
            er.author_user_id = public.isp_current_user_id()
            AND er.status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)
            AND public.isp_current_user_has_role('AUTEUR'::public.isp_role)
          )
          OR public.isp_current_user_has_any_role(
            ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
          )
        )
    )
  );

DROP POLICY IF EXISTS editorial_media_assets_delete_editorial_roles ON public.editorial_media_assets;
CREATE POLICY editorial_media_assets_delete_editorial_roles
  ON public.editorial_media_assets
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.editorial_resources er
      WHERE er.id = editorial_media_assets.resource_id
        AND er.status NOT IN ('PUBLISHED'::public.isp_editorial_status, 'ARCHIVED'::public.isp_editorial_status)
        AND (
          (
            er.author_user_id = public.isp_current_user_id()
            AND er.status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)
            AND public.isp_current_user_has_role('AUTEUR'::public.isp_role)
          )
          OR public.isp_current_user_has_any_role(
            ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
          )
        )
    )
  );

-- Provisionnement conditionnel du bucket privé Supabase Storage `editorial-media-p1`
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'editorial-media-p1',
      'editorial-media-p1',
      false,
      10485760,
      ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
    )
    ON CONFLICT (id) DO UPDATE
      SET public = false,
          file_size_limit = 10485760,
          allowed_mime_types = ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
  END IF;
END
$$;

-- 6. Requête lecture seule gouvernance sur audit_logs (BR-16)
--    Réservée exclusivement à ADMINISTRATEUR et RESPONSABLE_EDITORIAL.
CREATE OR REPLACE FUNCTION public.isp_list_audit_logs(
  p_action text DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  actor_user_id uuid,
  actor_role public.isp_role,
  actor_type text,
  action text,
  target_type text,
  target_id text,
  reason text,
  metadata jsonb,
  occurred_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $$
DECLARE
  effective_limit integer;
BEGIN
  IF NOT public.isp_current_user_has_any_role(
    ARRAY['ADMINISTRATEUR', 'RESPONSABLE_EDITORIAL']::public.isp_role[]
  ) THEN
    RAISE EXCEPTION 'BR-16: Only ADMINISTRATEUR or RESPONSABLE_EDITORIAL may read audit_logs'
      USING ERRCODE = '42501';
  END IF;

  effective_limit := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);

  RETURN QUERY
  SELECT
    al.id,
    al.actor_user_id,
    al.actor_role,
    al.actor_type,
    al.action,
    al.target_type,
    al.target_id,
    al.reason,
    al.metadata,
    al.occurred_at
  FROM public.audit_logs al
  WHERE p_action IS NULL OR al.action = p_action
  ORDER BY al.occurred_at DESC
  LIMIT effective_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.isp_list_audit_logs(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.isp_list_audit_logs(text, integer) TO authenticated;
