import { isVisibleToLearners } from './editorial';
import type {
  AssessmentDefinition,
  AssessmentFormat,
  CanonicalResource,
  LearningPath,
  LocaleCode,
  LocalizedText,
  PersonalNoteEntry,
  ResourceContent,
  ResourceKind,
  TaxonomyNode,
} from './entities';

export type LocalSearchItemKind = 'LEARNING_PATH' | 'RESOURCE' | 'ASSESSMENT' | 'NOTE';

export interface LocalSearchCorpus {
  taxonomy: TaxonomyNode[];
  paths: LearningPath[];
  resources: CanonicalResource[];
  resourceContents: ResourceContent[];
  assessments: AssessmentDefinition[];
  notes: PersonalNoteEntry[];
}

export interface LocalSearchResult {
  id: string;
  kind: LocalSearchItemKind;
  title: LocalizedText;
  snippet: string;
  matchedFields: string[];
  score: number;
  resourceId?: string;
  learningPathId?: string;
  assessmentId?: string;
  resourceKind?: ResourceKind;
  assessmentFormat?: AssessmentFormat;
}

export interface LocalSearchOptions {
  kindFilter?: LocalSearchItemKind | 'ALL';
  locale?: LocaleCode;
}

const ARABIC_DIACRITICS_AND_TATWEEL = /[\u064B-\u065F\u0670\u0640]/g;
const LATIN_DIACRITICS = /[\u0300-\u036f]/g;

/**
 * Normalizes French accents and Arabic diacritics/alef variants for deterministic local search.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(LATIN_DIACRITICS, '')
    .replace(ARABIC_DIACRITICS_AND_TATWEEL, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function stripMarkdownSyntax(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/\|/g, ' ')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateSnippet(text: string, maxLength = 160): string {
  const clean = stripMarkdownSyntax(text);
  if (clean.length <= maxLength) {
    return clean;
  }
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

function extractLocalizedStrings(text: LocalizedText | undefined): string[] {
  if (!text) {
    return [];
  }
  return text.ar ? [text.fr, text.ar] : [text.fr];
}

function extractResourceContentStrings(content: ResourceContent | undefined): {
  sectionHeadings: string[];
  sectionBodies: string[];
  takeaways: string[];
} {
  if (!content) {
    return { sectionHeadings: [], sectionBodies: [], takeaways: [] };
  }

  const headings = new Set<string>();
  const bodies = new Set<string>();
  const takeaways = new Set<string>();

  const collect = (
    sections: ResourceContent['sections'],
    variantTakeaways: readonly string[] | undefined,
  ) => {
    for (const section of sections) {
      if (section.heading.trim().length > 0) {
        headings.add(section.heading);
      }
      if (section.bodyMarkdown.trim().length > 0) {
        bodies.add(section.bodyMarkdown);
      }
    }
    if (variantTakeaways) {
      for (const item of variantTakeaways) {
        if (item.trim().length > 0) {
          takeaways.add(item);
        }
      }
    }
  };

  collect(content.sections, content.keyTakeaways);
  if (content.locales?.fr) {
    collect(content.locales.fr.sections, content.locales.fr.keyTakeaways);
  }
  if (content.locales?.ar) {
    collect(content.locales.ar.sections, content.locales.ar.keyTakeaways);
  }

  return {
    sectionHeadings: Array.from(headings),
    sectionBodies: Array.from(bodies),
    takeaways: Array.from(takeaways),
  };
}

interface SearchableField {
  field: string;
  rawValues: string[];
  weight: number;
}

function evaluateCandidateFields(
  tokens: readonly string[],
  fields: readonly SearchableField[],
): { score: number; matchedFields: string[]; firstMatchedRaw: string | null } {
  const normalizedCombined = normalizeSearchText(
    fields.flatMap((field) => field.rawValues).join(' '),
  );

  if (tokens.length === 0 || !tokens.every((token) => normalizedCombined.includes(token))) {
    return { score: 0, matchedFields: [], firstMatchedRaw: null };
  }

  let score = 0;
  const matchedFields: string[] = [];
  let firstMatchedRaw: string | null = null;

  for (const field of fields) {
    let fieldMatched = false;
    for (const raw of field.rawValues) {
      const normalized = normalizeSearchText(raw);
      if (normalized.length === 0) {
        continue;
      }
      let tokenHits = 0;
      for (const token of tokens) {
        if (normalized.includes(token)) {
          tokenHits += 1;
        }
      }
      if (tokenHits > 0) {
        fieldMatched = true;
        score += field.weight * tokenHits;
        if (firstMatchedRaw === null) {
          firstMatchedRaw = raw;
        }
      }
    }
    if (fieldMatched) {
      matchedFields.push(field.field);
    }
  }

  return { score, matchedFields, firstMatchedRaw };
}

function pickPreferredSnippet(
  fallbackLocalized: LocalizedText | undefined,
  firstMatchedRaw: string | null,
  locale: LocaleCode,
): string {
  if (firstMatchedRaw) {
    return truncateSnippet(firstMatchedRaw);
  }
  if (!fallbackLocalized) {
    return '';
  }
  const localized =
    locale === 'ar' && fallbackLocalized.ar ? fallbackLocalized.ar : fallbackLocalized.fr;
  return truncateSnippet(localized);
}

/**
 * BR-15: Instant 100% local full-text search across visible learning paths,
 * canonical resources, resource contents, formative assessments, and anonymized notes.
 * Never persists search history and performs zero network calls.
 */
