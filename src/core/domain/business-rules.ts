import type {
  AssessmentDefinition,
  CanonicalResource,
  IsoDateTimeString,
  LearningPath,
  LocalizedText,
  UserPreferences,
  WeeklyPlanItem,
} from './entities';
import { IspLearnError } from './errors';

export const NON_CLINICAL_NOTICE_FR =
  'ISP-Learn est exclusivement une plateforme de formation continue et documentaire : aucune aide à la décision clinique, aucun diagnostic ni recommandation thérapeutique personnalisée pour un patient.';

export const BUSINESS_RULES_CATALOG = {
  'BR-01': 'Ressource canonique unique (pas de duplication entre domaines et compétences).',
  'BR-02': 'Objectifs et critères d’achèvement définis à l’avance.',
  'BR-03': 'Ressources facultatives non bloquantes.',
  'BR-04': 'Position de lecture strictement séparée de la progression pédagogique.',
  'BR-05': 'Programme hebdomadaire facultatif, modifiable, ignorable sans pénalité ni retard.',
  'BR-06': 'Validation scientifique distincte obligatoire avant publication.',
  'BR-07': 'Validation pédagogique distincte obligatoire avant publication.',
  'BR-08': 'Revalidation complète exigée sur modification substantielle.',
  'BR-09': 'Versions publiées immuables.',
  'BR-10': 'Suivi des modifications nécessitant mise à jour.',
  'BR-11': 'L’IA et n8n ne publient ni ne valident jamais seules.',
  'BR-12': 'Recommandations explicables et réversibles.',
  'BR-13': 'Un quiz ne certifie pas la maîtrise clinique.',
  'BR-14': 'Attestation facultative explicitement non certifiante.',
  'BR-15': 'Zéro donnée patient (D-18) et historique de recherche désactivé par défaut en v1.',
  'BR-16': 'Journalisation des actions sensibles côté serveur (Jalon 2 uniquement).',
} as const;

export function createDefaultUserPreferences(nowIso: IsoDateTimeString): UserPreferences {
  return {
    id: 'default',
    language: 'fr',
    theme: 'system',
    fontScale: 'md',
    reducedMotionOverride: false,
    searchHistoryEnabled: false,
    onboardingCompleted: false,
    updatedAt: nowIso,
  };
}

/**
 * BR-01: Ensures canonical resource IDs and slugs are unique, and paths do not duplicate resource links.
 */
export function assertCanonicalResourceUniqueness(
  resources: readonly CanonicalResource[],
  paths: readonly LearningPath[] = [],
): void {
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();

  for (const resource of resources) {
    if (seenIds.has(resource.id)) {
      throw new IspLearnError(
        'CANONICAL_VIOLATION',
        `BR-01 : Ressource canonique dupliquée (id="${resource.id}").`,
      );
    }
    seenIds.add(resource.id);

    if (seenSlugs.has(resource.slug)) {
      throw new IspLearnError(
        'CANONICAL_VIOLATION',
        `BR-01 : Slug canonique dupliqué (slug="${resource.slug}").`,
      );
    }
    seenSlugs.add(resource.slug);
  }

  for (const path of paths) {
    const pathResourceIds = new Set<string>();
    for (const item of path.items) {
      if (pathResourceIds.has(item.resourceId)) {
        throw new IspLearnError(
          'CANONICAL_VIOLATION',
          `BR-01 : Le parcours "${path.id}" référence plusieurs fois la ressource "${item.resourceId}".`,
        );
      }
      pathResourceIds.add(item.resourceId);
    }
  }
}

export interface RuleValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * BR-02 / BR-03: Validates predefined learning objectives, completion criteria, and unique items.
 */
export function validateLearningPathDefinition(path: LearningPath): RuleValidationResult {
  const errors: string[] = [];

  if (path.learningObjectives.length === 0) {
    errors.push('BR-02 : Au moins un objectif pédagogique doit être défini à l’avance.');
  }

  const ratio = path.completionCriteria.minRequiredResourceRatio;
  if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 1) {
    errors.push('BR-02 : Le ratio minimal de complétion requis doit être compris dans ]0, 1].');
  }

  const seenItemIds = new Set<string>();
  for (const item of path.items) {
    if (seenItemIds.has(item.resourceId)) {
      errors.push(`BR-01 : La ressource "${item.resourceId}" est dupliquée dans le parcours.`);
    }
    seenItemIds.add(item.resourceId);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * BR-05: Weekly plan items are strictly optional and never incur overdue penalties.
 */
export function canModifyOrSkipWeeklyPlanItem(item: WeeklyPlanItem): {
  allowed: true;
  penalty: 0;
  hasOverduePenalty: false;
} {
  if (item.isOptional !== true) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      'BR-05 : Un élément du programme hebdomadaire doit rester facultatif.',
    );
  }

  return {
    allowed: true,
    penalty: 0,
    hasOverduePenalty: false,
  };
}

