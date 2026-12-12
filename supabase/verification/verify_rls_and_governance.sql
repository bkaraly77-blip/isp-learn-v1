-- ============================================================================
-- ISP-Learn — J2 Phase 6 : Kit de vérification SQL / RLS & Gouvernance (BR-06..16)
-- Script non destructif (encapsulé dans BEGIN; ... ROLLBACK;) à exécuter sur une
-- instance PostgreSQL / Supabase réelle après application des 6 migrations :
--   202612100001_roles_and_profiles.sql
--   202612100002_audit_logs_br16.sql
--   202612100003_editorial_rbac_foundation.sql
--   202612100004_scientific_watch_n8n_br11.sql
--   202612100005_rag_document_chunks.sql
--   202612100006_editorial_media_p1_and_governance.sql
--
-- Usage :
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/verification/verify_rls_and_governance.sql
--   (ou exécution complète dans Supabase SQL Editor en mode postgres/service_role)
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.isp_assert(condition boolean, failure_message text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT COALESCE(condition, false) THEN
    RAISE EXCEPTION 'VERIFICATION_FAILED: %', failure_message;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.isp_set_jwt_context(
  target_role text,
  target_user_id uuid DEFAULT NULL,
  actor_type_claim text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  claims_obj jsonb;
BEGIN
  IF target_role = 'anon' THEN
    PERFORM set_config('role', 'anon', true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claims', '{}', true);
    PERFORM set_config('app.isp_actor_type', '', true);
    RETURN;
  END IF;

  IF target_role = 'authenticated' THEN
    PERFORM set_config('role', 'authenticated', true);
    claims_obj := jsonb_build_object(
      'sub', target_user_id::text,
      'role', 'authenticated'
    );
    IF actor_type_claim IS NOT NULL THEN
      claims_obj := claims_obj || jsonb_build_object(
        'actor_type', actor_type_claim,
        'isp_technical_role', actor_type_claim
      );
      PERFORM set_config('app.isp_actor_type', actor_type_claim, true);
    ELSE
      PERFORM set_config('app.isp_actor_type', '', true);
    END IF;
    PERFORM set_config('request.jwt.claim.sub', target_user_id::text, true);
    PERFORM set_config('request.jwt.claims', claims_obj::text, true);
    RETURN;
  END IF;

  RAISE EXCEPTION 'Unsupported pg_temp.isp_set_jwt_context role: %', target_role;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.isp_reset_context()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('app.isp_actor_type', '', true);
END;
$$;

DO $$
DECLARE
  v_role_count integer;
  v_status_count integer;
  v_rls_table_count integer;

  v_apprenant_id uuid := '10000000-0000-4000-8000-000000000001'::uuid;
  v_auteur_1_id  uuid := '10000000-0000-4000-8000-000000000002'::uuid;
  v_auteur_2_id  uuid := '10000000-0000-4000-8000-000000000003'::uuid;
  v_sci_rev_id   uuid := '10000000-0000-4000-8000-000000000004'::uuid;
  v_ped_rev_id   uuid := '10000000-0000-4000-8000-000000000005'::uuid;
  v_lead_id      uuid := '10000000-0000-4000-8000-000000000006'::uuid;
  v_admin_id     uuid := '10000000-0000-4000-8000-000000000007'::uuid;
  v_n8n_uid      uuid := '10000000-0000-4000-8000-000000000008'::uuid;
  v_dual_rev_id  uuid := '10000000-0000-4000-8000-000000000009'::uuid;

  v_res_author1_id uuid;
  v_res_author2_id uuid;
  v_res_dual_id    uuid;
  v_watch_n8n_id   uuid;
  v_chunk_pub_id   uuid;
  v_audit_id       uuid;

  v_count          integer;
  v_blocked        boolean;
  v_status         public.isp_editorial_status;
BEGIN
  -- ==========================================================================
  -- 1. Pré-vérifications structurelles (6 rôles, 8 statuts, FORCE RLS sur 8 tables)
  -- ==========================================================================
  SELECT count(*)
  INTO v_role_count
  FROM pg_enum e
  JOIN pg_type t ON t.oid = e.enumtypid
  WHERE t.typnamespace = 'public'::regnamespace
    AND t.typname = 'isp_role'
    AND e.enumlabel IN (
      'APPRENANT',
      'AUTEUR',
      'RELECTEUR_SCIENTIFIQUE',
      'RELECTEUR_PEDAGOGIQUE',
      'RESPONSABLE_EDITORIAL',
      'ADMINISTRATEUR'
    );
  PERFORM pg_temp.isp_assert(v_role_count = 6, 'public.isp_role doit contenir exactement les 6 rôles officiels');

  SELECT count(*)
  INTO v_status_count
  FROM pg_enum e
  JOIN pg_type t ON t.oid = e.enumtypid
  WHERE t.typnamespace = 'public'::regnamespace
    AND t.typname = 'isp_editorial_status'
    AND e.enumlabel IN (
      'DRAFT',
      'IN_REVIEW',
      'REVISION_REQUIRED',
      'READY_FOR_PUBLICATION',
      'PUBLISHED',
      'UPDATE_NEEDED',
      'SUSPENDED',
      'ARCHIVED'
    );
  PERFORM pg_temp.isp_assert(v_status_count = 8, 'public.isp_editorial_status doit contenir exactement les 8 statuts officiels');

  SELECT count(*)
  INTO v_rls_table_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname IN (
      'user_profiles',
      'user_role_assignments',
      'audit_logs',
      'editorial_resources',
      'validation_reviews',
      'scientific_watch_items',
      'rag_document_chunks',
      'editorial_media_assets'
    )
    AND c.relrowsecurity = true
    AND c.relforcerowsecurity = true;
  PERFORM pg_temp.isp_assert(v_rls_table_count = 8, 'Les 8 tables protégées doivent avoir ENABLE + FORCE ROW LEVEL SECURITY');

  -- ==========================================================================
  -- 2. Provisionnement temporaire des acteurs de test (transaction annulée in fine)
  -- ==========================================================================
  INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_apprenant_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-apprenant@isp-learn.local', 'x', '{"display_name":"Verify Apprenant"}'::jsonb, now(), now()),
    (v_auteur_1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-auteur1@isp-learn.local',   'x', '{"display_name":"Verify Auteur 1"}'::jsonb, now(), now()),
    (v_auteur_2_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-auteur2@isp-learn.local',   'x', '{"display_name":"Verify Auteur 2"}'::jsonb, now(), now()),
    (v_sci_rev_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-scirev@isp-learn.local',    'x', '{"display_name":"Verify Relecteur Sci"}'::jsonb, now(), now()),
    (v_ped_rev_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-pedrev@isp-learn.local', 'x', '{"display_name":"Verify Relecteur Ped"}'::jsonb, now(), now()),
    (v_lead_id,      '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-lead@isp-learn.local',      'x', '{"display_name":"Verify Resp Editorial"}'::jsonb, now(), now()),
    (v_admin_id,     '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-admin@isp-learn.local',     'x', '{"display_name":"Verify Admin"}'::jsonb, now(), now()),
    (v_n8n_uid,      '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-n8n@isp-learn.local',       'x', '{"display_name":"Verify N8N Tech"}'::jsonb, now(), now()),
    (v_dual_rev_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'verify-dualrev@isp-learn.local',   'x', '{"display_name":"Verify Dual Rev"}'::jsonb, now(), now());

  -- Vérifie que le trigger trg_auth_users_provision_isp_profile a bien donné APPRENANT par défaut
  SELECT count(*) INTO v_count
  FROM public.user_role_assignments
  WHERE user_id = v_apprenant_id AND role = 'APPRENANT'::public.isp_role;
  PERFORM pg_temp.isp_assert(v_count = 1, 'Provisionnement initial doit attribuer APPRENANT par défaut');

  -- Attributions de rôles complémentaires pour les comptes de test
  INSERT INTO public.user_role_assignments (user_id, role, assigned_reason)
  VALUES
    (v_auteur_1_id, 'AUTEUR'::public.isp_role, 'Test vérification RLS'),
    (v_auteur_2_id, 'AUTEUR'::public.isp_role, 'Test vérification RLS'),
    (v_sci_rev_id,  'RELECTEUR_SCIENTIFIQUE'::public.isp_role, 'Test vérification RLS'),
    (v_ped_rev_id,  'RELECTEUR_PEDAGOGIQUE'::public.isp_role, 'Test vérification RLS'),
    (v_lead_id,     'RESPONSABLE_EDITORIAL'::public.isp_role, 'Test vérification RLS'),
    (v_admin_id,    'ADMINISTRATEUR'::public.isp_role, 'Test vérification RLS'),
    (v_dual_rev_id, 'RELECTEUR_SCIENTIFIQUE'::public.isp_role, 'Test anti-cumul BR-06/07'),
    (v_dual_rev_id, 'RELECTEUR_PEDAGOGIQUE'::public.isp_role, 'Test anti-cumul BR-06/07');

  -- ==========================================================================
  -- 3. Isolation du rôle anon (DENY ALL hors veille PUBLISHED)
  -- ==========================================================================
  PERFORM pg_temp.isp_set_jwt_context('anon');

  v_blocked := false;
  BEGIN
    PERFORM 1 FROM public.user_profiles LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'anon ne doit pas pouvoir lire user_profiles');

  v_blocked := false;
  BEGIN
    PERFORM 1 FROM public.audit_logs LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'anon ne doit pas pouvoir lire audit_logs');

  SELECT count(*) INTO v_count
  FROM public.editorial_resources
  WHERE status NOT IN (
    'PUBLISHED'::public.isp_editorial_status,
    'UPDATE_NEEDED'::public.isp_editorial_status
  );
  PERFORM pg_temp.isp_assert(
    v_count = 0,
    'anon ne doit jamais lire de ressources non publiées'
  );

  v_blocked := false;
  BEGIN
    PERFORM 1 FROM public.rag_document_chunks LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'anon ne doit pas pouvoir lire rag_document_chunks');

  PERFORM pg_temp.isp_reset_context();

  -- ==========================================================================
  -- 4. Rôle AUTEUR : création DRAFT, isolation entre auteurs, verrou publication
  -- ==========================================================================
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_auteur_1_id);

  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, summary_fr, body_markdown_fr, author_user_id
  )
  VALUES (
    'verify-hygiene-mains', '1.0.0', 'LESSON',
    'Hygiène des mains (Test RLS)', 'Résumé pédagogique test', 'Contenu test anonymisé', v_auteur_1_id
  )
  RETURNING id INTO v_res_author1_id;

  -- Un auteur ne peut pas passer son propre DRAFT directement en PUBLISHED
  v_blocked := false;
  BEGIN
    UPDATE public.editorial_resources
    SET status = 'PUBLISHED'::public.isp_editorial_status
    WHERE id = v_res_author1_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'AUTEUR ne doit pas pouvoir publier un brouillon');

  -- Un auteur ne peut pas enregistrer une revue de validation (ni s'auto-valider)
  v_blocked := false;
  BEGIN
    INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id)
    VALUES (v_res_author1_id, '1.0.0', 'SCIENTIFIC', 'APPROVED', v_auteur_1_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'AUTEUR ne doit pas pouvoir insérer dans validation_reviews');

  -- Passage légitime du DRAFT vers IN_REVIEW par son auteur
  UPDATE public.editorial_resources
  SET status = 'IN_REVIEW'::public.isp_editorial_status
  WHERE id = v_res_author1_id;

  -- Deuxième ressource créée par AUTEUR_2 (pour tester l'isolation inter-auteurs)
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_auteur_2_id);
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, summary_fr, author_user_id
  )
  VALUES (
    'verify-auteur2-secret-draft', '1.0.0', 'SHEET',
    'Brouillon privé Auteur 2', 'Résumé test', v_auteur_2_id
  )
  RETURNING id INTO v_res_author2_id;

  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_auteur_1_id);
  SELECT count(*) INTO v_count FROM public.editorial_resources WHERE id = v_res_author2_id;
  PERFORM pg_temp.isp_assert(v_count = 0, 'AUTEUR 1 ne doit pas voir le DRAFT d un autre AUTEUR');

  -- Un auteur ne peut pas lire audit_logs
  SELECT count(*) INTO v_count FROM public.audit_logs;
  PERFORM pg_temp.isp_assert(v_count = 0, 'AUTEUR ne doit pas voir les lignes audit_logs via RLS');

  PERFORM pg_temp.isp_reset_context();

  -- ==========================================================================
  -- 5. Rôle APPRENANT : isolation stricte, zéro accès brouillons / admin / audit
  -- ==========================================================================
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_apprenant_id);

  -- Voit uniquement son propre profil et ses propres rôles
  SELECT count(*) INTO v_count FROM public.user_profiles WHERE id <> v_apprenant_id;
  PERFORM pg_temp.isp_assert(v_count = 0, 'APPRENANT ne doit pas lire les profils des autres utilisateurs');

  -- Ne peut pas modifier son propre flag is_active
  v_blocked := false;
  BEGIN
    UPDATE public.user_profiles SET is_active = false WHERE id = v_apprenant_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'APPRENANT ne doit pas pouvoir modifier user_profiles.is_active');

  -- Ne peut pas s attribuer de rôle
  v_blocked := false;
  BEGIN
    INSERT INTO public.user_role_assignments (user_id, role)
    VALUES (v_apprenant_id, 'ADMINISTRATEUR'::public.isp_role);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'APPRENANT ne doit pas pouvoir insérer dans user_role_assignments');

  -- Ne voit aucun brouillon ni ressource IN_REVIEW
  SELECT count(*) INTO v_count
  FROM public.editorial_resources
  WHERE id IN (v_res_author1_id, v_res_author2_id);
  PERFORM pg_temp.isp_assert(v_count = 0, 'APPRENANT ne doit voir aucune ressource DRAFT ou IN_REVIEW');

  -- Ne peut pas forger une entrée audit_logs de gouvernance
  v_blocked := false;
  BEGIN
    INSERT INTO public.audit_logs (actor_user_id, actor_type, action, target_type, target_id)
    VALUES (v_apprenant_id, 'HUMAN_USER', 'ROLE_ASSIGNED', 'user_role_assignment', v_apprenant_id::text);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'APPRENANT ne doit pas pouvoir insérer une action ROLE_ASSIGNED dans audit_logs');

  -- Ne peut pas appeler isp_list_audit_logs()
  v_blocked := false;
  BEGIN
    PERFORM * FROM public.isp_list_audit_logs(NULL, 10);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'APPRENANT ne doit pas pouvoir exécuter isp_list_audit_logs()');

  PERFORM pg_temp.isp_reset_context();

  -- ==========================================================================
  -- 6. Double validation humaine (BR-06 / BR-07) & Séparation des relecteurs
  -- ==========================================================================
  -- 6.1 Tentative de publication avant toute revue par RESPONSABLE_EDITORIAL -> refus
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_lead_id);
  v_blocked := false;
  BEGIN
    UPDATE public.editorial_resources
    SET status = 'PUBLISHED'::public.isp_editorial_status
    WHERE id = v_res_author1_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-06/07 : Publication sans revue humaine doit être refusée');

  -- 6.2 RELECTEUR_SCIENTIFIQUE : peut valider SCIENTIFIC, bloqué sur PEDAGOGICAL
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_sci_rev_id);

  v_blocked := false;
  BEGIN
    INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id)
    VALUES (v_res_author1_id, '1.0.0', 'PEDAGOGICAL', 'APPROVED', v_sci_rev_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'RELECTEUR_SCIENTIFIQUE ne doit pas pouvoir soumettre une piste PEDAGOGICAL');

  INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, reason)
  VALUES (v_res_author1_id, '1.0.0', 'SCIENTIFIC', 'APPROVED', v_sci_rev_id, 'Validation scientifique conforme');

  -- 6.3 Tentative de publication avec une seule revue (SCIENTIFIC uniquement) -> refus
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_lead_id);
  v_blocked := false;
  BEGIN
    UPDATE public.editorial_resources
    SET status = 'PUBLISHED'::public.isp_editorial_status
    WHERE id = v_res_author1_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-06/07 : Publication avec une seule piste validée doit être refusée');

  -- 6.4 RELECTEUR_PEDAGOGIQUE : bloqué sur SCIENTIFIC, autorisé sur PEDAGOGICAL
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_ped_rev_id);

  v_blocked := false;
  BEGIN
    INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id)
    VALUES (v_res_author1_id, '1.0.0', 'SCIENTIFIC', 'APPROVED', v_ped_rev_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'RELECTEUR_PEDAGOGIQUE ne doit pas pouvoir soumettre une piste SCIENTIFIC');

  INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, reason)
  VALUES (v_res_author1_id, '1.0.0', 'PEDAGOGICAL', 'APPROVED', v_ped_rev_id, 'Validation pédagogique conforme');

  -- 6.5 Vérification qu'un même humain détenant les 2 rôles ne peut pas valider seul la double validation
  PERFORM pg_temp.isp_reset_context();
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, summary_fr, status, author_user_id
  )
  VALUES (
    'verify-single-human-dual-track', '1.0.0', 'LESSON',
    'Test anti-cumul relecteur', 'Résumé test', 'IN_REVIEW'::public.isp_editorial_status, v_auteur_1_id
  )
  RETURNING id INTO v_res_dual_id;

  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_dual_rev_id);
  INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id)
  VALUES
    (v_res_dual_id, '1.0.0', 'SCIENTIFIC', 'APPROVED', v_dual_rev_id),
    (v_res_dual_id, '1.0.0', 'PEDAGOGICAL', 'APPROVED', v_dual_rev_id);

  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_lead_id);
  v_blocked := false;
  BEGIN
    UPDATE public.editorial_resources
    SET status = 'PUBLISHED'::public.isp_editorial_status
    WHERE id = v_res_dual_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-06/07 : Deux revues soumises par le même reviewer_id doivent être refusées à la publication');

  -- 6.6 RESPONSABLE_EDITORIAL : publication légitime après 2 relecteurs humains distincts
  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status
  WHERE id = v_res_author1_id;

  -- Vérifie que RESPONSABLE_EDITORIAL ne peut pas attribuer de rôles
  v_blocked := false;
  BEGIN
    INSERT INTO public.user_role_assignments (user_id, role)
    VALUES (v_apprenant_id, 'AUTEUR'::public.isp_role);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'RESPONSABLE_EDITORIAL ne doit pas pouvoir attribuer de rôles');

  -- Vérifie BR-09 : version PUBLISHED immuable en place
  v_blocked := false;
  BEGIN
    UPDATE public.editorial_resources
    SET title_fr = 'Titre modifié en place interdit'
    WHERE id = v_res_author1_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-09 : Modification en place d une ressource PUBLISHED doit être refusée');

  -- Vérifie que l'APPRENANT voit désormais la ressource PUBLISHED
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_apprenant_id);
  SELECT count(*) INTO v_count FROM public.editorial_resources WHERE id = v_res_author1_id;
  PERFORM pg_temp.isp_assert(v_count = 1, 'APPRENANT doit voir une ressource PUBLISHED');

  PERFORM pg_temp.isp_reset_context();

  -- ==========================================================================
  -- 7. RAG M07 : indexation strictement PUBLISHED + purge auto sur SUSPENDED
  -- ==========================================================================
  -- Tentative d'indexation RAG sur ressource non publiée (IN_REVIEW / DRAFT) -> refus
  v_blocked := false;
  BEGIN
    INSERT INTO public.rag_document_chunks (
      source_kind, resource_id, editorial_resource_id, version, locale, title, chunk_index, content_text, status
    )
    VALUES (
      'EDITORIAL_RESOURCE', v_res_author2_id::text, v_res_author2_id, '1.0.0', 'fr',
      'Brouillon privé Auteur 2', 0, 'Texte brouillon ne devant jamais entrer dans le RAG', 'PUBLISHED'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'M07 : Indexation RAG sur ressource DRAFT/IN_REVIEW doit être refusée');

  -- Indexation RAG sur ressource PUBLISHED -> autorisée (service_role / postgres)
  INSERT INTO public.rag_document_chunks (
    source_kind, resource_id, editorial_resource_id, version, locale, title, section_id, section_heading, chunk_index, content_text, status
  )
  VALUES (
    'EDITORIAL_RESOURCE', v_res_author1_id::text, v_res_author1_id, '1.0.0', 'fr',
    'Hygiène des mains (Test RLS)', 'sec-1', 'Indications OMS', 0,
    'Friction hydroalcoolique des mains pendant trente secondes avant tout soin.', 'PUBLISHED'
  )
  RETURNING id INTO v_chunk_pub_id;

  -- En tant qu'APPRENANT : lecture RAG via RPC OK, écriture interdite (BR-11)
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_apprenant_id);

  SELECT count(*) INTO v_count
  FROM public.isp_search_published_rag_chunks('hydroalcoolique', NULL, 'fr', v_res_author1_id::text, 0.5, 5);
  PERFORM pg_temp.isp_assert(v_count = 1, 'M07 : isp_search_published_rag_chunks doit retourner le chunk PUBLISHED');

  v_blocked := false;
  BEGIN
    DELETE FROM public.rag_document_chunks WHERE id = v_chunk_pub_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-11 : Un utilisateur client ne doit pas pouvoir muter rag_document_chunks');

  -- Passage en SUSPENDED sans motif -> refus (22023) ; avec motif -> OK + purge RAG + masquage APPRENANT
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_lead_id);
  v_blocked := false;
  BEGIN
    UPDATE public.editorial_resources
    SET status = 'SUSPENDED'::public.isp_editorial_status, status_reason = '   '
    WHERE id = v_res_author1_id;
  EXCEPTION WHEN invalid_parameter_value THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'Transition vers SUSPENDED sans status_reason doit être refusée');

  UPDATE public.editorial_resources
  SET status = 'SUSPENDED'::public.isp_editorial_status,
      status_reason = 'Suspension de vérification RLS/RAG'
  WHERE id = v_res_author1_id;

  SELECT count(*) INTO v_count
  FROM public.rag_document_chunks
  WHERE editorial_resource_id = v_res_author1_id;
  PERFORM pg_temp.isp_assert(v_count = 0, 'M07 : Le passage en SUSPENDED doit purger automatiquement rag_document_chunks');

  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_apprenant_id);
  SELECT count(*) INTO v_count FROM public.editorial_resources WHERE id = v_res_author1_id;
  PERFORM pg_temp.isp_assert(v_count = 0, 'APPRENANT ne doit plus voir une ressource passée en SUSPENDED');

  SELECT count(*) INTO v_count
  FROM public.isp_search_published_rag_chunks('hydroalcoolique', NULL, 'fr', v_res_author1_id::text, 0.5, 5);
  PERFORM pg_temp.isp_assert(v_count = 0, 'M07 : Aucun chunk d une ressource SUSPENDED ne doit apparaître dans le RAG');

  PERFORM pg_temp.isp_reset_context();

  -- ==========================================================================
  -- 8. Cantonnement N8N_AUTOMATION (BR-11) sur scientific_watch_items
  -- ==========================================================================
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_n8n_uid, 'N8N_AUTOMATION');

  -- Insertion directe en PUBLISHED par n8n -> refus
  v_blocked := false;
  BEGIN
    INSERT INTO public.scientific_watch_items (
      title_fr, summary_fr, source_name, source_url, published_at,
      status, ingested_by_actor_type, last_actor_type
    )
    VALUES (
      'Test n8n publié interdit', 'Résumé', 'OMS', 'https://www.who.int/test', now(),
      'PUBLISHED'::public.isp_editorial_status, 'N8N_AUTOMATION', 'N8N_AUTOMATION'
    );
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-11 : N8N_AUTOMATION ne doit pas pouvoir créer un item en PUBLISHED');

  -- Insertion légitime en DRAFT par n8n -> autorisée
  INSERT INTO public.scientific_watch_items (
    title_fr, summary_fr, source_name, source_url, published_at,
    domain_ids, status, ingested_by_actor_type, last_actor_type
  )
  VALUES (
    'Veille n8n test BR-11', 'Synthèse documentaire test.', 'OMS', 'https://www.who.int/fr', now(),
    ARRAY['hygiene'], 'DRAFT'::public.isp_editorial_status, 'N8N_AUTOMATION', 'N8N_AUTOMATION'
  )
  RETURNING id INTO v_watch_n8n_id;

  -- Tentative d'usurpation HUMAN_USER ou publication par n8n -> refus
  v_blocked := false;
  BEGIN
    UPDATE public.scientific_watch_items
    SET status = 'PUBLISHED'::public.isp_editorial_status,
        last_actor_type = 'HUMAN_USER'
    WHERE id = v_watch_n8n_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-11 : N8N_AUTOMATION ne doit pas pouvoir promouvoir un item en PUBLISHED');

  -- APPRENANT et anon ne voient pas l'item tant qu'il est DRAFT
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_apprenant_id);
  SELECT count(*) INTO v_count FROM public.scientific_watch_items WHERE id = v_watch_n8n_id;
  PERFORM pg_temp.isp_assert(v_count = 0, 'APPRENANT ne doit pas voir un item de veille n8n en DRAFT');

  PERFORM pg_temp.isp_set_jwt_context('anon');
  SELECT count(*) INTO v_count FROM public.scientific_watch_items WHERE id = v_watch_n8n_id;
  PERFORM pg_temp.isp_assert(v_count = 0, 'anon ne doit pas voir un item de veille n8n en DRAFT');

  -- Publication humaine avec les 2 relecteurs distincts par RESPONSABLE_EDITORIAL
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_lead_id);
  UPDATE public.scientific_watch_items
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      last_actor_type = 'HUMAN_USER',
      scientific_reviewer_id = v_sci_rev_id,
      pedagogical_reviewer_id = v_ped_rev_id,
      reviewed_at = now()
  WHERE id = v_watch_n8n_id;

  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_apprenant_id);
  SELECT status INTO v_status FROM public.scientific_watch_items WHERE id = v_watch_n8n_id;
  PERFORM pg_temp.isp_assert(v_status = 'PUBLISHED'::public.isp_editorial_status, 'APPRENANT doit voir l item de veille après publication humaine');

  PERFORM pg_temp.isp_reset_context();

  -- ==========================================================================
  -- 9. Rôle ADMINISTRATEUR & Immuabilité stricte audit_logs (BR-16)
  -- ==========================================================================
  PERFORM pg_temp.isp_set_jwt_context('authenticated', v_admin_id);

  -- Attribution puis révocation d'un rôle sur APPRENANT -> traçabilité BR-16
  INSERT INTO public.user_role_assignments (user_id, role, assigned_by, assigned_reason)
  VALUES (v_apprenant_id, 'AUTEUR'::public.isp_role, v_admin_id, 'Test attribution admin');

  DELETE FROM public.user_role_assignments
  WHERE user_id = v_apprenant_id AND role = 'AUTEUR'::public.isp_role;

  SELECT count(*) INTO v_count
  FROM public.isp_list_audit_logs('ROLE_ASSIGNED', 50)
  WHERE target_id = v_apprenant_id::text;
  PERFORM pg_temp.isp_assert(v_count >= 1, 'BR-16 : ROLE_ASSIGNED doit être tracé dans audit_logs');

  SELECT count(*) INTO v_count
  FROM public.isp_list_audit_logs('ROLE_REVOKED', 50)
  WHERE target_id = v_apprenant_id::text;
  PERFORM pg_temp.isp_assert(v_count >= 1, 'BR-16 : ROLE_REVOKED doit être tracé dans audit_logs');

  SELECT count(*) INTO v_count
  FROM public.isp_list_audit_logs('CONTENT_PUBLISHED', 50)
  WHERE target_id = v_res_author1_id::text;
  PERFORM pg_temp.isp_assert(v_count = 1, 'BR-16 : CONTENT_PUBLISHED doit être tracé dans audit_logs');

  SELECT count(*) INTO v_count
  FROM public.isp_list_audit_logs('CONTENT_SUSPENDED', 50)
  WHERE target_id = v_res_author1_id::text;
  PERFORM pg_temp.isp_assert(v_count = 1, 'BR-16 : CONTENT_SUSPENDED doit être tracé dans audit_logs');

  -- Tentative UPDATE / DELETE sur audit_logs en tant qu'ADMINISTRATEUR -> refus
  SELECT id INTO v_audit_id FROM public.audit_logs LIMIT 1;

  v_blocked := false;
  BEGIN
    UPDATE public.audit_logs SET reason = 'Altération interdite' WHERE id = v_audit_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-16 : UPDATE sur audit_logs doit être interdit même pour ADMINISTRATEUR');

  v_blocked := false;
  BEGIN
    DELETE FROM public.audit_logs WHERE id = v_audit_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-16 : DELETE sur audit_logs doit être interdit même pour ADMINISTRATEUR');

  -- Même en rôle superuser/table-owner (postgres), le trigger BR-16 bloque UPDATE et DELETE
  PERFORM pg_temp.isp_reset_context();

  v_blocked := false;
  BEGIN
    UPDATE public.audit_logs SET reason = 'Altération owner interdite' WHERE id = v_audit_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-16 : Trigger doit bloquer UPDATE sur audit_logs même en privilège élevé');

  v_blocked := false;
  BEGIN
    DELETE FROM public.audit_logs WHERE id = v_audit_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  PERFORM pg_temp.isp_assert(v_blocked, 'BR-16 : Trigger doit bloquer DELETE sur audit_logs même en privilège élevé');

  RAISE NOTICE 'OK — Toutes les vérifications RLS, RBAC (6 rôles), BR-06/07, BR-09, BR-11, BR-16 et RAG M07 ont réussi.';
END
$$;

ROLLBACK;
