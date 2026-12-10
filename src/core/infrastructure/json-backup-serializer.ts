import type { BackupSerializer } from '../application';
import { IspLearnError, type LocalDataExportBundle } from '../domain';
import { localDataExportBundleSchema, parseOrThrow } from './schemas';

export class ZodBackupSerializer implements BackupSerializer {
  serializeBundle(bundle: LocalDataExportBundle): string {
    const validated = parseOrThrow(
      localDataExportBundleSchema,
      bundle,
      'VALIDATION_ERROR',
      'Le lot de données à exporter ne respecte pas le schéma ISP-Learn v1.',
    );
    return JSON.stringify(validated, null, 2);
  }

  parseAndValidateBundle(rawJson: string): LocalDataExportBundle {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch (error) {
      throw new IspLearnError(
        'IMPORT_VALIDATION_ERROR',
        'Le fichier JSON est mal formé et ne peut pas être analysé.',
        { cause: error },
      );
    }

    return parseOrThrow(
      localDataExportBundleSchema,
      parsed,
      'IMPORT_VALIDATION_ERROR',
      'Le format de sauvegarde ISP-Learn est invalide.',
    );
  }
}
