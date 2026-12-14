import { assertNonCertifyingAssessment } from './business-rules';
import { isVisibleToLearners } from './editorial';
import type {
  AssessmentAnswer,
  AssessmentAttempt,
  AssessmentDefinition,
  AssessmentFormat,
  AssessmentQuestion,
  CanonicalResource,
  IsoDateTimeString,
  LearningPath,
  LocalizedText,
} from './entities';
import { IspLearnError } from './errors';

export const ASSESSMENT_FORMATS: readonly AssessmentFormat[] = [
  'MCQ',
  'CASE_VIGNETTE',
  'FLASHCARD_SELF_CHECK',
  'CLINICAL_REASONING_SCENARIO',
] as const;

export interface AssessmentQuestionEvaluation {
  questionId: string;
  selectedOptionIds: string[];
  correctOptionIds: string[];
  isCorrect: boolean;
  rationale: LocalizedText;
}

export interface FormativeAssessmentEvaluation {
  attempt: AssessmentAttempt;
  questionResults: AssessmentQuestionEvaluation[];
  correctCount: number;
  totalQuestions: number;
}

/**
 * Evaluates a single formative question by comparing valid deduplicated selections
 * against the canonical set of correctOptionIds (single or multiple choice).
 */
export function evaluateAssessmentQuestion(
  question: AssessmentQuestion,
  selectedOptionIds: readonly string[],
): AssessmentQuestionEvaluation {
  const validOptionIds = new Set(question.options.map((option) => option.id));
  const normalizedSelection: string[] = [];
  const seen = new Set<string>();

  for (const optionId of selectedOptionIds) {
    if (validOptionIds.has(optionId) && !seen.has(optionId)) {
      seen.add(optionId);
      normalizedSelection.push(optionId);
    }
  }

  const correctSet = new Set(question.correctOptionIds);
  const isCorrect =
    normalizedSelection.length === correctSet.size &&
    normalizedSelection.every((id) => correctSet.has(id));

  return {
    questionId: question.id,
    selectedOptionIds: normalizedSelection,
    correctOptionIds: [...question.correctOptionIds],
    isCorrect,
    rationale: question.rationale,
  };
}

/**
 * BR-13 / BR-14: Evaluates a local formative assessment across any of the 4 EVA-01 formats
 * without assigning a certifying grade or clinical validation.
 */
export function evaluateFormativeAssessment(
  assessment: AssessmentDefinition,
  answers: readonly AssessmentAnswer[],
  meta: { attemptId: string; completedAt: IsoDateTimeString },
): FormativeAssessmentEvaluation {
  assertNonCertifyingAssessment(assessment);

  if (assessment.questions.length === 0) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      'Cette évaluation formative ne contient aucune question.',
    );
  }

  const answersByQuestionId = new Map<string, readonly string[]>();
  for (const answer of answers) {
    answersByQuestionId.set(answer.questionId, answer.selectedOptionIds);
  }

  const questionResults: AssessmentQuestionEvaluation[] = [];
  const normalizedAnswers: AssessmentAnswer[] = [];
  let correctCount = 0;

  for (const question of assessment.questions) {
    const selected = answersByQuestionId.get(question.id) ?? [];
    const evaluation = evaluateAssessmentQuestion(question, selected);
    if (evaluation.isCorrect) {
      correctCount += 1;
    }
    questionResults.push(evaluation);
    normalizedAnswers.push({
      questionId: question.id,
      selectedOptionIds: evaluation.selectedOptionIds,
    });
  }

  const totalQuestions = assessment.questions.length;
  const scorePercent = Math.round((correctCount / totalQuestions) * 100);
  const passedFormativeThreshold = scorePercent >= assessment.passingScorePercent;

  const attempt: AssessmentAttempt = {
    id: meta.attemptId,
    assessmentId: assessment.id,
    ...(assessment.resourceId ? { resourceId: assessment.resourceId } : {}),
    ...(assessment.learningPathId ? { learningPathId: assessment.learningPathId } : {}),
    answers: normalizedAnswers,
    scorePercent,
    passedFormativeThreshold,
    isCertifying: false,
    completedAt: meta.completedAt,
  };

  return {
    attempt,
    questionResults,
    correctCount,
    totalQuestions,
  };
}

