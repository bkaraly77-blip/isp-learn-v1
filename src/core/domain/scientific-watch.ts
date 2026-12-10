import { detectPotentialPatientData, type PatientDataFinding } from './business-rules';
import type { EditorialStatus } from './editorial';
import type { IsoDateTimeString, LocalizedText, WatchItemCache } from './entities';
import { IspLearnError } from './errors';

export const N8N_ALLOWED_WATCH_STATUSES = ['DRAFT', 'IN_REVIEW'] as const;
export const WATCH_WITHDRAWN_STATUSES = ['SUSPENDED', 'ARCHIVED'] as const;

export type WatchActorType = 'HUMAN_USER' | 'N8N_AUTOMATION';

export interface WatchReference {
  citation: string;
  url?: string;
}

export interface WatchIngestionCandidate {
  id?: string;
  title: LocalizedText;
  summary: LocalizedText;
  sourceName: string;
  sourceUrl: string;
  references?: readonly WatchReference[];
  publishedAt: IsoDateTimeString;
  domainIds: readonly string[];
  status: EditorialStatus;
  actorType: WatchActorType;
  scientificReviewerId?: string | null;
  pedagogicalReviewerId?: string | null;
  reviewedAt?: IsoDateTimeString | null;
  nonClinicalDisclaimer: boolean;
  containsRealPatientData: boolean;
}

export interface WatchFilterCriteria {
  domainId?: string;
  sourceName?: string;
  query?: string;
}

export interface WatchValidationIssue {
  code:
    | 'INVALID_EDITORIAL_TRANSITION'
    | 'NON_CLINICAL_VIOLATION'
    | 'PATIENT_DATA_DETECTED'
    | 'VALIDATION_ERROR';
  message: string;
  details?: readonly string[];
}

export interface WatchValidationResult {
  valid: boolean;
  issues: WatchValidationIssue[];
  patientFindings: PatientDataFinding[];
}

const VALID_ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isValidIsoTimestamp(value: string): boolean {
  if (!VALID_ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  return Number.isFinite(Date.parse(value));
}

/**
 * Verifies that a watch source URL is a syntactically valid HTTPS URL without whitespace.
 */
export function isVerifiableWatchSourceUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed)) {
    return false;
  }
  if (!trimmed.toLowerCase().startsWith('https://')) {
    return false;
  }
  const withoutScheme = trimmed.slice('https://'.length);
  const slashIndex = withoutScheme.indexOf('/');
  const hostPort = slashIndex === -1 ? withoutScheme : withoutScheme.slice(0, slashIndex);
  const host = hostPort.split(':')[0] ?? '';
  return host.length > 0 && host.includes('.') && !host.startsWith('.') && !host.endsWith('.');
}

/**
 * Learners and the offline watch cache only retain strictly PUBLISHED items.
 */
export function isWatchItemCacheable(status: EditorialStatus): boolean {
  return status === 'PUBLISHED';
}

/**
 * Returns true when an editorial status requires immediate local cache purge.
 */
export function isWatchItemWithdrawn(status: EditorialStatus): boolean {
  return status === 'SUSPENDED' || status === 'ARCHIVED';
}

function scanTextFieldsForPatientData(
  fields: readonly { field: string; value?: string }[],
): PatientDataFinding[] {
  const findings: PatientDataFinding[] = [];
  for (const entry of fields) {
    if (!entry.value || entry.value.trim().length === 0) {
      continue;
    }
    const scan = detectPotentialPatientData(entry.value, entry.field);
    if (!scan.safe) {
      findings.push(...scan.findings);
    }
  }
  return findings;
}

/**
 * Pure domain validation of an ingested or updated scientific watch item (BR-11, D-02, D-18 / BR-15).
 */
