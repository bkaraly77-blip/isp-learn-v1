import { detectPotentialPatientData } from './business-rules';
import { canModifyPublishedVersionInPlace, type EditorialStatus } from './editorial';
import type { IsoDateTimeString } from './entities';

export const EDITORIAL_MEDIA_BUCKET = 'editorial-media-p1' as const;

export const ALLOWED_EDITORIAL_MEDIA_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export type AllowedEditorialMediaMimeType = (typeof ALLOWED_EDITORIAL_MEDIA_MIME_TYPES)[number];

export const EDITORIAL_MEDIA_MAX_BYTES_BY_MIME: Readonly<
  Record<AllowedEditorialMediaMimeType, number>
> = {
  'application/pdf': 10 * 1024 * 1024,
  'image/png': 5 * 1024 * 1024,
  'image/jpeg': 5 * 1024 * 1024,
  'image/webp': 5 * 1024 * 1024,
};

export const EDITORIAL_MEDIA_EXTENSIONS_BY_MIME: Readonly<
  Record<AllowedEditorialMediaMimeType, readonly string[]>
> = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
};

export interface EditorialMediaAsset {
  id: string;
  resourceId: string;
  resourceVersion: string;
  storageBucket: typeof EDITORIAL_MEDIA_BUCKET;
  storagePath: string;
  fileName: string;
  mimeType: AllowedEditorialMediaMimeType;
  sizeBytes: number;
  sha256Checksum?: string;
  titleFr: string;
  titleAr?: string;
  altTextFr?: string;
  altTextAr?: string;
  containsRealPatientData: false;
  uploadedBy: string;
  createdAt: IsoDateTimeString;
}

export interface EditorialMediaUploadValidationInput {
  resourceId: string;
  resourceVersion: string;
  resourceStatus: EditorialStatus;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  titleFr: string;
  titleAr?: string;
  altTextFr?: string;
  altTextAr?: string;
  containsRealPatientData: boolean;
}

export interface EditorialMediaValidationResult {
  valid: boolean;
  errors: string[];
  patientDataRuleCodes: string[];
}

export function isAllowedEditorialMediaMimeType(
  value: unknown,
): value is AllowedEditorialMediaMimeType {
  return (
    typeof value === 'string' &&
    (ALLOWED_EDITORIAL_MEDIA_MIME_TYPES as readonly string[]).includes(value)
  );
}

export function getEditorialMediaSizeLimitBytes(mimeType: AllowedEditorialMediaMimeType): number {
  return EDITORIAL_MEDIA_MAX_BYTES_BY_MIME[mimeType];
}

/**
 * Sanitizes a raw file name into a safe single-segment filename without path traversal.
 */
export function sanitizeMediaFileName(rawName: string): string {
  const leaf = rawName.split(/[\\/]/).pop() ?? '';
  const cleaned = leaf
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^-+|-+$/g, '');

  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'document-p1';
}

/**
 * Builds a deterministic object storage key under editorial-media-p1.
 */
export function buildEditorialMediaStoragePath(params: {
  resourceId: string;
  resourceVersion: string;
  assetId: string;
  fileName: string;
}): string {
  const safeVersion = params.resourceVersion.trim().replace(/[^a-zA-Z0-9._-]+/g, '-');
  const safeFile = sanitizeMediaFileName(params.fileName);
  return `resources/${params.resourceId}/v${safeVersion}/${params.assetId}-${safeFile}`;
}

/**
 * Validates heavy P1 media upload rules: allowed MIME, strict size cap, alt text for images (WCAG),
 * BR-09 immutability on parent resource, and D-18 / BR-15 zero real patient data.
 */
export function validateEditorialMediaUpload(
  input: EditorialMediaUploadValidationInput,
): EditorialMediaValidationResult {
  const errors: string[] = [];
  const patientDataRuleCodes = new Set<string>();

  if (!canModifyPublishedVersionInPlace(input.resourceStatus)) {
    errors.push(
      'BR-09 : Les médias lourds P1 d’une ressource PUBLISHED ou ARCHIVED sont immuables ; créez une nouvelle version brouillon.',
    );
  }

  if (input.containsRealPatientData !== false) {
    errors.push('D-18 / BR-15 : Un média contenant des données patient réelles est strictement interdit.');
    patientDataRuleCodes.add('EXPLICIT_PATIENT_DATA_FLAG');
  }

  const trimmedFileName = input.fileName.trim();
  if (
    trimmedFileName.length === 0 ||
    trimmedFileName.length > 255 ||
    trimmedFileName.includes('/') ||
    trimmedFileName.includes('\\') ||
    trimmedFileName.includes('..')
  ) {
    errors.push('Le nom du fichier média P1 est invalide ou contient des séquences interdites.');
  }

  if (!isAllowedEditorialMediaMimeType(input.mimeType)) {
    errors.push(
      'Format non autorisé. Formats acceptés pour les médias lourds P1 : PDF, PNG, JPEG ou WebP.',
    );
  } else {
    const maxBytes = getEditorialMediaSizeLimitBytes(input.mimeType);
    if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
      errors.push('La taille du fichier doit être strictement supérieure à 0 octet.');
    } else if (input.sizeBytes > maxBytes) {
      const maxMb = Math.round(maxBytes / (1024 * 1024));
      errors.push(`Le fichier dépasse la taille maximale autorisée (${maxMb} Mo pour ${input.mimeType}).`);
    }

    const ext = trimmedFileName.split('.').pop()?.toLowerCase() ?? '';
    const allowedExts = EDITORIAL_MEDIA_EXTENSIONS_BY_MIME[input.mimeType];
    if (!allowedExts.includes(ext)) {
      errors.push(
        `L’extension du fichier (.${ext || '?'}) ne correspond pas au type MIME déclaré (${input.mimeType}).`,
      );
    }

    if (input.mimeType.startsWith('image/') && (!input.altTextFr || input.altTextFr.trim().length === 0)) {
      errors.push('WCAG 2.2 AA : Une description alternative en français (alt) est obligatoire pour tout schéma ou image.');
    }
  }

  if (input.titleFr.trim().length === 0 || input.titleFr.trim().length > 240) {
    errors.push('Le titre du média en français est obligatoire (1 à 240 caractères).');
  }

  const fieldsToScan: readonly [string, string | undefined][] = [
    ['fileName', input.fileName],
    ['titleFr', input.titleFr],
    ['titleAr', input.titleAr],
    ['altTextFr', input.altTextFr],
    ['altTextAr', input.altTextAr],
  ];

  for (const [field, value] of fieldsToScan) {
    if (!value || value.trim().length === 0) {
      continue;
    }
    const scan = detectPotentialPatientData(value, `media.${field}`);
    if (!scan.safe) {
      for (const finding of scan.findings) {
        patientDataRuleCodes.add(finding.rule);
      }
      errors.push(
        `D-18 / BR-15 : Identifiant patient potentiel détecté dans ${field} (${scan.findings.map((f) => f.rule).join(', ')}).`,
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    patientDataRuleCodes: [...patientDataRuleCodes],
  };
}
