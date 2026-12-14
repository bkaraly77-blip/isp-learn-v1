-- Phase 3: Hybrid pgvector semantic search index & RPC for published RAG chunks
-- Compatible with pgvector 0.8.2 and embedding column vector(1536)

CREATE INDEX IF NOT EXISTS idx_rag_document_chunks_embedding_hnsw
  ON public.rag_document_chunks
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64)
  WHERE status = 'PUBLISHED' AND embedding IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rag_document_chunks_missing_embedding
  ON public.rag_document_chunks (id)
  WHERE status = 'PUBLISHED' AND embedding IS NULL;

CREATE OR REPLACE FUNCTION public.match_rag_document_chunks(
  query_embedding vector(1536),
  target_locale text DEFAULT 'fr',
  match_count integer DEFAULT 8,
  filter_resource_id uuid DEFAULT NULL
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
  chunk_index integer,
  content_text text,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.source_kind,
    c.resource_id,
    c.version,
    c.locale,
    c.title,
    c.section_id,
    c.section_heading,
    c.chunk_index,
    c.content_text,
    GREATEST(
      0.0::double precision,
      (1.0::double precision - (c.embedding <=> query_embedding)::double precision)
    ) AS similarity
  FROM public.rag_document_chunks c
  WHERE c.status = 'PUBLISHED'
    AND c.non_clinical_disclaimer = TRUE
    AND c.contains_real_patient_data = FALSE
    AND c.locale = CASE WHEN target_locale = 'ar' THEN 'ar' ELSE 'fr' END
    AND c.embedding IS NOT NULL
    AND (
      filter_resource_id IS NULL
      OR c.editorial_resource_id = filter_resource_id
      OR c.watch_item_id = filter_resource_id
      OR c.resource_id = filter_resource_id::text
    )
    AND (
      (
        c.source_kind = 'EDITORIAL_RESOURCE'
        AND EXISTS (
          SELECT 1
          FROM public.editorial_resources er
          WHERE er.id = c.editorial_resource_id
            AND er.status = 'PUBLISHED'
        )
      )
      OR (
        c.source_kind = 'SCIENTIFIC_WATCH'
        AND EXISTS (
          SELECT 1
          FROM public.scientific_watch_items sw
          WHERE sw.id = c.watch_item_id
            AND sw.status = 'PUBLISHED'
        )
      )
    )
  ORDER BY c.embedding <=> query_embedding ASC
  LIMIT GREATEST(1, LEAST(COALESCE(match_count, 8), 20));
$$;

REVOKE ALL ON FUNCTION public.match_rag_document_chunks(vector(1536), text, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_rag_document_chunks(vector(1536), text, integer, uuid) TO authenticated, service_role;
