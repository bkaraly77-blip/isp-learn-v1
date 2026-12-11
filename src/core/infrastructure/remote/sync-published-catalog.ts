import { createClient } from '@supabase/supabase-js';
import type { CanonicalResource, ResourceContent } from '../../domain';
import { IspLearnDatabase } from '../database';

interface PublishedEditorialRow {
  id: string;
  canonical_slug: string;
  version: string;
  kind: CanonicalResource['kind'];
  title_fr: string;
  title_ar: string | null;
  summary_fr: string;
  summary_ar: string | null;
  body_markdown_fr: string | null;
  body_markdown_ar: string | null;
  published_at: string | null;
  updated_at: string | null;
}

export async function syncPublishedCatalogToLocalDb(): Promise<number> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (!supabaseUrl || !supabaseAnonKey || !navigator.onLine) {
    return 0;
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  const { data, error } = await supabase
    .from('editorial_resources')
    .select(
      'id, canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar, body_markdown_fr, body_markdown_ar, published_at, updated_at',
    )
    .eq('status', 'PUBLISHED');

  if (error || !data || data.length === 0) {
    return 0;
  }

  const rows = data as PublishedEditorialRow[];
  const nowIso = new Date().toISOString();

  const resources: CanonicalResource[] = rows.map((row) => ({
    id: row.id,
    slug: row.canonical_slug,
    kind: row.kind ?? 'LESSON',
    title: {
      fr: row.title_fr,
      ar: row.title_ar ?? row.title_fr,
    },
    summary: {
      fr: row.summary_fr,
      ar: row.summary_ar ?? row.summary_fr,
    },
    learningObjectives: [],
    domainIds: [],
    competencyIds: [],
    estimatedMinutes: 10,
    status: 'PUBLISHED',
    version: row.version || '1.0.0',
    publishedAt: row.published_at ?? row.updated_at ?? nowIso,
    updatedAt: row.updated_at ?? nowIso,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  }));

  const contents: ResourceContent[] = [];
  for (const row of rows) {
    const updatedAt = row.updated_at ?? nowIso;
    const version = row.version || '1.0.0';

    contents.push({
      resourceId: row.id,
      version,
      locale: 'fr',
      sections: [
        {
          id: `${row.id}-fr-1`,
          heading: row.title_fr,
          bodyMarkdown: row.body_markdown_fr ?? '',
          order: 0,
        },
      ],
      references: [],
      keyTakeaways: [],
      updatedAt,
    });

    if (row.body_markdown_ar) {
      contents.push({
        resourceId: row.id,
        version,
        locale: 'ar',
        sections: [
          {
            id: `${row.id}-ar-1`,
            heading: row.title_ar ?? row.title_fr,
            bodyMarkdown: row.body_markdown_ar,
            order: 0,
          },
        ],
        references: [],
        keyTakeaways: [],
        updatedAt,
      });
    }
  }

  const db = new IspLearnDatabase();
  try {
    await db.transaction('rw', [db.table('resources_catalog'), db.table('resource_contents')], async () => {
      await db.table('resources_catalog').bulkPut(resources);
      await db.table('resource_contents').bulkPut(contents);
    });
  } finally {
    db.close();
  }

  return resources.length;
}