export interface ExpressReviewItem {
  id: string;
  assessmentId: string;
  assessmentFormat: AssessmentFormat;
  assessmentTitle: LocalizedText;
  resourceId?: string;
  learningPathId?: string;
  domainIds: string[];
  question: AssessmentQuestion;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed<T>(items: readonly T[], seed: number): T[] {
  const copy = [...items];
  const random = createMulberry32(seed);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function takeDiverseItems(
  bucket: readonly ExpressReviewItem[],
  targetCount: number,
  pickedIds: Set<string>,
  pickedAssessmentIds: Set<string>,
  target: ExpressReviewItem[],
): void {
  if (target.length >= targetCount || bucket.length === 0) {
    return;
  }

  const deferred: ExpressReviewItem[] = [];
  for (const item of bucket) {
    if (pickedIds.has(item.id)) {
      continue;
    }
    if (!pickedAssessmentIds.has(item.assessmentId)) {
      pickedIds.add(item.id);
      pickedAssessmentIds.add(item.assessmentId);
      target.push(item);
      if (target.length >= targetCount) {
        return;
      }
    } else {
      deferred.push(item);
    }
  }

  for (const item of deferred) {
    if (target.length >= targetCount) {
      return;
    }
    if (!pickedIds.has(item.id)) {
      pickedIds.add(item.id);
      target.push(item);
    }
  }
}

/**
 * Selects up to `count` distinct non-certifying formative items for a 2-minute express review,
 * prioritizing the nurse's pinned hospital service and MCQ/vignette single-choice questions.
 */
export function buildExpressReviewQuestions(
  assessments: readonly AssessmentDefinition[],
  pinnedServiceId: string | null,
  resources: readonly CanonicalResource[],
  count = 3,
  options?: {
    excludeItemIds?: readonly string[];
    seed?: number;
    learningPaths?: readonly LearningPath[];
  },
): ExpressReviewItem[] {
  if (count <= 0 || assessments.length === 0) {
    return [];
  }

  const resourceDomainsById = new Map<string, string[]>(
    resources.map((resource) => [resource.id, resource.domainIds]),
  );
  const pathDomainsById = new Map<string, string[]>(
    (options?.learningPaths ?? []).map((path) => [path.id, path.domainIds]),
  );

  const candidates: ExpressReviewItem[] = [];
  const seenIds = new Set<string>();
  const seenNormalizedPrompts = new Set<string>();

  for (const assessment of assessments) {
    if (
      !isVisibleToLearners(assessment.status) ||
      assessment.isCertifying !== false ||
      assessment.questions.length === 0
    ) {
      continue;
    }

    const domainSet = new Set<string>();
    if (assessment.resourceId) {
      for (const domainId of resourceDomainsById.get(assessment.resourceId) ?? []) {
        domainSet.add(domainId);
      }
    }
    if (assessment.learningPathId) {
      for (const domainId of pathDomainsById.get(assessment.learningPathId) ?? []) {
        domainSet.add(domainId);
      }
    }
    const domainIds = Array.from(domainSet);

    for (const question of assessment.questions) {
      if (question.options.length < 2 || question.correctOptionIds.length === 0) {
        continue;
      }
      const compositeId = `${assessment.id}::${question.id}`;
      const normalizedPrompt = question.prompt.fr.trim().toLowerCase();
      if (seenIds.has(compositeId) || (normalizedPrompt.length > 0 && seenNormalizedPrompts.has(normalizedPrompt))) {
        continue;
      }
      seenIds.add(compositeId);
      if (normalizedPrompt.length > 0) {
        seenNormalizedPrompts.add(normalizedPrompt);
      }

      candidates.push({
        id: compositeId,
        assessmentId: assessment.id,
        assessmentFormat: assessment.format,
        assessmentTitle: assessment.title,
        ...(assessment.resourceId ? { resourceId: assessment.resourceId } : {}),
        ...(assessment.learningPathId ? { learningPathId: assessment.learningPathId } : {}),
        domainIds,
        question,
      });
    }
  }

  if (candidates.length === 0) {
    return [];
  }

  const tiers: ExpressReviewItem[][] = [[], [], [], [], [], []];
  for (const item of candidates) {
    const isPinned = Boolean(pinnedServiceId && item.domainIds.includes(pinnedServiceId));
    const isPreferredFormat =
      item.assessmentFormat === 'MCQ' || item.assessmentFormat === 'CASE_VIGNETTE';
    const isSingleChoice = item.question.correctOptionIds.length === 1;

    let tierIndex = 5;
    if (isPinned) {
      if (isPreferredFormat && isSingleChoice) {
        tierIndex = 0;
      } else if (isPreferredFormat) {
        tierIndex = 1;
      } else {
        tierIndex = 2;
      }
    } else if (isPreferredFormat && isSingleChoice) {
      tierIndex = 3;
    } else if (isPreferredFormat) {
      tierIndex = 4;
    }

    tiers[tierIndex].push(item);
  }

  const excludedSet = new Set(options?.excludeItemIds ?? []);
  const seed = options?.seed;

  const freshBuckets: ExpressReviewItem[][] = [];
  const seenBuckets: ExpressReviewItem[][] = [];

  for (let i = 0; i < tiers.length; i += 1) {
    const orderedBucket =
      seed !== undefined ? shuffleWithSeed(tiers[i], seed + i * 97) : tiers[i];
    const fresh: ExpressReviewItem[] = [];
    const seen: ExpressReviewItem[] = [];
    for (const item of orderedBucket) {
      if (excludedSet.has(item.id)) {
        seen.push(item);
      } else {
        fresh.push(item);
      }
    }
    freshBuckets.push(fresh);
    seenBuckets.push(seen);
  }

  const selected: ExpressReviewItem[] = [];
  const pickedIds = new Set<string>();
  const pickedAssessmentIds = new Set<string>();

  for (const freshBucket of freshBuckets) {
    if (selected.length >= count) {
      break;
    }
    takeDiverseItems(freshBucket, count, pickedIds, pickedAssessmentIds, selected);
  }

  for (const seenBucket of seenBuckets) {
    if (selected.length >= count) {
      break;
    }
    takeDiverseItems(seenBucket, count, pickedIds, pickedAssessmentIds, selected);
  }

  return selected.slice(0, count);
}
