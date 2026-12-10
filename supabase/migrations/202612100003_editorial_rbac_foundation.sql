-- ============================================================================
-- ISP-Learn — J2 Phase 1 : Socle Éditorial (8 statuts) & Politiques RLS 6 Rôles
-- Références : BR-06, BR-07, BR-08, BR-09, BR-11, BR-15, BR-16, D-02, D-18
-- Note : Aucune UI éditoriale ni Outbox Sync activés en Phase 1.
-- ============================================================================

-- 1. Enums éditoriaux officiels (8 statuts exacts, REJECTED n'est jamais un statut)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'isp_editorial_status' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.isp_editorial_status AS ENUM (
      'DRAFT',
      'IN_REVIEW',
      'REVISION_REQUIRED',
      'READY_FOR_PUBLICATION',
      'PUBLISHED',
      'UPDATE_NEEDED',
      'SUSPENDED',
      'ARCHIVED'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'isp_review_track' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.isp_review_track AS ENUM ('SCIENTIFIC', 'PEDAGOGICAL');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'isp_review_outcome' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.isp_review_outcome AS ENUM ('APPROVED', 'REJECTED');
  END IF;
END
$$;

-- 2. Table des ressources éditoriales canoniques (socle serveur pour Phase 2/3/5)
CREATE TABLE IF NOT EXISTS public.editorial_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_slug text NOT NULL,
  version text NOT NULL CHECK (char_length(trim(version)) BETWEEN 1 AND 32),
  kind text NOT NULL CHECK (kind IN ('LESSON', 'PROCEDURE', 'CASE_STUDY', 'SHEET', 'QUIZ', 'FLASHCARDS')),
  title_fr text NOT NULL CHECK (char_length(trim(title_fr)) BETWEEN 1 AND 240),
  title_ar text NULL,
  summary_fr text NOT NULL CHECK (char_length(trim(summary_fr)) >= 1),
  summary_ar text NULL,
  status public.isp_editorial_status NOT NULL DEFAULT 'DRAFT',
  status_reason text NULL,
  author_user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  non_clinical_disclaimer boolean NOT NULL DEFAULT true CHECK (non_clinical_disclaimer = true),
  contains_real_patient_data boolean NOT NULL DEFAULT false CHECK (contains_real_patient_data = false),
  published_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_editorial_resources_slug_version UNIQUE (canonical_slug, version)
);

CREATE INDEX IF NOT EXISTS idx_editorial_resources_status
  ON public.editorial_resources (status);

CREATE INDEX IF NOT EXISTS idx_editorial_resources_author
  ON public.editorial_resources (author_user_id);

DROP TRIGGER IF EXISTS trg_editorial_resources_set_updated_at ON public.editorial_resources;
CREATE TRIGGER trg_editorial_resources_set_updated_at
  BEFORE UPDATE ON public.editorial_resources
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_set_updated_at();

