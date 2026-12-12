import { createClient } from '@supabase/supabase-js';
import type {
  AssessmentDefinition,
  AssessmentQuestion,
  CanonicalResource,
  LearningPath,
  LearningPathCompletionCriteria,
  LearningPathItem,
  LocalizedResourceContentVariant,
  LocalizedText,
  ResourceContent,
  ResourceSection,
  TaxonomyNode,
} from '../../domain';
import { getDefaultIspLearnDatabase, type IspLearnDatabase } from '../database';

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

export interface PublishedEditorialRow {
  id: string;
  canonical_slug: string;
  version: string | null;
  kind: CanonicalResource['kind'] | null;
  status?: 'PUBLISHED' | 'UPDATE_NEEDED' | null;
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

function toLocalizedText(
  frRaw: string | null | undefined,
  arRaw: string | null | undefined,
  fallbackFr: string,
): LocalizedText {
  const fr = frRaw && frRaw.trim().length > 0 ? frRaw : fallbackFr;
  const ar = arRaw && arRaw.trim().length > 0 ? arRaw : undefined;
  return ar ? { fr, ar } : { fr };
}

export function mapPublishedEditorialResource(
  row: PublishedEditorialRow,
  nowIso: string,
): CanonicalResource {
  const titleFr = row.title_fr && row.title_fr.trim().length > 0 ? row.title_fr : row.canonical_slug;
  return {
    id: row.id,
    slug: row.canonical_slug,
    kind: row.kind ?? 'LESSON',
    title: toLocalizedText(row.title_fr, row.title_ar, row.canonical_slug),
    summary: toLocalizedText(row.summary_fr, row.summary_ar, titleFr),
    learningObjectives: Array.isArray(row.learning_objectives) ? row.learning_objectives : [],
    domainIds: Array.isArray(row.domain_ids) ? row.domain_ids : [],
    competencyIds: Array.isArray(row.competency_ids) ? row.competency_ids : [],
    estimatedMinutes: row.estimated_minutes ?? 10,
    status: row.status === 'UPDATE_NEEDED' ? 'UPDATE_NEEDED' : 'PUBLISHED',
    version: row.version || '1.0.0',
    publishedAt: row.published_at ?? row.updated_at ?? nowIso,
    updatedAt: row.updated_at ?? nowIso,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  };
}

export function buildLocalizedResourceContent(
  row: PublishedEditorialRow,
  nowIso: string,
): ResourceContent {
  const updatedAt = row.updated_at ?? nowIso;
  const version = row.version || '1.0.0';
  const titleFr = row.title_fr && row.title_fr.trim().length > 0 ? row.title_fr : row.canonical_slug;
  const titleAr = row.title_ar && row.title_ar.trim().length > 0 ? row.title_ar : titleFr;

  const hasFrBody =
    typeof row.body_markdown_fr === 'string' && row.body_markdown_fr.trim().length > 0;
  const hasArBody =
    typeof row.body_markdown_ar === 'string' && row.body_markdown_ar.trim().length > 0;

  const frSections: ResourceSection[] = hasFrBody
    ? [
        {
          id: `${row.id}-fr-1`,
          heading: titleFr,
          bodyMarkdown: row.body_markdown_fr!,
          order: 0,
        },
      ]
    : [];

  const arSections: ResourceSection[] = hasArBody
    ? [
        {
          id: `${row.id}-ar-1`,
          heading: titleAr,
          bodyMarkdown: row.body_markdown_ar!,
          order: 0,
        },
      ]
    : [];

  const locales: Partial<Record<'fr' | 'ar', LocalizedResourceContentVariant>> = {};
  if (frSections.length > 0) {
    locales.fr = { sections: frSections };
  }
  if (arSections.length > 0) {
    locales.ar = { sections: arSections };
  }

  const defaultLocale = frSections.length > 0 ? 'fr' : arSections.length > 0 ? 'ar' : 'fr';
  const defaultSections = defaultLocale === 'ar' ? arSections : frSections;

  return {
    resourceId: row.id,
    version,
    locale: defaultLocale,
    sections: defaultSections,
    references: [],
    keyTakeaways: [],
    ...(Object.keys(locales).length > 0 ? { locales } : {}),
    updatedAt,
  };
}

export interface PublishedCatalogSnapshot {
  taxonomyNodes: TaxonomyNode[] | null;
  learningPaths: LearningPath[] | null;
  resources: CanonicalResource[] | null;
  contents: ResourceContent[] | null;
  assessments: AssessmentDefinition[] | null;
}

async function pruneStaleKeys<T extends { id: string }>(
  table: { toCollection: () => { primaryKeys: () => Promise<string[]> }; bulkDelete: (keys: string[]) => Promise<void> },
  incomingItems: readonly T[],
): Promise<void> {
  const incomingIds = new Set(incomingItems.map((item) => item.id));
  const existingKeys = await table.toCollection().primaryKeys();
  const staleKeys = existingKeys.filter((key) => !incomingIds.has(key));
  if (staleKeys.length > 0) {
    await table.bulkDelete(staleKeys);
  }
}

export async function applyPublishedCatalogSnapshotToLocalDb(
  db: IspLearnDatabase,
  snapshot: PublishedCatalogSnapshot,
): Promise<number> {
  const { taxonomyNodes, learningPaths, resources, contents, assessments } = snapshot;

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
      if (taxonomyNodes && taxonomyNodes.length > 0) {
        await db.taxonomy_catalog.bulkPut(taxonomyNodes);
      }
      if (learningPaths && learningPaths.length > 0) {
        await db.learning_paths.bulkPut(learningPaths);
        await pruneStaleKeys(db.learning_paths, learningPaths);
      }
      if (resources && resources.length > 0) {
        await db.resources_catalog.bulkPut(resources);
        await pruneStaleKeys(db.resources_catalog, resources);

        if (contents) {
          await db.resource_contents.bulkPut(contents);
          const activeResourceIds = new Set(resources.map((item) => item.id));
          const existingContentKeys = await db.resource_contents.toCollection().primaryKeys();
          const staleContentKeys = existingContentKeys.filter(
            (key) => !activeResourceIds.has(key),
          );
          if (staleContentKeys.length > 0) {
            await db.resource_contents.bulkDelete(staleContentKeys);
          }
        }
      }
      if (assessments && assessments.length > 0) {
        await db.assessments_catalog.bulkPut(assessments);
        await pruneStaleKeys(db.assessments_catalog, assessments);
      }
    },
  );

  return (resources?.length ?? 0) + (learningPaths?.length ?? 0);
}