export interface ExplainableRecommendation {
  id: string;
  targetResourceId: string;
  reasonCode: string;
  explanation: LocalizedText;
  dismissible: true;
  reversible: true;
}

/**
 * BR-12: Recommendations must be explainable and reversible.
 */
export function validateRecommendationExplainability(
  recommendation: ExplainableRecommendation,
): RuleValidationResult {
  const errors: string[] = [];

  if (recommendation.reasonCode.trim().length === 0) {
    errors.push('BR-12 : Le code motif de recommandation est obligatoire.');
  }
  if (recommendation.explanation.fr.trim().length === 0) {
    errors.push('BR-12 : Une explication lisible en français est obligatoire.');
  }
  if (recommendation.dismissible !== true || recommendation.reversible !== true) {
    errors.push('BR-12 : La recommandation doit être ignorée ou annulée librement.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface NonCertifyingAttestation {
  id: string;
  learningPathId: string;
  issuedAt: IsoDateTimeString;
  isCertifying: false;
  disclaimer: string;
}

/**
 * BR-13: Quizzes and assessments are purely formative and never certify clinical mastery.
 */
export function assertNonCertifyingAssessment(
  assessment: Pick<AssessmentDefinition, 'isCertifying'>,
): void {
  if (assessment.isCertifying !== false) {
    throw new IspLearnError(
      'NON_CLINICAL_VIOLATION',
      'BR-13 : Une évaluation ISP-Learn ne certifie jamais la maîtrise clinique.',
    );
  }
}

/**
 * BR-14: Optional attestation explicitly marked as non-certifying.
 */
export function createNonCertifyingAttestation(
  id: string,
  learningPathId: string,
  issuedAt: IsoDateTimeString,
): NonCertifyingAttestation {
  return {
    id,
    learningPathId,
    issuedAt,
    isCertifying: false,
    disclaimer:
      'Attestation de suivi non certifiante : ne constitue ni un diplôme, ni une habilitation clinique.',
  };
}

/**
 * D-02 / D-18: Enforces non-clinical education boundary and zero real patient data on resources.
 */
export function assertNonClinicalResource(
  resource: Pick<CanonicalResource, 'nonClinicalDisclaimer' | 'containsRealPatientData'>,
): void {
  if (resource.nonClinicalDisclaimer !== true) {
    throw new IspLearnError(
      'NON_CLINICAL_VIOLATION',
      'D-02 : La mention non-clinique obligatoire doit être activée sur la ressource.',
    );
  }
  if (resource.containsRealPatientData !== false) {
    throw new IspLearnError(
      'PATIENT_DATA_DETECTED',
      'D-18 / BR-15 : Aucune donnée patient réelle n’est autorisée.',
    );
  }
}

export interface PatientDataFinding {
  field: string;
  rule: string;
  matchPreview: string;
}

const PATIENT_DATA_PATTERNS: readonly { rule: string; regex: RegExp }[] = [
  {
    rule: 'ALGERIAN_NIN_18_DIGITS',
    regex: /\b\d{18}\b/g,
  },
  {
    rule: 'SOCIAL_SECURITY_OR_LONG_ID',
    regex: /\b(?:cnas|casnos|nss)\s*[:#-]?\s*[a-z0-9-]{4,}\b|\b\d{12,17}\b/gi,
  },
  {
    rule: 'EXPLICIT_PATIENT_IDENTITY_MARKER_FR',
    regex:
      /\b(?:nom\s+du\s+patient|patient\s*:|dossier\s+patient|n[°o]\s*dossier|ipp\s*[:#-]?\s*[a-z0-9-]+)\b/gi,
  },
  {
    rule: 'EXPLICIT_PATIENT_IDENTITY_MARKER_FR',
    regex:
      /\b(?:[Mm]on|[Mm]a|[Ll]e|[Ll]a|[Cc]e|[Cc]ette|[Uu]n|[Uu]ne)\s+[Pp]atient(?:e)?\s+(?:(?:M\.|Mme|Mr\.?)\s+)?[A-ZÀ-Ý][a-zà-ÿ'-]{1,}(?:\s+[A-ZÀ-Ý][a-zà-ÿ'-]{1,})?/g,
  },
  {
    rule: 'EXPLICIT_PATIENT_IDENTITY_MARKER_FR',
    regex:
      /\b(?:M\.|Mme|Monsieur|Madame)\s+[A-ZÀ-Ý][a-zà-ÿ'-]{1,}(?:\s+[A-ZÀ-Ý][a-zà-ÿ'-]{1,})?(?=[^.!?\n]{0,80}(?:\b\d{1,3}\s*ans\b|patient|glyc[ée]mie|insuline|tension|fi[èe]vre|dose|posologie|diagnostic|service|lit|chambre|bilan|perfusion|douleur))/g,
  },
  {
    rule: 'EXPLICIT_PATIENT_IDENTITY_MARKER_FR',
    regex: /\bpatient(?:e)?\s+(?:nomm[ée]e?|appel[ée]e?)\s+[A-Za-zÀ-ÿ'-]{2,}/gi,
  },
  {
    rule: 'EXPLICIT_PATIENT_IDENTITY_MARKER_AR',
    regex: /(?:اسم\s+المريض|رقم\s+ملف\s+المريض|رقم\s+الضمان\s+الاجتماعي)/g,
  },
  {
    rule: 'EXPLICIT_PATIENT_IDENTITY_MARKER_AR',
    regex:
      /(?:المريض(?:ة)?|السيد(?:ة)?)\s+(?:المدعو(?:ة)?\s+)?[\u0600-\u06FF]{2,}(?:\s+[\u0600-\u06FF]{2,})?(?=[^\n]{0,40}\d{1,3}\s*(?:سنة|عام|عاماً|عاما))/g,
  },
  {
    rule: 'PHONE_NUMBER',
    regex: /(?:\+213[\s.-]?|0)(?:5|6|7)(?:[\s.-]?\d{2}){4}\b/g,
  },
  {
    rule: 'EMAIL_ADDRESS',
    regex: /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi,
  },
];

const FULL_DATE_PATTERN =
  /\b(?:0?[1-9]|[12]\d|3[01])[/-](?:0?[1-9]|1[0-2])[/-](?:19|20)\d{2}\b|\b(?:19|20)\d{2}[/-](?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])\b/;

const IDENTIFYING_CONTEXT_PATTERN =
  /\b(?:n[eé]e?\s+le|date\s+de\s+naissance|lit\s*(?:n[°o])?\s*\d+|chambre\s*(?:n[°o])?\s*\d+|service\s+(?:de\s+|d['’])?[a-zà-ÿ]{3,}|(?:m\.|mme|mr\.?)\s+[a-zà-ÿ]{1,2}\.?|patient(?:e)?)\b/i;

const IDENTIFYING_CONTEXT_AR_PATTERN =
  /(?:تاريخ\s+الميلاد|المولود(?:ة)?|سرير\s*\d+|غرفة\s*\d+|مصلحة|المريض(?:ة)?)/;

function redactPreview(value: string): string {
  if (value.length <= 4) {
    return '***';
  }
  return `${value.slice(0, 2)}***${value.slice(-2)}`;
}

/**
 * D-18 / BR-15: Scans user-supplied text for potential real patient identifiers.
 */
export function detectPotentialPatientData(
  text: string,
  field = 'text',
): { safe: boolean; findings: PatientDataFinding[] } {
  const findings: PatientDataFinding[] = [];

  for (const { rule, regex } of PATIENT_DATA_PATTERNS) {
    const matcher = new RegExp(regex.source, regex.flags);
    let match: RegExpExecArray | null = matcher.exec(text);
    while (match !== null) {
      findings.push({
        field,
        rule,
        matchPreview: redactPreview(match[0]),
      });
      match = matcher.exec(text);
    }
  }

  if (
    FULL_DATE_PATTERN.test(text) &&
    (IDENTIFYING_CONTEXT_PATTERN.test(text) || IDENTIFYING_CONTEXT_AR_PATTERN.test(text))
  ) {
    findings.push({
      field,
      rule: 'PATIENT_BIRTHDATE_CONTEXT_COMBINATION',
      matchPreview: '***',
    });
  }

  return {
    safe: findings.length === 0,
    findings,
  };
}

/**
 * D-18 / BR-15: Throws PATIENT_DATA_DETECTED when potential real patient identifiers are found.
 */
export function assertNoPatientData(text: string, field = 'text'): void {
  const result = detectPotentialPatientData(text, field);
  if (!result.safe) {
    const rules = result.findings.map((finding) => `${finding.field}:${finding.rule}`);
    throw new IspLearnError(
      'PATIENT_DATA_DETECTED',
      'D-18 / BR-15 : Donnée potentiellement identifiante détectée. Aucune donnée patient réelle n’est autorisée.',
      { details: rules },
    );
  }
}
