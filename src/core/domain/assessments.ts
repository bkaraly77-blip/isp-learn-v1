import { assertNonCertifyingAssessment } from './business-rules';
import type {
  AssessmentAnswer,
  AssessmentAttempt,
  AssessmentDefinition,
  AssessmentFormat,
  AssessmentQuestion,
  IsoDateTimeString,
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