-- 3. Table des revues humaines séparées (BR-06 / BR-07 / BR-11)
CREATE TABLE IF NOT EXISTS public.validation_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id uuid NOT NULL REFERENCES public.editorial_resources(id) ON DELETE CASCADE,
  version text NOT NULL CHECK (char_length(trim(version)) BETWEEN 1 AND 32),
  track public.isp_review_track NOT NULL,
  outcome public.isp_review_outcome NOT NULL,
  reviewer_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  actor_type text NOT NULL DEFAULT 'HUMAN_REVIEWER' CHECK (actor_type = 'HUMAN_REVIEWER'),
  reason text NULL,
  recommended_target_status public.isp_editorial_status NULL CHECK (
    recommended_target_status IS NULL
    OR recommended_target_status IN ('REVISION_REQUIRED', 'ARCHIVED')
  ),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_validation_reviews_rejection_reason CHECK (
    outcome <> 'REJECTED'::public.isp_review_outcome
    OR (reason IS NOT NULL AND char_length(trim(reason)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_validation_reviews_resource_version
  ON public.validation_reviews (resource_id, version);

-- 4. Garde-fous SQL : immuabilité PUBLISHED (BR-09), double validation (BR-06/07), audit (BR-16)
CREATE OR REPLACE FUNCTION public.isp_enforce_editorial_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  has_scientific boolean;
  has_pedagogical boolean;
  has_rejection boolean;
  audit_action_name text;
BEGIN
  IF OLD.status IN ('PUBLISHED'::public.isp_editorial_status, 'ARCHIVED'::public.isp_editorial_status) THEN
    IF NEW.title_fr IS DISTINCT FROM OLD.title_fr
       OR NEW.title_ar IS DISTINCT FROM OLD.title_ar
       OR NEW.summary_fr IS DISTINCT FROM OLD.summary_fr
       OR NEW.summary_ar IS DISTINCT FROM OLD.summary_ar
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
          SELECT 1 FROM public.validation_reviews vr
          WHERE vr.resource_id = NEW.id
            AND vr.version = NEW.version
            AND vr.track = 'SCIENTIFIC'::public.isp_review_track
            AND vr.outcome = 'APPROVED'::public.isp_review_outcome
            AND vr.actor_type = 'HUMAN_REVIEWER'
        ),
        EXISTS (
          SELECT 1 FROM public.validation_reviews vr
          WHERE vr.resource_id = NEW.id
            AND vr.version = NEW.version
            AND vr.track = 'PEDAGOGICAL'::public.isp_review_track
            AND vr.outcome = 'APPROVED'::public.isp_review_outcome
            AND vr.actor_type = 'HUMAN_REVIEWER'
        ),
        EXISTS (
          SELECT 1 FROM public.validation_reviews vr
          WHERE vr.resource_id = NEW.id
            AND vr.version = NEW.version
            AND vr.outcome = 'REJECTED'::public.isp_review_outcome
        )
      INTO has_scientific, has_pedagogical, has_rejection;

      IF has_rejection OR NOT has_scientific OR NOT has_pedagogical THEN
        RAISE EXCEPTION 'BR-06 / BR-07: Separate human SCIENTIFIC and PEDAGOGICAL approvals without REJECTED review are required'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF NEW.status IN ('REVISION_REQUIRED'::public.isp_editorial_status, 'SUSPENDED'::public.isp_editorial_status, 'UPDATE_NEEDED'::public.isp_editorial_status, 'ARCHIVED'::public.isp_editorial_status)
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

DROP TRIGGER IF EXISTS trg_editorial_resources_enforce_transition ON public.editorial_resources;
CREATE TRIGGER trg_editorial_resources_enforce_transition
  BEFORE UPDATE ON public.editorial_resources
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_enforce_editorial_transition();

CREATE OR REPLACE FUNCTION public.isp_audit_validation_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  INSERT INTO public.audit_logs (
    actor_user_id,
    actor_role,
    actor_type,
    action,
    target_type,
    target_id,
    reason,
    metadata
  )
  VALUES (
    NEW.reviewer_id,
    CASE
      WHEN NEW.track = 'SCIENTIFIC'::public.isp_review_track THEN 'RELECTEUR_SCIENTIFIQUE'::public.isp_role
      ELSE 'RELECTEUR_PEDAGOGIQUE'::public.isp_role
    END,
    'HUMAN_USER',
    'VALIDATION_REVIEW_RECORDED',
    'editorial_resource',
    NEW.resource_id::text,
    NEW.reason,
    jsonb_build_object(
      'reviewId', NEW.id::text,
      'track', NEW.track::text,
      'outcome', NEW.outcome::text,
      'version', NEW.version
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validation_reviews_audit ON public.validation_reviews;
CREATE TRIGGER trg_validation_reviews_audit
  AFTER INSERT ON public.validation_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_audit_validation_review();

-- 5. Politiques Row Level Security (moindre privilège sur les 6 rôles)
ALTER TABLE public.editorial_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.editorial_resources FORCE ROW LEVEL SECURITY;

ALTER TABLE public.validation_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.validation_reviews FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.editorial_resources FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.validation_reviews FROM PUBLIC, anon;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.validation_reviews FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.editorial_resources TO authenticated;
GRANT SELECT, INSERT ON TABLE public.validation_reviews TO authenticated;

-- Lecture editorial_resources :
-- - APPRENANT : uniquement PUBLISHED et UPDATE_NEEDED (SUSPENDED immédiatement masqué)
-- - AUTEUR : ses propres ressources + ressources publiées
-- - RELECTEUR_SCIENTIFIQUE / RELECTEUR_PEDAGOGIQUE / RESPONSABLE_EDITORIAL / ADMINISTRATEUR : toutes les ressources
DROP POLICY IF EXISTS editorial_resources_select_by_role ON public.editorial_resources;
CREATE POLICY editorial_resources_select_by_role
  ON public.editorial_resources
  FOR SELECT
  TO authenticated
  USING (
    status IN ('PUBLISHED'::public.isp_editorial_status, 'UPDATE_NEEDED'::public.isp_editorial_status)
    OR (
      author_user_id = public.isp_current_user_id()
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
  );

-- Création editorial_resources : AUTEUR, RESPONSABLE_EDITORIAL, ADMINISTRATEUR (statut initial DRAFT)
DROP POLICY IF EXISTS editorial_resources_insert_author_or_lead ON public.editorial_resources;
CREATE POLICY editorial_resources_insert_author_or_lead
  ON public.editorial_resources
  FOR INSERT
  TO authenticated
  WITH CHECK (
    status = 'DRAFT'::public.isp_editorial_status
    AND author_user_id = public.isp_current_user_id()
    AND public.isp_current_user_has_any_role(
      ARRAY['AUTEUR', 'RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    )
  );

-- Mise à jour editorial_resources :
-- - AUTEUR uniquement sur ses propres DRAFT / REVISION_REQUIRED (et soumission vers IN_REVIEW)
-- - RESPONSABLE_EDITORIAL / ADMINISTRATEUR sur le cycle éditorial complet
DROP POLICY IF EXISTS editorial_resources_update_by_role ON public.editorial_resources;
CREATE POLICY editorial_resources_update_by_role
  ON public.editorial_resources
  FOR UPDATE
  TO authenticated
  USING (
    (
      author_user_id = public.isp_current_user_id()
      AND public.isp_current_user_has_role('AUTEUR'::public.isp_role)
      AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)
    )
    OR public.isp_current_user_has_any_role(
      ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    )
  )
  WITH CHECK (
    (
      author_user_id = public.isp_current_user_id()
      AND public.isp_current_user_has_role('AUTEUR'::public.isp_role)
      AND status IN (
        'DRAFT'::public.isp_editorial_status,
        'IN_REVIEW'::public.isp_editorial_status,
        'REVISION_REQUIRED'::public.isp_editorial_status
      )
    )
    OR public.isp_current_user_has_any_role(
      ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    )
  );

-- Suppression physique réservée uniquement à ADMINISTRATEUR sur un brouillon DRAFT
DROP POLICY IF EXISTS editorial_resources_delete_admin_draft_only ON public.editorial_resources;
CREATE POLICY editorial_resources_delete_admin_draft_only
  ON public.editorial_resources
  FOR DELETE
  TO authenticated
  USING (
    status = 'DRAFT'::public.isp_editorial_status
    AND public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  );

-- Politiques RLS : validation_reviews (piste scientifique vs pédagogique strictement séparée)
DROP POLICY IF EXISTS validation_reviews_select_editorial_roles ON public.validation_reviews;
CREATE POLICY validation_reviews_select_editorial_roles
  ON public.validation_reviews
  FOR SELECT
  TO authenticated
  USING (
    public.isp_current_user_has_any_role(
      ARRAY[
        'AUTEUR',
        'RELECTEUR_SCIENTIFIQUE',
        'RELECTEUR_PEDAGOGIQUE',
        'RESPONSABLE_EDITORIAL',
        'ADMINISTRATEUR'
      ]::public.isp_role[]
    )
  );

DROP POLICY IF EXISTS validation_reviews_insert_track_role ON public.validation_reviews;
CREATE POLICY validation_reviews_insert_track_role
  ON public.validation_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    reviewer_id = public.isp_current_user_id()
    AND actor_type = 'HUMAN_REVIEWER'
    AND (
      (
        track = 'SCIENTIFIC'::public.isp_review_track
        AND public.isp_current_user_has_role('RELECTEUR_SCIENTIFIQUE'::public.isp_role)
      )
      OR (
        track = 'PEDAGOGICAL'::public.isp_review_track
        AND public.isp_current_user_has_role('RELECTEUR_PEDAGOGIQUE'::public.isp_role)
      )
    )
  );
