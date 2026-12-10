-- ============================================================================
-- ISP-Learn — J2 Phase 4 : Indexation documentaire RAG (M07) — Corpus PUBLISHED uniquement
-- Références : ADR-003 (Volet B), BR-11, BR-15, BR-16, D-02, D-18
-- ============================================================================

-- 1. Extension pgvector pour recherche vectorielle (avec repli lexical standard PostgreSQL)
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Table des segments documentaires RAG strictement bornés au corpus PUBLISHED
CREATE TABLE IF NOT EXISTS public.rag_document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_kind text NOT NULL CHECK (source_kind IN ('EDITORIAL_RESOURCE', 'SCIENTIFIC_WATCH')),
  resource_id text NOT NULL CHECK (char_length(trim(resource_id)) BETWEEN 1 AND 128),
  editorial_resource_id uuid NULL REFERENCES public.editorial_resources(id) ON DELETE CASCADE,
  watch_item_id uuid NULL REFERENCES public.scientific_watch_items(id) ON DELETE CASCADE,
  version text NOT NULL CHECK (char_length(trim(version)) BETWEEN 1 AND 32),
  locale text NOT NULL CHECK (locale IN ('fr', 'ar')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  section_id text NULL CHECK (section_id IS NULL OR char_length(trim(section_id)) BETWEEN 1 AND 128),
  section_heading text NULL CHECK (section_heading IS NULL OR char_length(trim(section_heading)) BETWEEN 1 AND 240),
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  content_text text NOT NULL CHECK (char_length(trim(content_text)) >= 1),
  embedding vector(1536) NULL,
  status public.isp_editorial_status NOT NULL DEFAULT 'PUBLISHED' CHECK (
    status = 'PUBLISHED'::public.isp_editorial_status
  ),
  non_clinical_disclaimer boolean NOT NULL DEFAULT true CHECK (non_clinical_disclaimer = true),
  contains_real_patient_data boolean NOT NULL DEFAULT false CHECK (contains_real_patient_data = false),
  published_at timestamptz NOT NULL DEFAULT now(),
  indexed_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_rag_document_chunks_identity UNIQUE (
    source_kind,
    resource_id,
    version,
    locale,
    chunk_index
  ),
  CONSTRAINT chk_rag_document_chunks_source_ref CHECK (
    (source_kind = 'EDITORIAL_RESOURCE' AND watch_item_id IS NULL)
    OR (source_kind = 'SCIENTIFIC_WATCH' AND editorial_resource_id IS NULL)
  )
);

COMMENT ON TABLE public.rag_document_chunks IS
  'Segments documentaires RAG de ISP-Learn (M07). D-02 : non clinique ; D-18 / BR-15 : zéro donnée patient et aucun stockage de prompt ; BR-11 : lecture seule sur corpus PUBLISHED uniquement.';

CREATE INDEX IF NOT EXISTS idx_rag_document_chunks_lookup
  ON public.rag_document_chunks (status, locale, resource_id);

CREATE INDEX IF NOT EXISTS idx_rag_document_chunks_editorial_resource
  ON public.rag_document_chunks (editorial_resource_id);

CREATE INDEX IF NOT EXISTS idx_rag_document_chunks_watch_item
  ON public.rag_document_chunks (watch_item_id);

CREATE INDEX IF NOT EXISTS idx_rag_document_chunks_fts
  ON public.rag_document_chunks
  USING GIN (
    to_tsvector(
      'simple',
      coalesce(title, '') || ' ' || coalesce(section_heading, '') || ' ' || content_text
    )
  );

-- 3. Horodatage & Garde-fous SQL : exclusivement PUBLISHED, D-02, D-18 et purge immédiate
DROP TRIGGER IF EXISTS trg_rag_document_chunks_set_updated_at ON public.rag_document_chunks;
CREATE TRIGGER trg_rag_document_chunks_set_updated_at
  BEFORE UPDATE ON public.rag_document_chunks
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_set_updated_at();

