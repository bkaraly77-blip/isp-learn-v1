-- ============================================================================
-- ISP-Learn — RLS RBAC (6 rôles) & Indexation sur public.editorial_assessments
-- Aligne public.editorial_assessments sur les helpers et politiques de
-- 202612100003_editorial_rbac_foundation.sql tout en préservant la lecture
-- publique (anon) du catalogue PUBLISHED / UPDATE_NEEDED.
-- ============================================================================

-- 1. Index de performance pour RLS & clés étrangères
CREATE INDEX IF NOT EXISTS idx_editorial_assessments_status
  ON public.editorial_assessments (status);

CREATE INDEX IF NOT EXISTS idx_editorial_assessments_resource_id
  ON public.editorial_assessments (resource_id);

CREATE INDEX IF NOT EXISTS idx_editorial_assessments_learning_path_id
  ON public.editorial_assessments (learning_path_id);

-- 2. Mise à jour automatique de updated_at (requis pour la synchro incrémentale)
DROP TRIGGER IF EXISTS trg_editorial_assessments_set_updated_at ON public.editorial_assessments;
CREATE TRIGGER trg_editorial_assessments_set_updated_at
  BEFORE UPDATE ON public.editorial_assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_set_updated_at();

-- 3. Durcissement des privilèges & activation stricte de RLS
ALTER TABLE public.editorial_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.editorial_assessments FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.editorial_assessments FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.editorial_assessments TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.editorial_assessments TO authenticated;

-- Remplace l'ancienne politique générique TO public pour éviter le cumul de politiques permissives
DROP POLICY IF EXISTS "Public read published assessments" ON public.editorial_assessments;

-- Lecture publique (anon) : uniquement PUBLISHED et UPDATE_NEEDED (syncPublishedCatalogToLocalDb)
DROP POLICY IF EXISTS editorial_assessments_select_public_published ON public.editorial_assessments;
CREATE POLICY editorial_assessments_select_public_published
  ON public.editorial_assessments
  FOR SELECT
  TO anon
  USING (status IN ('PUBLISHED', 'UPDATE_NEEDED'));

-- Lecture authentifiée :
-- - APPRENANT : uniquement PUBLISHED et UPDATE_NEEDED (SUSPENDED/DRAFT/IN_REVIEW masqués)
-- - 5 rôles éditoriaux (AUTEUR, RELECTEUR_SCIENTIFIQUE, RELECTEUR_PEDAGOGIQUE,
--   RESPONSABLE_EDITORIAL, ADMINISTRATEUR) : tous les statuts (y compris DRAFT / IN_REVIEW)
DROP POLICY IF EXISTS editorial_assessments_select_by_role ON public.editorial_assessments;
CREATE POLICY editorial_assessments_select_by_role
  ON public.editorial_assessments
  FOR SELECT
  TO authenticated
  USING (
    status IN ('PUBLISHED', 'UPDATE_NEEDED')
    OR (SELECT public.isp_current_user_has_any_role(
      ARRAY[
        'AUTEUR',
        'RELECTEUR_SCIENTIFIQUE',
        'RELECTEUR_PEDAGOGIQUE',
        'RESPONSABLE_EDITORIAL',
        'ADMINISTRATEUR'
      ]::public.isp_role[]
    ))
  );

-- Création : AUTEUR, RESPONSABLE_EDITORIAL, ADMINISTRATEUR (statut initial DRAFT)
DROP POLICY IF EXISTS editorial_assessments_insert_author_or_lead ON public.editorial_assessments;
CREATE POLICY editorial_assessments_insert_author_or_lead
  ON public.editorial_assessments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    status = 'DRAFT'
    AND (SELECT public.isp_current_user_has_any_role(
      ARRAY['AUTEUR', 'RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    ))
  );

-- Mise à jour :
-- - AUTEUR : uniquement sur DRAFT / REVISION_REQUIRED (soumission autorisée vers IN_REVIEW, jamais PUBLISHED)
-- - RESPONSABLE_EDITORIAL / ADMINISTRATEUR : cycle éditorial complet
DROP POLICY IF EXISTS editorial_assessments_update_by_role ON public.editorial_assessments;
CREATE POLICY editorial_assessments_update_by_role
  ON public.editorial_assessments
  FOR UPDATE
  TO authenticated
  USING (
    (
      (SELECT public.isp_current_user_has_role('AUTEUR'::public.isp_role))
      AND status IN ('DRAFT', 'REVISION_REQUIRED')
    )
    OR (SELECT public.isp_current_user_has_any_role(
      ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    ))
  )
  WITH CHECK (
    (
      (SELECT public.isp_current_user_has_role('AUTEUR'::public.isp_role))
      AND status IN ('DRAFT', 'IN_REVIEW', 'REVISION_REQUIRED')
    )
    OR (SELECT public.isp_current_user_has_any_role(
      ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    ))
  );

-- Suppression physique réservée uniquement à ADMINISTRATEUR sur un brouillon DRAFT
DROP POLICY IF EXISTS editorial_assessments_delete_admin_draft_only ON public.editorial_assessments;
CREATE POLICY editorial_assessments_delete_admin_draft_only
  ON public.editorial_assessments
  FOR DELETE
  TO authenticated
  USING (
    status = 'DRAFT'
    AND (SELECT public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role))
  );