export async function syncPublishedCatalogToLocalDb(targetDb?: IspLearnDatabase): Promise<number> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (!supabaseUrl || !supabaseAnonKey || !navigator.onLine) {
    return 0;
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  const nowIso = new Date().toISOString();

  const [taxonomyRes, pathsRes, resourcesRes, assessmentsRes] = await Promise.all([
    supabase
      .from('editorial_taxonomy')
      .select(
        'id,kind,code,title_fr,title_ar,description_fr,description_ar,parent_id,sort_order,updated_at',
      ),
    supabase
      .from('editorial_learning_paths')
      .select(
        'id,slug,title_fr,title_ar,summary_fr,summary_ar,learning_objectives,completion_criteria,domain_ids,competency_ids,items,estimated_minutes,status,version,updated_at',
      )
      .in('status', ['PUBLISHED', 'UPDATE_NEEDED']),
    supabase
      .from('editorial_resources')
      .select(
        'id,canonical_slug,version,kind,status,title_fr,title_ar,summary_fr,summary_ar,body_markdown_fr,body_markdown_ar,learning_objectives,domain_ids,competency_ids,estimated_minutes,published_at,updated_at',
      )
      .in('status', ['PUBLISHED', 'UPDATE_NEEDED']),
    supabase
      .from('editorial_assessments')
      .select(
        'id,resource_id,learning_path_id,format,title_fr,title_ar,instructions_fr,instructions_ar,passing_score_percent,questions,status,version,updated_at',
      )
      .in('status', ['PUBLISHED', 'UPDATE_NEEDED']),
  ]);

  const taxonomyNodes: TaxonomyNode[] | null = taxonomyRes.error
    ? null
    : ((taxonomyRes.data ?? []) as TaxonomyRow[]).map((row) => ({
        id: row.id,
        kind: row.kind,
        code: row.code,
        title: toLocalizedText(row.title_fr, row.title_ar, row.code),
        ...(row.description_fr
          ? {
              description: toLocalizedText(row.description_fr, row.description_ar, row.description_fr),
            }
          : {}),
        ...(row.parent_id ? { parentId: row.parent_id } : {}),
        order: row.sort_order ?? 0,
        updatedAt: row.updated_at ?? nowIso,
      }));

  const learningPaths: LearningPath[] | null = pathsRes.error
    ? null
    : ((pathsRes.data ?? []) as LearningPathRow[]).map((row) => ({
        id: row.id,
        slug: row.slug,
        title: toLocalizedText(row.title_fr, row.title_ar, row.slug),
        summary: toLocalizedText(row.summary_fr, row.summary_ar, row.slug),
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

  const resourceRows = resourcesRes.error ? null : ((resourcesRes.data ?? []) as PublishedEditorialRow[]);
  const resources: CanonicalResource[] | null = resourceRows
    ? resourceRows.map((row) => mapPublishedEditorialResource(row, nowIso))
    : null;
  const contents: ResourceContent[] | null = resourceRows
    ? resourceRows.map((row) => buildLocalizedResourceContent(row, nowIso))
    : null;

  const assessments: AssessmentDefinition[] | null = assessmentsRes.error
    ? null
    : ((assessmentsRes.data ?? []) as AssessmentRow[]).map((row) => ({
        id: row.id,
        ...(row.resource_id ? { resourceId: row.resource_id } : {}),
        ...(row.learning_path_id ? { learningPathId: row.learning_path_id } : {}),
        format: row.format,
        title: toLocalizedText(row.title_fr, row.title_ar, row.id),
        instructions: toLocalizedText(row.instructions_fr, row.instructions_ar, row.title_fr),
        passingScorePercent: row.passing_score_percent ?? 70,
        isCertifying: false,
        questions: Array.isArray(row.questions) ? row.questions : [],
        status: row.status,
        version: row.version || '1.0.0',
        updatedAt: row.updated_at ?? nowIso,
      }));

  const db = targetDb ?? getDefaultIspLearnDatabase();
  return applyPublishedCatalogSnapshotToLocalDb(db, {
    taxonomyNodes,
    learningPaths,
    resources,
    contents,
    assessments,
  });
}