CREATE OR REPLACE FUNCTION public.isp_enforce_rag_chunk_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  parent_valid boolean;
BEGIN
  IF NEW.status IS DISTINCT FROM 'PUBLISHED'::public.isp_editorial_status THEN
    RAISE EXCEPTION 'RAG corpus is strictly restricted to PUBLISHED content (rejected status: %)', NEW.status
      USING ERRCODE = '42501';
  END IF;

  IF NEW.non_clinical_disclaimer IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'D-02: non_clinical_disclaimer must remain true on rag_document_chunks'
      USING ERRCODE = '22023';
  END IF;

  IF NEW.contains_real_patient_data IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'D-18 / BR-15: contains_real_patient_data must remain false on rag_document_chunks'
      USING ERRCODE = '22023';
  END IF;

  IF NEW.source_kind = 'EDITORIAL_RESOURCE' AND NEW.editorial_resource_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.editorial_resources er
      WHERE er.id = NEW.editorial_resource_id
        AND er.status = 'PUBLISHED'::public.isp_editorial_status
        AND er.non_clinical_disclaimer = true
        AND er.contains_real_patient_data = false
    ) INTO parent_valid;

    IF NOT parent_valid THEN
      RAISE EXCEPTION 'BR-11 / D-02 / D-18: Parent editorial_resource must be PUBLISHED and safe before RAG indexing'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.source_kind = 'SCIENTIFIC_WATCH' AND NEW.watch_item_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.scientific_watch_items sw
      WHERE sw.id = NEW.watch_item_id
        AND sw.status = 'PUBLISHED'::public.isp_editorial_status
        AND sw.non_clinical_disclaimer = true
        AND sw.contains_real_patient_data = false
    ) INTO parent_valid;

    IF NOT parent_valid THEN
      RAISE EXCEPTION 'BR-11 / D-02 / D-18: Parent scientific_watch_item must be PUBLISHED and safe before RAG indexing'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rag_document_chunks_guard ON public.rag_document_chunks;
CREATE TRIGGER trg_rag_document_chunks_guard
  BEFORE INSERT OR UPDATE ON public.rag_document_chunks
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_enforce_rag_chunk_guard();

CREATE OR REPLACE FUNCTION public.isp_purge_rag_chunks_on_editorial_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM 'PUBLISHED'::public.isp_editorial_status THEN
    DELETE FROM public.rag_document_chunks
    WHERE editorial_resource_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_editorial_resources_purge_rag_chunks ON public.editorial_resources;
CREATE TRIGGER trg_editorial_resources_purge_rag_chunks
  AFTER UPDATE OF status ON public.editorial_resources
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_purge_rag_chunks_on_editorial_status_change();

CREATE OR REPLACE FUNCTION public.isp_purge_rag_chunks_on_watch_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM 'PUBLISHED'::public.isp_editorial_status THEN
    DELETE FROM public.rag_document_chunks
    WHERE watch_item_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_scientific_watch_purge_rag_chunks ON public.scientific_watch_items;
CREATE TRIGGER trg_scientific_watch_purge_rag_chunks
  AFTER UPDATE OF status ON public.scientific_watch_items
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_purge_rag_chunks_on_watch_status_change();

-- 4. Row Level Security (DENY ALL par défaut, lecture seule authenticated sur PUBLISHED, zéro écriture client BR-11)
ALTER TABLE public.rag_document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rag_document_chunks FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.rag_document_chunks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.rag_document_chunks TO authenticated;