export function validateWatchIngestionItem(
  candidate: WatchIngestionCandidate,
): WatchValidationResult {
  const issues: WatchValidationIssue[] = [];

  if (candidate.actorType === 'N8N_AUTOMATION') {
    if (
      !(N8N_ALLOWED_WATCH_STATUSES as readonly string[]).includes(candidate.status)
    ) {
      issues.push({
        code: 'INVALID_EDITORIAL_TRANSITION',
        message:
          'BR-11 : L’automatisation n8n est strictement cantonnée aux statuts DRAFT ou IN_REVIEW et ne peut jamais publier.',
      });
    }

    if (
      (candidate.scientificReviewerId && candidate.scientificReviewerId.trim().length > 0) ||
      (candidate.pedagogicalReviewerId && candidate.pedagogicalReviewerId.trim().length > 0) ||
      (candidate.reviewedAt && candidate.reviewedAt.trim().length > 0)
    ) {
      issues.push({
        code: 'INVALID_EDITORIAL_TRANSITION',
        message:
          'BR-11 : L’automatisation n8n ne peut jamais approuver ou enregistrer une revue humaine.',
      });
    }
  }

  if (candidate.nonClinicalDisclaimer !== true) {
    issues.push({
      code: 'NON_CLINICAL_VIOLATION',
      message: 'D-02 : La mention non-clinique obligatoire doit être activée sur tout élément de veille.',
    });
  }

  if (candidate.containsRealPatientData !== false) {
    issues.push({
      code: 'PATIENT_DATA_DETECTED',
      message: 'D-18 / BR-15 : Aucune donnée patient réelle n’est autorisée dans la veille scientifique.',
    });
  }

  if (candidate.title.fr.trim().length === 0) {
    issues.push({
      code: 'VALIDATION_ERROR',
      message: 'Le titre français de l’élément de veille est obligatoire.',
    });
  }

  if (candidate.summary.fr.trim().length === 0) {
    issues.push({
      code: 'VALIDATION_ERROR',
      message: 'Le résumé français de l’élément de veille est obligatoire.',
    });
  }

  if (candidate.sourceName.trim().length === 0) {
    issues.push({
      code: 'VALIDATION_ERROR',
      message: 'Le nom de la source vérifiable est obligatoire.',
    });
  }

  if (!isVerifiableWatchSourceUrl(candidate.sourceUrl)) {
    issues.push({
      code: 'VALIDATION_ERROR',
      message: 'L’URL source de la veille scientifique doit être une adresse HTTPS valide.',
    });
  }

  if (!isValidIsoTimestamp(candidate.publishedAt)) {
    issues.push({
      code: 'VALIDATION_ERROR',
      message: 'La date de publication source doit être un horodatage ISO-8601 valide.',
    });
  }

  const textFields: { field: string; value?: string }[] = [
    { field: 'title.fr', value: candidate.title.fr },
    { field: 'title.ar', value: candidate.title.ar },
    { field: 'summary.fr', value: candidate.summary.fr },
    { field: 'summary.ar', value: candidate.summary.ar },
    { field: 'sourceName', value: candidate.sourceName },
  ];

  if (candidate.references) {
    candidate.references.forEach((reference, index) => {
      textFields.push({ field: `references[${index}].citation`, value: reference.citation });
      if (reference.url !== undefined && !isVerifiableWatchSourceUrl(reference.url)) {
        issues.push({
          code: 'VALIDATION_ERROR',
          message: `La référence bibliographique #${index + 1} doit comporter une URL HTTPS valide.`,
        });
      }
    });
  }

  const patientFindings = scanTextFieldsForPatientData(textFields);
  if (patientFindings.length > 0) {
    issues.push({
      code: 'PATIENT_DATA_DETECTED',
      message:
        'D-18 / BR-15 : Donnée potentiellement identifiante détectée dans l’élément de veille scientifique.',
      details: patientFindings.map((finding) => `${finding.field}:${finding.rule}`),
    });
  }

  return {
    valid: issues.length === 0,
    issues,
    patientFindings,
  };
}

/**
 * Enforces watch ingestion rules and throws a typed IspLearnError on the first violation.
 */
