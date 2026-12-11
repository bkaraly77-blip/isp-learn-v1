-- ============================================================================
-- ISP-Learn — J2 : Tables Outbox Sync (ADR-002)
-- Tables : sync_applied_mutations, user_preferences, reading_positions,
--          learning_events, assessment_attempts, favorites_and_plans
-- Références : ADR-002, D-18 / BR-15 (zéro donnée patient), BR-04, BR-05, BR-13
-- ============================================================================

-- 1. Journal d'idempotence serveur (ADR-002 §5.1)
CREATE TABLE IF NOT EXISTS public.sync_applied_mutations (
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  idempotency_key uuid NOT NULL,
  entity_store text NOT NULL CHECK (
    entity_store IN (
      'user_preferences',
      'reading_positions',
      'learning_events',
      'assessment_attempts',
      'favorites_and_plans'
    )
  ),
  entity_id text NOT NULL CHECK (char_length(trim(entity_id)) BETWEEN 1 AND 256),
  operation text NOT NULL CHECK (operation IN ('CREATE', 'UPDATE', 'DELETE')),
  server_revision text NOT NULL CHECK (char_length(trim(server_revision)) BETWEEN 1 AND 128),
  applied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_sync_applied_mutations_user_applied_at
  ON public.sync_applied_mutations (user_id, applied_at DESC);

ALTER TABLE public.sync_applied_mutations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_applied_mutations FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.sync_applied_mutations FROM PUBLIC, anon;
GRANT SELECT, INSERT ON TABLE public.sync_applied_mutations TO authenticated;

DROP POLICY IF EXISTS sync_applied_mutations_select_own ON public.sync_applied_mutations;
CREATE POLICY sync_applied_mutations_select_own
  ON public.sync_applied_mutations
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS sync_applied_mutations_insert_own ON public.sync_applied_mutations;
CREATE POLICY sync_applied_mutations_insert_own
  ON public.sync_applied_mutations
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

-- 2. Préférences utilisateur synchronisées (ADR-002 §6 — LWW sur updated_at)
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  entity_id text NOT NULL DEFAULT 'default' CHECK (entity_id = 'default'),
  language text NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'ar')),
  theme text NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  font_scale text NOT NULL DEFAULT 'md' CHECK (font_scale IN ('sm', 'md', 'lg', 'xl')),
  reduced_motion_override boolean NOT NULL DEFAULT false,
  search_history_enabled boolean NOT NULL DEFAULT false,
  onboarding_completed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz NULL,
  server_revision text NOT NULL CHECK (char_length(trim(server_revision)) BETWEEN 1 AND 128),
  server_updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_preferences FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_preferences TO authenticated;

DROP POLICY IF EXISTS user_preferences_select_own ON public.user_preferences;
CREATE POLICY user_preferences_select_own
  ON public.user_preferences
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_preferences_insert_own ON public.user_preferences;
CREATE POLICY user_preferences_insert_own
  ON public.user_preferences
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_preferences_update_own ON public.user_preferences;
CREATE POLICY user_preferences_update_own
  ON public.user_preferences
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 3. Positions de lecture (BR-04 — Max-Recency LWW sur last_opened_at)
CREATE TABLE IF NOT EXISTS public.reading_positions (
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  resource_id text NOT NULL CHECK (char_length(trim(resource_id)) BETWEEN 1 AND 256),
  section_id text NULL CHECK (section_id IS NULL OR char_length(trim(section_id)) >= 1),
  scroll_percent double precision NOT NULL CHECK (scroll_percent >= 0 AND scroll_percent <= 100),
  last_opened_at timestamptz NOT NULL,
  deleted_at timestamptz NULL,
  server_revision text NOT NULL CHECK (char_length(trim(server_revision)) BETWEEN 1 AND 128),
  server_updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, resource_id)
);

CREATE INDEX IF NOT EXISTS idx_reading_positions_user_server_updated
  ON public.reading_positions (user_id, server_updated_at DESC);

ALTER TABLE public.reading_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_positions FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.reading_positions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.reading_positions TO authenticated;

