-- ============================================================================
-- ISP-Learn — J2 Phase 1 : Socle RBAC (6 rôles) & Profils utilisateurs minimaux
-- Références : ADR-001, D-18 / BR-15 (zéro donnée patient réelle)
-- Standard PostgreSQL (auth.uid() isolé dans isp_current_user_id pour portabilité)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Les 6 rôles officiels ISP-Learn
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'isp_role' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.isp_role AS ENUM (
      'APPRENANT',
      'AUTEUR',
      'RELECTEUR_SCIENTIFIQUE',
      'RELECTEUR_PEDAGOGIQUE',
      'RESPONSABLE_EDITORIAL',
      'ADMINISTRATEUR'
    );
  END IF;
END
$$;

-- 2. Profil utilisateur minimal (D-18 / BR-15 : aucune donnée patient, aucun NIN/CNAS)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 120),
  preferred_locale text NOT NULL DEFAULT 'fr' CHECK (preferred_locale IN ('fr', 'ar')),
  professional_cadre text NULL CHECK (professional_cadre IS NULL OR char_length(trim(professional_cadre)) <= 120),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.user_profiles IS
  'Profils utilisateurs minimaux ISP-Learn (RBAC et préférences). Zéro donnée patient réelle (D-18 / BR-15).';

-- 3. Attributions explicites des 6 rôles par utilisateur
CREATE TABLE IF NOT EXISTS public.user_role_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  role public.isp_role NOT NULL,
  assigned_by uuid NULL REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  assigned_reason text NULL CHECK (assigned_reason IS NULL OR char_length(trim(assigned_reason)) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_role_assignments_user_role UNIQUE (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_role_assignments_user_id
  ON public.user_role_assignments (user_id);

CREATE INDEX IF NOT EXISTS idx_user_role_assignments_role
  ON public.user_role_assignments (role);

-- 4. Fonctions utilitaires standardisées (isolation auth.uid() & search_path durci)
CREATE OR REPLACE FUNCTION public.isp_current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
  SELECT auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.isp_has_role(target_user_id uuid, target_role public.isp_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_role_assignments ura
    JOIN public.user_profiles up ON up.id = ura.user_id
    WHERE ura.user_id = target_user_id
      AND ura.role = target_role
      AND up.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.isp_current_user_has_role(target_role public.isp_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT COALESCE(
    public.isp_has_role(public.isp_current_user_id(), target_role),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.isp_current_user_has_any_role(target_roles public.isp_role[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_role_assignments ura
    JOIN public.user_profiles up ON up.id = ura.user_id
    WHERE ura.user_id = public.isp_current_user_id()
      AND ura.role = ANY(target_roles)
      AND up.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.isp_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_set_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_set_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_set_updated_at();

-- Empêche un utilisateur non administrateur de modifier son propre flag is_active
CREATE OR REPLACE FUNCTION public.isp_guard_user_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active
     AND NOT public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role) THEN
    RAISE EXCEPTION 'Only ADMINISTRATEUR may modify user_profiles.is_active'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_profiles_guard_update ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_guard_update
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_guard_user_profile_update();

-- Provisionnement minimal lors de la création d'un compte auth : rôle APPRENANT par défaut
CREATE OR REPLACE FUNCTION public.isp_handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
  derived_name text;
BEGIN
  derived_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Apprenant ISP-Learn'
  );

  INSERT INTO public.user_profiles (id, display_name, preferred_locale)
  VALUES (
    NEW.id,
    left(derived_name, 120),
    CASE
      WHEN (NEW.raw_user_meta_data ->> 'preferred_locale') IN ('fr', 'ar')
        THEN NEW.raw_user_meta_data ->> 'preferred_locale'
      ELSE 'fr'
    END
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_role_assignments (user_id, role, assigned_reason)
  VALUES (NEW.id, 'APPRENANT'::public.isp_role, 'Attribution initiale par défaut (moindre privilège)')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auth_users_provision_isp_profile ON auth.users;
CREATE TRIGGER trg_auth_users_provision_isp_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_handle_new_auth_user();

-- 5. Durcissement des droits & Row Level Security (DENY ALL par défaut)
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.user_role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_role_assignments FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_profiles FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.user_role_assignments FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE ON TABLE public.user_profiles TO authenticated;
GRANT DELETE ON TABLE public.user_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_role_assignments TO authenticated;

-- Politiques RLS : user_profiles
DROP POLICY IF EXISTS user_profiles_select_self_or_governance ON public.user_profiles;
CREATE POLICY user_profiles_select_self_or_governance
  ON public.user_profiles
  FOR SELECT
  TO authenticated
  USING (
    id = public.isp_current_user_id()
    OR public.isp_current_user_has_any_role(
      ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    )
  );

DROP POLICY IF EXISTS user_profiles_insert_self_or_admin ON public.user_profiles;
CREATE POLICY user_profiles_insert_self_or_admin
  ON public.user_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    id = public.isp_current_user_id()
    OR public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  );

DROP POLICY IF EXISTS user_profiles_update_self_or_admin ON public.user_profiles;
CREATE POLICY user_profiles_update_self_or_admin
  ON public.user_profiles
  FOR UPDATE
  TO authenticated
  USING (
    id = public.isp_current_user_id()
    OR public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  )
  WITH CHECK (
    id = public.isp_current_user_id()
    OR public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  );

DROP POLICY IF EXISTS user_profiles_delete_admin_only ON public.user_profiles;
CREATE POLICY user_profiles_delete_admin_only
  ON public.user_profiles
  FOR DELETE
  TO authenticated
  USING (
    public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  );

-- Politiques RLS : user_role_assignments (mutation exclusivement ADMINISTRATEUR)
DROP POLICY IF EXISTS user_role_assignments_select_self_or_governance ON public.user_role_assignments;
CREATE POLICY user_role_assignments_select_self_or_governance
  ON public.user_role_assignments
  FOR SELECT
  TO authenticated
  USING (
    user_id = public.isp_current_user_id()
    OR public.isp_current_user_has_any_role(
      ARRAY['RESPONSABLE_EDITORIAL', 'ADMINISTRATEUR']::public.isp_role[]
    )
  );

DROP POLICY IF EXISTS user_role_assignments_insert_admin_only ON public.user_role_assignments;
CREATE POLICY user_role_assignments_insert_admin_only
  ON public.user_role_assignments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  );

DROP POLICY IF EXISTS user_role_assignments_update_admin_only ON public.user_role_assignments;
CREATE POLICY user_role_assignments_update_admin_only
  ON public.user_role_assignments
  FOR UPDATE
  TO authenticated
  USING (
    public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  )
  WITH CHECK (
    public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  );

DROP POLICY IF EXISTS user_role_assignments_delete_admin_only ON public.user_role_assignments;
CREATE POLICY user_role_assignments_delete_admin_only
  ON public.user_role_assignments
  FOR DELETE
  TO authenticated
  USING (
    public.isp_current_user_has_role('ADMINISTRATEUR'::public.isp_role)
  );
