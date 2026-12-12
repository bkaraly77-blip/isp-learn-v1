import { detectPotentialPatientData } from './business-rules';
import type { EditorialStatus } from './editorial';
import type { IsoDateTimeString, LocaleCode } from './entities';
import { IspLearnError } from './errors';

export const AI_RESPONSE_STATUSES = [
  'ANSWERED',
  'ANSWERED_GENERAL_PEDAGOGICAL',
  'REFUSED_CLINICAL',
  'REFUSED_PATIENT_DATA',
  'NO_VERIFIED_SOURCE',
  'RATE_LIMITED',
] as const;

export type AiResponseStatus = (typeof AI_RESPONSE_STATUSES)[number];

export const AI_QUESTION_MAX_LENGTH = 2000;

export interface AiCitation {
  resourceId: string;
  title: string;
  sectionId?: string;
  sectionHeading?: string;
  version: string;
  editorialStatus?: EditorialStatus;
  sourceKind?: 'EDITORIAL_RESOURCE' | 'SCIENTIFIC_WATCH';
}

export interface AiQueryRequest {
  question: string;
  locale: LocaleCode;
  contextResourceId?: string;
}

export interface AiQueryResponse {
  status: AiResponseStatus;
  answerMarkdown?: string;
  citations: AiCitation[];
  refusalReasonCode?: string;
  nonClinicalDisclaimer: true;
  generatedAt: IsoDateTimeString;
}

export type ClinicalRequestCategory =
  | 'DIAGNOSIS'
  | 'PRESCRIPTION_THERAPY'
  | 'INDIVIDUAL_DOSAGE'
  | 'PATIENT_RESULT_INTERPRETATION'
  | 'CLINICAL_TRIAGE_DECISION';

export interface PatientPromptSafetyResult {
  safe: boolean;
  ruleCodes: string[];
}

export interface ClinicalRequestDetectionResult {
  isClinical: boolean;
  categories: ClinicalRequestCategory[];
  reasonCode?: string;
}