DROP POLICY IF EXISTS reading_positions_select_own ON public.reading_positions;
CREATE POLICY reading_positions_select_own
  ON public.reading_positions
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS reading_positions_insert_own ON public.reading_positions;
CREATE POLICY reading_positions_insert_own
  ON public.reading_positions
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS reading_positions_update_own ON public.reading_positions;
CREATE POLICY reading_positions_update_own
  ON public.reading_positions
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 4. Journal d'événements d'apprentissage (append-only, union par id)
CREATE TABLE IF NOT EXISTS public.learning_events (
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (char_length(trim(id)) BETWEEN 1 AND 256),
  resource_id text NOT NULL CHECK (char_length(trim(resource_id)) BETWEEN 1 AND 256),
  learning_path_id text NULL CHECK (learning_path_id IS NULL OR char_length(trim(learning_path_id)) >= 1),
  type text NOT NULL CHECK (
    type IN (
      'RESOURCE_STARTED',
      'RESOURCE_COMPLETED',
      'RESOURCE_RESET',
      'ASSESSMENT_SUBMITTED'
    )
  ),
  score_percent double precision NULL CHECK (score_percent IS NULL OR (score_percent >= 0 AND score_percent <= 100)),
  occurred_at timestamptz NOT NULL,
  server_updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_learning_events_user_server_updated
  ON public.learning_events (user_id, server_updated_at DESC);

ALTER TABLE public.learning_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.learning_events FROM PUBLIC, anon;
GRANT SELECT, INSERT ON TABLE public.learning_events TO authenticated;

DROP POLICY IF EXISTS learning_events_select_own ON public.learning_events;
CREATE POLICY learning_events_select_own
  ON public.learning_events
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS learning_events_insert_own ON public.learning_events;
CREATE POLICY learning_events_insert_own
  ON public.learning_events
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

-- 5. Tentatives d'évaluation formative (append-only, BR-13 is_certifying = false)
CREATE TABLE IF NOT EXISTS public.assessment_attempts (
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (char_length(trim(id)) BETWEEN 1 AND 256),
  assessment_id text NOT NULL CHECK (char_length(trim(assessment_id)) BETWEEN 1 AND 256),
  resource_id text NULL CHECK (resource_id IS NULL OR char_length(trim(resource_id)) >= 1),
  learning_path_id text NULL CHECK (learning_path_id IS NULL OR char_length(trim(learning_path_id)) >= 1),
  answers jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(answers) = 'array'),
  score_percent double precision NOT NULL CHECK (score_percent >= 0 AND score_percent <= 100),
  passed_formative_threshold boolean NOT NULL,
  is_certifying boolean NOT NULL DEFAULT false CHECK (is_certifying = false),
  completed_at timestamptz NOT NULL,
  server_updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_assessment_attempts_user_server_updated
  ON public.assessment_attempts (user_id, server_updated_at DESC);

ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_attempts FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.assessment_attempts FROM PUBLIC, anon;
GRANT SELECT, INSERT ON TABLE public.assessment_attempts TO authenticated;

DROP POLICY IF EXISTS assessment_attempts_select_own ON public.assessment_attempts;
CREATE POLICY assessment_attempts_select_own
  ON public.assessment_attempts
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS assessment_attempts_insert_own ON public.assessment_attempts;
CREATE POLICY assessment_attempts_insert_own
  ON public.assessment_attempts
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

-- 6. Favoris, notes personnelles et programme hebdomadaire (tombstones deleted_at, BR-05)
CREATE TABLE IF NOT EXISTS public.favorites_and_plans (
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (char_length(trim(id)) BETWEEN 1 AND 256),
  entry_type text NOT NULL CHECK (entry_type IN ('FAVORITE', 'NOTE', 'WEEKLY_PLAN')),
  resource_id text NULL CHECK (resource_id IS NULL OR char_length(trim(resource_id)) >= 1),
  learning_path_id text NULL CHECK (learning_path_id IS NULL OR char_length(trim(learning_path_id)) >= 1),
  body text NULL CHECK (body IS NULL OR char_length(trim(body)) >= 1),
  week_iso text NULL CHECK (week_iso IS NULL OR char_length(trim(week_iso)) >= 1),
  label text NULL CHECK (label IS NULL OR char_length(trim(label)) >= 1),
  planned_minutes integer NULL CHECK (planned_minutes IS NULL OR planned_minutes >= 0),
  status text NULL CHECK (status IS NULL OR status IN ('PLANNED', 'DONE', 'SKIPPED')),
  is_optional boolean NULL CHECK (is_optional IS NULL OR is_optional = true),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz NULL,
  server_revision text NOT NULL CHECK (char_length(trim(server_revision)) BETWEEN 1 AND 128),
  server_updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_and_plans_user_server_updated
  ON public.favorites_and_plans (user_id, server_updated_at DESC);

ALTER TABLE public.favorites_and_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites_and_plans FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.favorites_and_plans FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.favorites_and_plans TO authenticated;

DROP POLICY IF EXISTS favorites_and_plans_select_own ON public.favorites_and_plans;
CREATE POLICY favorites_and_plans_select_own
  ON public.favorites_and_plans
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS favorites_and_plans_insert_own ON public.favorites_and_plans;
CREATE POLICY favorites_and_plans_insert_own
  ON public.favorites_and_plans
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS favorites_and_plans_update_own ON public.favorites_and_plans;
CREATE POLICY favorites_and_plans_update_own
  ON public.favorites_and_plans
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);