export function searchLocalCorpus(
  query: string,
  corpus: LocalSearchCorpus,
  options: LocalSearchOptions = {},
): LocalSearchResult[] {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length === 0) {
    return [];
  }

  const tokens = Array.from(new Set(normalizedQuery.split(' ').filter((token) => token.length > 0)));
  if (tokens.length === 0) {
    return [];
  }

  const kindFilter = options.kindFilter ?? 'ALL';
  const locale = options.locale ?? 'fr';

  const taxonomyById = new Map<string, TaxonomyNode>(
    corpus.taxonomy.map((node) => [node.id, node]),
  );
  const contentByResourceId = new Map<string, ResourceContent>(
    corpus.resourceContents.map((content) => [content.resourceId, content]),
  );

  const visiblePaths = corpus.paths.filter((path) => isVisibleToLearners(path.status));
  const visibleResources = corpus.resources.filter((resource) =>
    isVisibleToLearners(resource.status),
  );
  const visibleResourceById = new Map<string, CanonicalResource>(
    visibleResources.map((resource) => [resource.id, resource]),
  );
  const visibleAssessments = corpus.assessments.filter((assessment) =>
    isVisibleToLearners(assessment.status),
  );

  const results: LocalSearchResult[] = [];

  if (kindFilter === 'ALL' || kindFilter === 'LEARNING_PATH') {
    for (const path of visiblePaths) {
      const taxonomyStrings = [...path.domainIds, ...path.competencyIds].flatMap((id) =>
        extractLocalizedStrings(taxonomyById.get(id)?.title),
      );
      const match = evaluateCandidateFields(tokens, [
        { field: 'title', rawValues: extractLocalizedStrings(path.title), weight: 10 },
        { field: 'summary', rawValues: extractLocalizedStrings(path.summary), weight: 5 },
        {
          field: 'objectives',
          rawValues: path.learningObjectives.flatMap(extractLocalizedStrings),
          weight: 4,
        },
        { field: 'taxonomy', rawValues: taxonomyStrings, weight: 3 },
      ]);
      if (match.score > 0) {
        results.push({
          id: `path:${path.id}`,
          kind: 'LEARNING_PATH',
          title: path.title,
          snippet: pickPreferredSnippet(path.summary, match.firstMatchedRaw, locale),
          matchedFields: match.matchedFields,
          score: match.score,
          learningPathId: path.id,
        });
      }
    }
  }

  if (kindFilter === 'ALL' || kindFilter === 'RESOURCE') {
    for (const resource of visibleResources) {
      const content = contentByResourceId.get(resource.id);
      const taxonomyStrings = [...resource.domainIds, ...resource.competencyIds].flatMap((id) =>
        extractLocalizedStrings(taxonomyById.get(id)?.title),
      );
      const { sectionHeadings, sectionBodies, takeaways } = extractResourceContentStrings(content);

      const match = evaluateCandidateFields(tokens, [
        { field: 'title', rawValues: extractLocalizedStrings(resource.title), weight: 10 },
        { field: 'summary', rawValues: extractLocalizedStrings(resource.summary), weight: 6 },
        {
          field: 'objectives',
          rawValues: resource.learningObjectives.flatMap(extractLocalizedStrings),
          weight: 4,
        },
        { field: 'taxonomy', rawValues: taxonomyStrings, weight: 3 },
        { field: 'sections', rawValues: [...sectionHeadings, ...takeaways], weight: 4 },
        { field: 'content', rawValues: sectionBodies, weight: 2 },
      ]);

      if (match.score > 0) {
        results.push({
          id: `resource:${resource.id}`,
          kind: 'RESOURCE',
          title: resource.title,
          snippet: pickPreferredSnippet(resource.summary, match.firstMatchedRaw, locale),
          matchedFields: match.matchedFields,
          score: match.score,
          resourceId: resource.id,
          resourceKind: resource.kind,
        });
      }
    }
  }

  if (kindFilter === 'ALL' || kindFilter === 'ASSESSMENT') {
    for (const assessment of visibleAssessments) {
      const questionStrings = assessment.questions.flatMap((question) => [
        ...extractLocalizedStrings(question.prompt),
        ...question.options.flatMap((option) => extractLocalizedStrings(option.label)),
        ...extractLocalizedStrings(question.rationale),
      ]);

      const match = evaluateCandidateFields(tokens, [
        { field: 'title', rawValues: extractLocalizedStrings(assessment.title), weight: 10 },
        {
          field: 'instructions',
          rawValues: extractLocalizedStrings(assessment.instructions),
          weight: 5,
        },
        { field: 'questions', rawValues: questionStrings, weight: 3 },
      ]);

      if (match.score > 0) {
        results.push({
          id: `assessment:${assessment.id}`,
          kind: 'ASSESSMENT',
          title: assessment.title,
          snippet: pickPreferredSnippet(assessment.instructions, match.firstMatchedRaw, locale),
          matchedFields: match.matchedFields,
          score: match.score,
          assessmentId: assessment.id,
          assessmentFormat: assessment.format,
          ...(assessment.resourceId ? { resourceId: assessment.resourceId } : {}),
          ...(assessment.learningPathId ? { learningPathId: assessment.learningPathId } : {}),
        });
      }
    }
  }

  if (kindFilter === 'ALL' || kindFilter === 'NOTE') {
    for (const note of corpus.notes) {
      const resource = visibleResourceById.get(note.resourceId);
      if (!resource) {
        continue;
      }
      const match = evaluateCandidateFields(tokens, [
        { field: 'note', rawValues: [note.body], weight: 6 },
        { field: 'resourceTitle', rawValues: extractLocalizedStrings(resource.title), weight: 3 },
      ]);
      if (match.score > 0) {
        results.push({
          id: `note:${note.id}`,
          kind: 'NOTE',
          title: resource.title,
          snippet: truncateSnippet(note.body),
          matchedFields: match.matchedFields,
          score: match.score,
          resourceId: resource.id,
        });
      }
    }
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const titleA = locale === 'ar' && a.title.ar ? a.title.ar : a.title.fr;
    const titleB = locale === 'ar' && b.title.ar ? b.title.ar : b.title.fr;
    return titleA.localeCompare(titleB);
  });
}