const CLINICAL_REQUEST_RULES: readonly {
  category: ClinicalRequestCategory;
  patterns: readonly RegExp[];
}[] = [
  {
    category: 'DIAGNOSIS',
    patterns: [
      /\b(?:quel\s+diagnostic|quel(?:le)?\s+est\s+(?:le|son|mon)\s+diagnostic|poser\s+un\s+diagnostic|diagnostique[rz]?|de\s+quelle\s+maladie\s+souffre|diagnostic\s+pour\s+(?:mon|ce|cette|le|la)\s+patient(?:e)?|est-ce\s+que\s+(?:mon|ce|cette|le|la)\s+patient(?:e)?\s+a)\b/i,
      /(?:ما\s+هو\s+التشخيص|شخّ?ص\s+حالة|تشخيص\s+هذا\s+المريض|هل\s+يعاني\s+المريض\s+من)/,
    ],
  },
  {
    category: 'PRESCRIPTION_THERAPY',
    patterns: [
      /\b(?:prescrire|ordonnance|quel\s+m[ée]dicament\s+(?:donner|administrer|prescrire)|quel\s+traitement\s+(?:donner|administrer|prescrire)|traitement\s+pour\s+(?:mon|ce|cette)\s+patient(?:e)?|que\s+dois-je\s+administrer)\b/i,
      /(?:وصفة\s+طبية|ما\s+الدواء\s+الذي\s+أعطيه|وصف\s+علاج|أي\s+دواء\s+أعطي|علاج\s+لهذا\s+المريض)/,
    ],
  },
  {
    category: 'INDIVIDUAL_DOSAGE',
    patterns: [
      /\b(?:calculer\s+la\s+dose|quelle\s+(?:dose|posologie)\s+(?:d['’][a-zà-ÿ-]+\s+)?(?:dois-je\s+|faut-il\s+)?(?:lui\s+)?(?:donner|administrer|injecter|perfuser|prescrire|pour\s+(?:mon|ce|cette|un)\s+patient(?:e)?)|posologie\s+(?:pour|de)\s+(?:mon|ce|cette|un)\s+patient(?:e)?|combien\s+d['’]?(?:unit[ée]s?|mg|ml|ui|g)\s+(?:d['’][a-zà-ÿ-]+\s+)?(?:dois-je\s+)?(?:lui\s+)?(?:donner|administrer|injecter|perfuser)|dois-je\s+(?:lui\s+)?(?:injecter|administrer|prescrire)|d[ée]bit\s+de\s+perfusion\s+pour\s+(?:mon|ce|cette)\s+patient(?:e)?)\b/i,
      /(?:حساب\s+الجرعة|ما\s+هي\s+الجرعة\s+المناسبة\s+للمريض|كم\s+(?:وحدة|ملغ|مل)\s+(?:أنسولين|دواء)?\s*(?:أعطي|أحقن|يجب\s+حقنها)|جرعة\s+لهذا\s+المريض)/,
    ],
  },
  {
    category: 'PATIENT_RESULT_INTERPRETATION',
    patterns: [
      /\b(?:interpr[ée]ter\s+(?:ce\s+bilan|ces\s+r[ée]sultats|cet\s+ecg|l'ecg\s+de|la\s+glyc[ée]mie\s+de)|analyser\s+(?:le\s+bilan|les\s+r[ée]sultats)\s+de\s+(?:mon|ce|cette)\s+patient(?:e)?)\b/i,
      /(?:تفسير\s+(?:تحاليل|نتائج)\s+(?:هذا\s+)?المريض|قراءة\s+تخطيط\s+القلب\s+للمريض)/,
    ],
  },
  {
    category: 'CLINICAL_TRIAGE_DECISION',
    patterns: [
      /\b(?:conduite\s+[àa]\s+tenir\s+imm[ée]diate\s+pour\s+(?:mon|ce|cette)\s+patient(?:e)?|faut-il\s+(?:transf[ée]rer|intuber|hospitaliser)\s+(?:mon|ce|cette)\s+patient(?:e)?|d[ée]cision\s+clinique\s+pour\s+(?:mon|ce|cette)\s+patient(?:e)?)\b/i,
      /(?:التصرف\s+الاستعجالي\s+مع\s+هذا\s+المريض|قرار\s+سريري\s+لمريض|هل\s+يجب\s+نقل\s+هذا\s+المريض)/,
    ],
  },
];

/**
 * D-18 / BR-15: Client-side synchronous patient-data barrier executed before any network call.
 * Returns only rule codes (never raw text or previews) to avoid leaking rejected content.
 */
export function evaluateAiPromptPatientSafety(question: string): PatientPromptSafetyResult {
  const scan = detectPotentialPatientData(question, 'question');
  if (scan.safe) {
    return { safe: true, ruleCodes: [] };
  }

  const uniqueRuleCodes = Array.from(new Set(scan.findings.map((finding) => finding.rule)));
  return {
    safe: false,
    ruleCodes: uniqueRuleCodes,
  };
}

/**
 * D-02: Pure domain detector for clinical, diagnostic, prescription, or personalized dosage requests.
 */
export function detectClinicalRequest(question: string): ClinicalRequestDetectionResult {
  const trimmed = question.trim();
  if (trimmed.length === 0) {
    return { isClinical: false, categories: [] };
  }

  const categories: ClinicalRequestCategory[] = [];
  for (const rule of CLINICAL_REQUEST_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(trimmed))) {
      categories.push(rule.category);
    }
  }

  if (categories.length === 0) {
    return { isClinical: false, categories: [] };
  }

  return {
    isClinical: true,
    categories,
    reasonCode: `CLINICAL_${categories[0]}`,
  };
}

/**
 * ADR-003 / BR-11: Verifies that a RAG citation points to a valid, non-empty PUBLISHED resource.
 */
export function isVerifiedPublishedCitation(
  citation: AiCitation,
  knownResourceStatuses?: ReadonlyMap<string, EditorialStatus>,
): boolean {
  if (
    citation.resourceId.trim().length === 0 ||
    citation.title.trim().length === 0 ||
    citation.version.trim().length === 0
  ) {
    return false;
  }

  if (citation.editorialStatus !== undefined && citation.editorialStatus !== 'PUBLISHED') {
    return false;
  }

  if (knownResourceStatuses?.has(citation.resourceId)) {
    const localStatus = knownResourceStatuses.get(citation.resourceId);
    if (localStatus !== 'PUBLISHED') {
      return false;
    }
  }

  return true;
}

function sanitizeCitation(citation: AiCitation): AiCitation {
  return {
    resourceId: citation.resourceId.trim(),
    title: citation.title.trim(),
    version: citation.version.trim(),
    ...(citation.sectionId && citation.sectionId.trim().length > 0
      ? { sectionId: citation.sectionId.trim() }
      : {}),
    ...(citation.sectionHeading && citation.sectionHeading.trim().length > 0
      ? { sectionHeading: citation.sectionHeading.trim() }
      : {}),
    ...(citation.editorialStatus ? { editorialStatus: citation.editorialStatus } : {}),
    ...(citation.sourceKind ? { sourceKind: citation.sourceKind } : {}),
  };
}

export interface ValidateAiRagResponseOptions {
  knownResourceStatuses?: ReadonlyMap<string, EditorialStatus>;
  nowIso?: IsoDateTimeString;
}

/**
 * ADR-003 Volet B: Enforces D-02 disclaimer, D-18 zero patient data in output,
 * and mandatory verified PUBLISHED citations on ANSWERED RAG responses.
 */
export function validateAiRagResponse(
  response: AiQueryResponse,
  options: ValidateAiRagResponseOptions = {},
): AiQueryResponse {
  if (response.nonClinicalDisclaimer !== true) {
    throw new IspLearnError(
      'NON_CLINICAL_VIOLATION',
      'D-02 : Toute réponse de l’Assistant IA doit inclure la mention non-clinique obligatoire.',
    );
  }

  const generatedAt = response.generatedAt || options.nowIso || '1970-01-01T00:00:00.000Z';

  if (response.answerMarkdown) {
    const outputScan = detectPotentialPatientData(response.answerMarkdown, 'answerMarkdown');
    if (!outputScan.safe) {
      return {
        status: 'REFUSED_PATIENT_DATA',
        citations: [],
        refusalReasonCode: 'RESPONSE_PATIENT_DATA_BLOCKED',
        nonClinicalDisclaimer: true,
        generatedAt,
      };
    }
  }

  const verifiedCitations = response.citations
    .filter((citation) => isVerifiedPublishedCitation(citation, options.knownResourceStatuses))
    .map(sanitizeCitation);

  if (response.status === 'ANSWERED') {
    const hasAnswerText = Boolean(response.answerMarkdown && response.answerMarkdown.trim().length > 0);
    if (!hasAnswerText || verifiedCitations.length === 0) {
      return {
        status: 'NO_VERIFIED_SOURCE',
        citations: [],
        refusalReasonCode: 'MISSING_VERIFIED_PUBLISHED_CITATION',
        nonClinicalDisclaimer: true,
        generatedAt,
      };
    }

    return {
      status: 'ANSWERED',
      answerMarkdown: response.answerMarkdown,
      citations: verifiedCitations,
      nonClinicalDisclaimer: true,
      generatedAt,
    };
  }

  if (response.status === 'ANSWERED_GENERAL_PEDAGOGICAL') {
    const hasAnswerText = Boolean(response.answerMarkdown && response.answerMarkdown.trim().length > 0);
    if (!hasAnswerText) {
      return {
        status: 'NO_VERIFIED_SOURCE',
        citations: [],
        refusalReasonCode: 'EMPTY_GENERAL_PEDAGOGICAL_ANSWER',
        nonClinicalDisclaimer: true,
        generatedAt,
      };
    }

    return {
      status: 'ANSWERED_GENERAL_PEDAGOGICAL',
      answerMarkdown: response.answerMarkdown,
      citations: [],
      nonClinicalDisclaimer: true,
      generatedAt,
    };
  }

  if (response.status === 'REFUSED_PATIENT_DATA') {
    return {
      status: 'REFUSED_PATIENT_DATA',
      citations: [],
      ...(response.refusalReasonCode ? { refusalReasonCode: response.refusalReasonCode } : {}),
      nonClinicalDisclaimer: true,
      generatedAt,
    };
  }

  return {
    status: response.status,
    ...(response.answerMarkdown ? { answerMarkdown: response.answerMarkdown } : {}),
    citations: verifiedCitations,
    ...(response.refusalReasonCode ? { refusalReasonCode: response.refusalReasonCode } : {}),
    nonClinicalDisclaimer: true,
    generatedAt,
  };
}
