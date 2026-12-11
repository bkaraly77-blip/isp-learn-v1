import { createClient } from '@supabase/supabase-js';
import type {
  AssessmentDefinition,
  AssessmentQuestion,
  CanonicalResource,
  LearningPath,
  LearningPathCompletionCriteria,
  LearningPathItem,
  LocalizedText,
  ResourceContent,
  TaxonomyNode,
} from '../../domain';
import { IspLearnDatabase } from '../database';

interface TaxonomyRow {
  id: string;
  kind: 'DOMAIN' | 'COMPETENCY';
  code: string;
  title_fr: string;
  title_ar: string | null;
  description_fr: string | null;
  description_ar: string | null;
  parent_id: string | null;
  sort_order: number;
  updated_at: string | null;
}

interface LearningPathRow {
  id: string;
  slug: string;
  title_fr: string;
  title_ar: string | null;
  summary_fr: string;
  summary_ar: string | null;
  learning_objectives: LocalizedText[] | null;
  completion_criteria: LearningPathCompletionCriteria | null;
  domain_ids: string[] | null;
  competency_ids: string[] | null;
  items: LearningPathItem[] | null;
  estimated_minutes: number | null;
  status: 'PUBLISHED' | 'UPDATE_NEEDED';
  version: string | null;
  updated_at: string | null;
}

interface AssessmentRow {
  id: string;
  resource_id: string | null;
  learning_path_id: string | null;
  format: AssessmentDefinition['format'];
  title_fr: string;
  title_ar: string | null;
  instructions_fr: string;
  instructions_ar: string | null;
  passing_score_percent: number | null;
  questions: AssessmentQuestion[] | null;
  status: 'PUBLISHED' | 'UPDATE_NEEDED';
  version: string | null;
  updated_at: string | null;
}

interface PublishedEditorialRow {
  id: string;
  canonical_slug: string;
  version: string | null;
  kind: CanonicalResource['kind'] | null;
  title_fr: string;
  title_ar: string | null;
  summary_fr: string;
  summary_ar: string | null;
  body_markdown_fr: string | null;
  body_markdown_ar: string | null;
  learning_objectives?: LocalizedText[] | null;
  domain_ids?: string[] | null;
  competency_ids?: string[] | null;
  estimated_minutes?: number | null;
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
  const nowIso = new Date().toISOString();

  const [taxonomyRes, pathsRes, resourcesRes, assessmentsRes] = await Promise.all([
    supabase.from('editorial_taxonomy').select('*'),
    supabase
      .from('editorial_learning_paths')
      .select('*')
      .in('status', ['PUBLISHED', 'UPDATE_NEEDED']),
    supabase
      .from('editorial_resources')
      .select('*')
      .in('status', ['PUBLISHED', 'UPDATE_NEEDED']),
    supabase
      .from('editorial_assessments')
      .select('*')
      .in('status', ['PUBLISHED', 'UPDATE_NEEDED']),
  ]);

  const taxonomyNodes: TaxonomyNode[] = ((taxonomyRes.data ?? []) as TaxonomyRow[]).map((row) => ({
    id: row.id,
    kind: row.kind,
    code: row.code,
    title: {
      fr: row.title_fr,
      ar: row.title_ar ?? row.title_fr,
    },
    ...(row.description_fr
      ? {
          description: {
            fr: row.description_fr,
            ar: row.description_ar ?? row.description_fr,
          },
        }
      : {}),
    ...(row.parent_id ? { parentId: row.parent_id } : {}),
    order: row.sort_order ?? 0,
    updatedAt: row.updated_at ?? nowIso,
  }));

  const learningPaths: LearningPath[] = ((pathsRes.data ?? []) as LearningPathRow[]).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: {
      fr: row.title_fr,
      ar: row.title_ar ?? row.title_fr,
    },
    summary: {
      fr: row.summary_fr,
      ar: row.summary_ar ?? row.summary_fr,
    },
    learningObjectives: Array.isArray(row.learning_objectives) ? row.learning_objectives : [],
    completionCriteria: row.completion_criteria ?? { minRequiredResourceRatio: 1 },
    domainIds: Array.isArray(row.domain_ids) ? row.domain_ids : [],
    competencyIds: Array.isArray(row.competency_ids) ? row.competency_ids : [],
    items: Array.isArray(row.items) ? row.items : [],
    estimatedMinutes: row.estimated_minutes ?? 30,
    status: row.status,
    version: row.version || '1.0.0',
    updatedAt: row.updated_at ?? nowIso,
  }));

  const resourceRows = (resourcesRes.data ?? []) as PublishedEditorialRow[];
  const resources: CanonicalResource[] = resourceRows.map((row) => ({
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
    learningObjectives: Array.isArray(row.learning_objectives) ? row.learning_objectives : [],
    domainIds: Array.isArray(row.domain_ids) ? row.domain_ids : [],
    competencyIds: Array.isArray(row.competency_ids) ? row.competency_ids : [],
    estimatedMinutes: row.estimated_minutes ?? 10,
    status: 'PUBLISHED',
    version: row.version || '1.0.0',
    publishedAt: row.published_at ?? row.updated_at ?? nowIso,
    updatedAt: row.updated_at ?? nowIso,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  }));

  const contents: ResourceContent[] = [];
  for (const row of resourceRows) {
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

  const assessments: AssessmentDefinition[] = ((assessmentsRes.data ?? []) as AssessmentRow[]).map(
    (row) => ({
      id: row.id,
      ...(row.resource_id ? { resourceId: row.resource_id } : {}),
      ...(row.learning_path_id ? { learningPathId: row.learning_path_id } : {}),
      format: row.format,
      title: {
        fr: row.title_fr,
        ar: row.title_ar ?? row.title_fr,
      },
      instructions: {
        fr: row.instructions_fr,
        ar: row.instructions_ar ?? row.instructions_fr,
      },
      passingScorePercent: row.passing_score_percent ?? 70,
      isCertifying: false,
      questions: Array.isArray(row.questions) ? row.questions : [],
      status: row.status,
      version: row.version || '1.0.0',
      updatedAt: row.updated_at ?? nowIso,
    }),
  );

  const db = new IspLearnDatabase();
  try {
    await db.transaction(
      'rw',
      [
        db.taxonomy_catalog,
        db.learning_paths,
        db.resources_catalog,
        db.resource_contents,
        db.assessments_catalog,
      ],
      async () => {
        if (taxonomyNodes.length > 0) {
          await db.taxonomy_catalog.bulkPut(taxonomyNodes);
        }
        if (learningPaths.length > 0) {
          await db.learning_paths.bulkPut(learningPaths);
        }
        if (resources.length > 0) {
          await db.resources_catalog.bulkPut(resources);
          await db.resource_contents.bulkPut(contents);
        }
        if (assessments.length > 0) {
          await db.assessments_catalog.bulkPut(assessments);
        }
      },
    );
  } finally {
    db.close();
  }

  return resources.length + learningPaths.length;
}