DROP POLICY IF EXISTS rag_document_chunks_select_published_only ON public.rag_document_chunks;
CREATE POLICY rag_document_chunks_select_published_only
  ON public.rag_document_chunks
  FOR SELECT
  TO authenticated
  USING (
    status = 'PUBLISHED'::public.isp_editorial_status
    AND non_clinical_disclaimer = true
    AND contains_real_patient_data = false
    AND (
      editorial_resource_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.editorial_resources er
        WHERE er.id = rag_document_chunks.editorial_resource_id
          AND er.status = 'PUBLISHED'::public.isp_editorial_status
          AND er.non_clinical_disclaimer = true
          AND er.contains_real_patient_data = false
      )
    )
    AND (
      watch_item_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.scientific_watch_items sw
        WHERE sw.id = rag_document_chunks.watch_item_id
          AND sw.status = 'PUBLISHED'::public.isp_editorial_status
          AND sw.non_clinical_disclaimer = true
          AND sw.contains_real_patient_data = false
      )
    )
  );

-- 5. Fonction RPC de recherche RAG strictement filtrée sur PUBLISHED (vectorielle + repli lexical)
CREATE OR REPLACE FUNCTION public.isp_search_published_rag_chunks(
  p_query_text text DEFAULT NULL,
  p_query_embedding vector(1536) DEFAULT NULL,
  p_locale text DEFAULT 'fr',
  p_context_resource_id text DEFAULT NULL,
  p_match_threshold double precision DEFAULT 0.72,
  p_match_count integer DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  source_kind text,
  resource_id text,
  version text,
  locale text,
  title text,
  section_id text,
  section_heading text,
  content_text text,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $$
  WITH scored AS (
    SELECT
      c.id,
      c.source_kind,
      c.resource_id,
      c.version,
      c.locale,
      c.title,
      c.section_id,
      c.section_heading,
      c.content_text,
      CASE
        WHEN p_query_embedding IS NOT NULL AND c.embedding IS NOT NULL THEN
          1.0 - (c.embedding <=> p_query_embedding)
        WHEN p_query_text IS NOT NULL AND char_length(trim(p_query_text)) > 0 THEN
          ts_rank_cd(
            to_tsvector(
              'simple',
              coalesce(c.title, '') || ' ' || coalesce(c.section_heading, '') || ' ' || c.content_text
            ),
            plainto_tsquery('simple', p_query_text)
          )::double precision
        ELSE 0.0
      END AS score
    FROM public.rag_document_chunks c
    WHERE c.status = 'PUBLISHED'::public.isp_editorial_status
      AND c.non_clinical_disclaimer = true
      AND c.contains_real_patient_data = false
      AND c.locale = CASE WHEN p_locale = 'ar' THEN 'ar' ELSE 'fr' END
      AND (p_context_resource_id IS NULL OR c.resource_id = p_context_resource_id)
      AND (
        c.editorial_resource_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.editorial_resources er
          WHERE er.id = c.editorial_resource_id
            AND er.status = 'PUBLISHED'::public.isp_editorial_status
            AND er.non_clinical_disclaimer = true
            AND er.contains_real_patient_data = false
        )
      )
      AND (
        c.watch_item_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.scientific_watch_items sw
          WHERE sw.id = c.watch_item_id
            AND sw.status = 'PUBLISHED'::public.isp_editorial_status
            AND sw.non_clinical_disclaimer = true
            AND sw.contains_real_patient_data = false
        )
      )
  )
  SELECT
    s.id,
    s.source_kind,
    s.resource_id,
    s.version,
    s.locale,
    s.title,
    s.section_id,
    s.section_heading,
    s.content_text,
    s.score AS similarity
  FROM scored s
  WHERE (
    p_query_embedding IS NOT NULL
    AND s.score >= p_match_threshold
  )
  OR (
    p_query_embedding IS NULL
    AND s.score > 0
  )
  ORDER BY s.score DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_match_count, 5), 20));
$$;

REVOKE ALL ON FUNCTION public.isp_search_published_rag_chunks(
  text,
  vector,
  text,
  text,
  double precision,
  integer
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.isp_search_published_rag_chunks(
  text,
  vector,
  text,
  text,
  double precision,
  integer
) TO authenticated;
