#!/usr/bin/env node
/**
 * Repeatable, idempotent embedding backfill script for public.rag_document_chunks.
 *
 * Usage (Direct REST + Gemini):
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... GEMINI_API_KEY=... node scripts/backfill-rag-embeddings.mjs
 *
 * Options:
 *   --force       Re-embed all PUBLISHED chunks even if embedding is already populated.
 *   --via-edge    Trigger server-side backfill via ai-assistant Edge Function (requires SERVICE_ROLE_KEY or ADMIN JWT).
 *   --batch=50    Number of chunks per Gemini batchEmbedContents call (max 100, default 50).
 */

const EMBEDDING_DIMENSION = 1536;
const EMBEDDING_MODELS = ['gemini-embedding-001', 'text-embedding-004'];
const DEFAULT_BATCH_SIZE = 50;

function parseArgs(argv) {
  const args = {
    force: false,
    viaEdge: false,
    batchSize: DEFAULT_BATCH_SIZE,
  };
  for (const token of argv.slice(2)) {
    if (token === '--force') {
      args.force = true;
    } else if (token === '--via-edge') {
      args.viaEdge = true;
    } else if (token.startsWith('--batch=')) {
      const parsed = Number.parseInt(token.slice('--batch='.length), 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
        args.batchSize = parsed;
      }
    }
  }
  return args;
}

function normalizeL2(values) {
  let normSq = 0;
  for (const v of values) {
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq);
  if (!Number.isFinite(norm) || norm <= 0) {
    return values;
  }
  return values.map((v) => v / norm);
}

function formatVectorLiteral(values) {
  return `[${values.map((v) => (Number.isFinite(v) ? Number(v.toFixed(8)) : 0)).join(',')}]`;
}

function buildChunkDocumentText(chunk) {
  const heading = chunk.section_heading ? `${chunk.section_heading}\n` : '';
  return `${chunk.title}\n${heading}\n${chunk.content_text}`.slice(0, 6000);
}

async function batchEmbedGemini(apiKey, chunks) {
  let lastError = 'GEMINI_EMBEDDING_UNAVAILABLE';
  for (const model of EMBEDDING_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents`;
    const requests = chunks.map((chunk) => ({
      model: `models/${model}`,
      content: {
        parts: [{ text: buildChunkDocumentText(chunk) }],
      },
      taskType: 'RETRIEVAL_DOCUMENT',
      title: chunk.title.slice(0, 256),
      outputDimensionality: EMBEDDING_DIMENSION,
    }));

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({ requests }),
    });

    if (!response.ok) {
      lastError = `GEMINI_${model}_HTTP_${response.status}`;
      continue;
    }

    const payload = await response.json();
    const embeddings = Array.isArray(payload.embeddings) ? payload.embeddings : [];
    if (embeddings.length !== chunks.length) {
      lastError = `GEMINI_${model}_COUNT_MISMATCH`;
      continue;
    }

    const vectors = embeddings.map((entry) => {
      const values = Array.isArray(entry?.values) ? entry.values : [];
      if (values.length !== EMBEDDING_DIMENSION) {
        return null;
      }
      return normalizeL2(values);
    });

    if (vectors.some((v) => v === null)) {
      lastError = `GEMINI_${model}_DIM_MISMATCH`;
      continue;
    }

    return { modelUsed: model, vectors };
  }

  throw new Error(`Embedding generation failed across all models (${lastError}).`);
}

async function runViaEdge(supabaseUrl, bearerToken) {
  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/ai-assistant`;
  let totalUpdated = 0;
  let remaining = null;

  for (let pass = 1; pass <= 10; pass += 1) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({ action: 'backfill_embeddings' }),
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(`Edge backfill failed (${response.status}): ${JSON.stringify(payload)}`);
    }

    totalUpdated += Number(payload.updated ?? 0);
    remaining = Number(payload.remaining ?? 0);
    console.log(
      `Pass ${pass}: updated=${payload.updated ?? 0}, remaining=${remaining}, model=${payload.modelUsed ?? 'n/a'}`,
    );

    if (remaining <= 0 || Number(payload.updated ?? 0) === 0) {
      break;
    }
  }

  console.log(`Done via Edge Function. Total updated=${totalUpdated}, remaining=${remaining ?? 0}.`);
}

async function main() {
  const args = parseArgs(process.argv);
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const geminiApiKey = (process.env.GEMINI_API_KEY || process.env.LLM_API_KEY || '').trim();

  if (!supabaseUrl) {
    console.error('Missing SUPABASE_URL or VITE_SUPABASE_URL environment variable.');
    process.exit(1);
  }

  if (args.viaEdge) {
    const token = (process.env.ADMIN_JWT || serviceRoleKey || '').trim();
    if (!token) {
      console.error('Missing SUPABASE_SERVICE_ROLE_KEY or ADMIN_JWT for --via-edge mode.');
      process.exit(1);
    }
    await runViaEdge(supabaseUrl, token);
    return;
  }

  if (!serviceRoleKey || !geminiApiKey) {
    console.error(
      'Missing SUPABASE_SERVICE_ROLE_KEY or GEMINI_API_KEY. Set both or run with --via-edge and ADMIN_JWT/SUPABASE_SERVICE_ROLE_KEY.',
    );
    process.exit(1);
  }

  const baseRest = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/rag_document_chunks`;
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  let offset = 0;
  let totalUpdated = 0;
  let modelUsed = '';

  while (true) {
    const params = new URLSearchParams({
      select: 'id,title,section_heading,content_text',
      status: 'eq.PUBLISHED',
      order: 'id.asc',
      limit: String(args.batchSize),
    });
    if (args.force) {
      params.set('offset', String(offset));
    } else {
      params.set('embedding', 'is.null');
    }

    const fetchRes = await fetch(`${baseRest}?${params.toString()}`, { headers });
    if (!fetchRes.ok) {
      throw new Error(`Failed to read rag_document_chunks (${fetchRes.status}).`);
    }

    const rows = await fetchRes.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      break;
    }

    const { modelUsed: used, vectors } = await batchEmbedGemini(geminiApiKey, rows);
    modelUsed = used;

    for (let i = 0; i < rows.length; i += 10) {
      const slice = rows.slice(i, i + 10);
      await Promise.all(
        slice.map(async (row, idx) => {
          const vectorLiteral = formatVectorLiteral(vectors[i + idx]);
          const patchRes = await fetch(`${baseRest}?id=eq.${encodeURIComponent(row.id)}`, {
            method: 'PATCH',
            headers: {
              ...headers,
              Prefer: 'return=minimal',
            },
            body: JSON.stringify({ embedding: vectorLiteral }),
          });
          if (!patchRes.ok) {
            throw new Error(`Failed to update embedding for chunk ${row.id} (${patchRes.status}).`);
          }
        }),
      );
    }

    totalUpdated += rows.length;
    offset += rows.length;
    console.log(`Updated batch: +${rows.length} (total=${totalUpdated}, model=${modelUsed})`);

    if (rows.length < args.batchSize) {
      break;
    }
  }

  console.log(`Backfill complete. totalUpdated=${totalUpdated}, model=${modelUsed || 'none needed'}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
