-- ============================================================================
-- ISP-Learn — Alignement Soutenance : Phase B (Indexation Corpus RAG M07)
--
-- Reconstruit de manière idempotente `public.rag_document_chunks` exclusivement
-- à partir des contenus PUBLISHED (leçons Phase A + veille scientifique Phase B)
-- en français (fr) et en arabe (ar), conformément à BR-11, D-02 et D-18.
-- Ne modifie aucune migration sous supabase/migrations/.
-- ============================================================================

BEGIN;

DELETE FROM public.rag_document_chunks;

DO $$
DECLARE
  v_er record;
  v_sw record;
  v_locale text;
  v_title text;
  v_summary text;
  v_body text;
  v_parts text[];
  v_part text;
  v_idx integer;
  v_chunk_idx integer;
  v_heading text;
  v_content text;
BEGIN
  -- --------------------------------------------------------------------------
  -- 1. Indexation des ressources éditoriales PUBLISHED (FR + AR)
  -- --------------------------------------------------------------------------
  FOR v_er IN
    SELECT
      id,
      COALESCE(NULLIF(trim(version), ''), '1.0.0') AS version_str,
      title_fr,
      title_ar,
      summary_fr,
      summary_ar,
      body_markdown_fr,
      body_markdown_ar,
      COALESCE(published_at, updated_at, now()) AS pub_at
    FROM public.editorial_resources
    WHERE status = 'PUBLISHED'::public.isp_editorial_status
      AND non_clinical_disclaimer = true
      AND contains_real_patient_data = false
    ORDER BY created_at ASC
  LOOP
    FOREACH v_locale IN ARRAY ARRAY['fr', 'ar']
    LOOP
      v_title := left(
        trim(
          CASE
            WHEN v_locale = 'ar' THEN COALESCE(NULLIF(trim(v_er.title_ar), ''), v_er.title_fr)
            ELSE v_er.title_fr
          END
        ),
        240
      );
      v_summary := trim(
        CASE
          WHEN v_locale = 'ar' THEN COALESCE(NULLIF(trim(v_er.summary_ar), ''), v_er.summary_fr)
          ELSE v_er.summary_fr
        END
      );
      v_body := trim(
        CASE
          WHEN v_locale = 'ar' THEN COALESCE(NULLIF(trim(v_er.body_markdown_ar), ''), COALESCE(v_er.body_markdown_fr, ''))
          ELSE COALESCE(v_er.body_markdown_fr, '')
        END
      );

      v_chunk_idx := 0;

      IF char_length(v_body) > 0 THEN
        v_parts := regexp_split_to_array(
          regexp_replace(v_body, E'\r\n', E'\n', 'g'),
          E'\n(?=## )'
        );

        FOR v_idx IN 1 .. COALESCE(array_length(v_parts, 1), 0)
        LOOP
          v_part := trim(v_parts[v_idx]);
          IF char_length(v_part) = 0 THEN
            CONTINUE;
          END IF;

          IF v_part LIKE '## %' THEN
            v_heading := left(
              COALESCE(
                NULLIF(trim(substring(split_part(v_part, E'\n', 1) FROM 4)), ''),
                v_title
              ),
              240
            );
          ELSE
            v_heading := v_title;
          END IF;

          v_content := CASE
            WHEN v_chunk_idx = 0 THEN v_title || E'\n\n' || v_summary || E'\n\n' || v_part
            ELSE v_title || ' — ' || v_heading || E'\n\n' || v_part
          END;

          INSERT INTO public.rag_document_chunks (
            source_kind,
            resource_id,
            editorial_resource_id,
            watch_item_id,
            version,
            locale,
            title,
            section_id,
            section_heading,
            chunk_index,
            content_text,
            status,
            non_clinical_disclaimer,
            contains_real_patient_data,
            published_at,
            indexed_at
          )
          VALUES (
            'EDITORIAL_RESOURCE',
            v_er.id::text,
            v_er.id,
            NULL,
            v_er.version_str,
            v_locale,
            v_title,
            v_er.id::text || '-' || v_locale || '-1',
            v_heading,
            v_chunk_idx,
            v_content,
            'PUBLISHED'::public.isp_editorial_status,
            true,
            false,
            v_er.pub_at,
            now()
          );

          v_chunk_idx := v_chunk_idx + 1;
        END LOOP;
      END IF;

      IF v_chunk_idx = 0 THEN
        INSERT INTO public.rag_document_chunks (
          source_kind,
          resource_id,
          editorial_resource_id,
          watch_item_id,
          version,
          locale,
          title,
          section_id,
          section_heading,
          chunk_index,
          content_text,
          status,
          non_clinical_disclaimer,
          contains_real_patient_data,
          published_at,
          indexed_at
        )
        VALUES (
          'EDITORIAL_RESOURCE',
          v_er.id::text,
          v_er.id,
          NULL,
          v_er.version_str,
          v_locale,
          v_title,
          v_er.id::text || '-' || v_locale || '-1',
          v_title,
          0,
          v_title || E'\n\n' || v_summary,
          'PUBLISHED'::public.isp_editorial_status,
          true,
          false,
          v_er.pub_at,
          now()
        );
      END IF;
    END LOOP;
  END LOOP;

  -- --------------------------------------------------------------------------
  -- 2. Indexation des synthèses de veille scientifique PUBLISHED (FR + AR)
  -- --------------------------------------------------------------------------
  FOR v_sw IN
    SELECT
      id,
      title_fr,
      title_ar,
      summary_fr,
      summary_ar,
      source_name,
      source_url,
      published_at
    FROM public.scientific_watch_items
    WHERE status = 'PUBLISHED'::public.isp_editorial_status
      AND non_clinical_disclaimer = true
      AND contains_real_patient_data = false
    ORDER BY published_at DESC
  LOOP
    FOREACH v_locale IN ARRAY ARRAY['fr', 'ar']
    LOOP
      v_title := left(
        trim(
          CASE
            WHEN v_locale = 'ar' THEN COALESCE(NULLIF(trim(v_sw.title_ar), ''), v_sw.title_fr)
            ELSE v_sw.title_fr
          END
        ),
        240
      );
      v_summary := trim(
        CASE
          WHEN v_locale = 'ar' THEN COALESCE(NULLIF(trim(v_sw.summary_ar), ''), v_sw.summary_fr)
          ELSE v_sw.summary_fr
        END
      );

      INSERT INTO public.rag_document_chunks (
        source_kind,
        resource_id,
        editorial_resource_id,
        watch_item_id,
        version,
        locale,
        title,
        section_id,
        section_heading,
        chunk_index,
        content_text,
        status,
        non_clinical_disclaimer,
        contains_real_patient_data,
        published_at,
        indexed_at
      )
      VALUES (
        'SCIENTIFIC_WATCH',
        v_sw.id::text,
        NULL,
        v_sw.id,
        '1.0.0',
        v_locale,
        v_title,
        'watch-' || v_sw.id::text,
        left(trim(v_sw.source_name), 240),
        0,
        v_title || E'\n\n' || v_summary || E'\n\nSource : ' || v_sw.source_name || ' (' || v_sw.source_url || ')',
        'PUBLISHED'::public.isp_editorial_status,
        true,
        false,
        v_sw.published_at,
        now()
      );
    END LOOP;
  END LOOP;
END $$;

COMMIT;
