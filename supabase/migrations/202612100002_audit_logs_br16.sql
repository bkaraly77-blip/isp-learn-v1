-- ============================================================================
-- ISP-Learn — J2 Phase 1 : Journal d'audit immuable (BR-16)
-- Append-only strict : aucune modification ni suppression autorisée côté DB/RLS.
-- Zéro donnée patient réelle (D-18 / BR-15).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NULL REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  actor_role public.isp_role NULL,
  actor_type text NOT NULL DEFAULT 'HUMAN_USER' CHECK (
    actor_type IN ('HUMAN_USER', 'SYSTEM', 'AI_ASSISTANT', 'N8N_AUTOMATION')
  ),
  action text NOT NULL CHECK (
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
      'ADMIN_ACCESS'
    )
  ),
  target_type text NOT NULL CHECK (char_length(trim(target_type)) BETWEEN 1 AND 80),
  target_id text NOT NULL CHECK (char_length(trim(target_id)) BETWEEN 1 AND 128),
  reason text NULL CHECK (reason IS NULL OR char_length(trim(reason)) <= 1000),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.audit_logs IS
  'Journal d’audit immuable (BR-16). Append-only : UPDATE et DELETE strictement interdits.';

CREATE INDEX IF NOT EXISTS idx_audit_logs_occurred_at
  ON public.audit_logs (occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_user_id
  ON public.audit_logs (actor_user_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
  ON public.audit_logs (action);

-- Niveau 1 d'immuabilité : Trigger bloquant toute tentative UPDATE / DELETE / TRUNCATE
CREATE OR REPLACE FUNCTION public.isp_forbid_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'BR-16: audit_logs is append-only; UPDATE and DELETE are forbidden'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_forbid_update_delete ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_forbid_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_forbid_audit_log_mutation();

-- Niveau 2 d'immuabilité : Révocation SQL explicite des privilèges mutatifs
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.audit_logs TO authenticated;

-- Niveau 3 d'immuabilité : RLS stricte (lecture gouvernance uniquement, zéro policy UPDATE/DELETE)
DROP POLICY IF EXISTS audit_logs_select_governance_only ON public.audit_logs;
CREATE POLICY audit_logs_select_governance_only
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    public.isp_current_user_has_any_role(
      ARRAY['ADMINISTRATEUR', 'RESPONSABLE_EDITORIAL']::public.isp_role[]
    )
  );

-- Insertion directe depuis un client authentifié limitée à ses propres événements d'authentification/profil
DROP POLICY IF EXISTS audit_logs_insert_self_auth_events ON public.audit_logs;
CREATE POLICY audit_logs_insert_self_auth_events
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_user_id = public.isp_current_user_id()
    AND actor_type = 'HUMAN_USER'
    AND action IN ('AUTH_SIGN_IN', 'AUTH_SIGN_OUT', 'PROFILE_UPDATED')
  );

-- Journalisation automatique BR-16 lors des attributions et révocations de rôles
CREATE OR REPLACE FUNCTION public.isp_audit_role_assignment_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  effective_actor uuid;
BEGIN
  effective_actor := COALESCE(public.isp_current_user_id(), NEW.assigned_by);

  IF TG_OP = 'INSERT' THEN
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
      effective_actor,
      CASE
        WHEN public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
          THEN 'ADMINISTRATEUR'::public.isp_role
        ELSE NULL
      END,
      CASE WHEN effective_actor IS NULL THEN 'SYSTEM' ELSE 'HUMAN_USER' END,
      'ROLE_ASSIGNED',
      'user_role_assignment',
      NEW.user_id::text,
      NEW.assigned_reason,
      jsonb_build_object('role', NEW.role::text, 'assignmentId', NEW.id::text)
    );
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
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
      public.isp_current_user_id(),
      CASE
        WHEN public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
          THEN 'ADMINISTRATEUR'::public.isp_role
        ELSE NULL
      END,
      CASE WHEN public.isp_current_user_id() IS NULL THEN 'SYSTEM' ELSE 'HUMAN_USER' END,
      'ROLE_REVOKED',
      'user_role_assignment',
      OLD.user_id::text,
      OLD.assigned_reason,
      jsonb_build_object('role', OLD.role::text, 'assignmentId', OLD.id::text)
    );
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_role_assignments_audit ON public.user_role_assignments;
CREATE TRIGGER trg_user_role_assignments_audit
  AFTER INSERT OR DELETE ON public.user_role_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_audit_role_assignment_change();