export function assertValidWatchIngestionItem(candidate: WatchIngestionCandidate): void {
  const result = validateWatchIngestionItem(candidate);
  if (!result.valid) {
    const first = result.issues[0];
    throw new IspLearnError(
      first.code,
      first.message,
      first.details ? { details: first.details } : undefined,
    );
  }
}

/**
 * Ensures a watch item entering or stored in watch_items_cache is PUBLISHED, verifiable,
 * non-clinical (D-02), and free of real patient identifiers (D-18 / BR-15).
 */
export function assertSafeWatchCacheItem(item: WatchItemCache): void {
  if (!isWatchItemCacheable(item.status)) {
    throw new IspLearnError(
      'INVALID_EDITORIAL_TRANSITION',
      `Seuls les éléments de veille PUBLISHED peuvent être mis en cache (reçu: ${item.status}).`,
    );
  }

  if (item.nonClinicalDisclaimer !== undefined && item.nonClinicalDisclaimer !== true) {
    throw new IspLearnError(
      'NON_CLINICAL_VIOLATION',
      'D-02 : La mention non-clinique obligatoire doit être active sur l’élément de veille.',
    );
  }

  if (item.containsRealPatientData !== undefined && item.containsRealPatientData !== false) {
    throw new IspLearnError(
      'PATIENT_DATA_DETECTED',
      'D-18 / BR-15 : Aucune donnée patient réelle n’est autorisée dans le cache de veille.',
    );
  }

  if (item.sourceName.trim().length === 0) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      'La mention de la source est obligatoire pour tout élément de veille.',
    );
  }

  if (item.sourceUrl !== undefined && !isVerifiableWatchSourceUrl(item.sourceUrl)) {
    throw new IspLearnError(
      'VALIDATION_ERROR',
      'L’URL source de l’élément de veille doit utiliser le protocole HTTPS.',
    );
  }

  const findings = scanTextFieldsForPatientData([
    { field: 'title.fr', value: item.title.fr },
    { field: 'title.ar', value: item.title.ar },
    { field: 'summary.fr', value: item.summary.fr },
    { field: 'summary.ar', value: item.summary.ar },
    { field: 'sourceName', value: item.sourceName },
  ]);

  if (findings.length > 0) {
    throw new IspLearnError(
      'PATIENT_DATA_DETECTED',
      'D-18 / BR-15 : Donnée potentiellement identifiante détectée dans le cache de veille.',
      { details: findings.map((finding) => `${finding.field}:${finding.rule}`) },
    );
  }
}

/**
 * Pure local filtering of cached watch items by domain, source, and FR/AR keyword query.
 * Retains only PUBLISHED items sorted from newest to oldest.
 */
export function filterWatchItems(
  items: readonly WatchItemCache[],
  criteria: WatchFilterCriteria = {},
): WatchItemCache[] {
  const normalizedDomain =
    criteria.domainId && criteria.domainId !== 'ALL' ? criteria.domainId : null;
  const normalizedSource =
    criteria.sourceName && criteria.sourceName !== 'ALL'
      ? criteria.sourceName.trim().toLowerCase()
      : null;
  const normalizedQuery = criteria.query ? criteria.query.trim().toLowerCase() : '';

  return items
    .filter((item) => isWatchItemCacheable(item.status))
    .filter((item) => {
      if (normalizedDomain && !item.domainIds.includes(normalizedDomain)) {
        return false;
      }
      if (normalizedSource && item.sourceName.trim().toLowerCase() !== normalizedSource) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const searchable = [
          item.title.fr,
          item.title.ar ?? '',
          item.summary.fr,
          item.summary.ar ?? '',
          item.sourceName,
        ]
          .join(' ')
          .toLowerCase();
        if (!searchable.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

/**
 * Returns the sorted unique source names present across cached PUBLISHED watch items.
 */
export function extractWatchSourceNames(items: readonly WatchItemCache[]): string[] {
  const seen = new Set<string>();
  for (const item of items) {
    if (!isWatchItemCacheable(item.status)) {
      continue;
    }
    const trimmed = item.sourceName.trim();
    if (trimmed.length > 0) {
      seen.add(trimmed);
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}
