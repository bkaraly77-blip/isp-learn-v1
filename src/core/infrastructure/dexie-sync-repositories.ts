import type {
  OutboxRepository,
  SyncPullApplySummary,
  SyncStateRepository,
} from '../application';
import {
  IN_FLIGHT_RECOVERY_TIMEOUT_MS,
  IspLearnError,
  SYNCED_MAX_ARCHIVED,
  SYNCED_RETENTION_DAYS,
  assertSafeWatchCacheItem,
  compareOutboxRecordsCausalOrder,
  computeLearningPathProgress,
  computeResourceProgress,
  createNoteConflictCopy,
  isVisibleToLearners,
  isWatchItemCacheable,
  resolveFavoriteOrPlanConflict,
  resolveReadingPositionConflict,
  resolveUserPreferencesConflict,
  type IsoDateTimeString,
  type LocalizedResourceContentVariant,
  type PersonalNoteEntry,
  type ResourceContent,
  type SyncOutboxMetaRecord,
  type SyncOutboxStatus,
  type SyncPullDelta,
  type SyncablePushStore,
} from '../domain';
import type { IspLearnDatabase } from './database';
import {
  appMetadataRecordSchema,
  assessmentAttemptSchema,
  assessmentDefinitionSchema,
  canonicalResourceSchema,
  favoriteAndPlanEntrySchema,
  learningEventSchema,
  learningPathSchema,
  parseOrThrow,
  readingPositionSchema,
  resourceContentSchema,
  syncOutboxMetaRecordV2Schema,
  taxonomyNodeSchema,
  userPreferencesSchema,
  watchItemCacheSchema,
} from './schemas';
import { generateUuidV4 } from './uuid';

const SYNC_CURSOR_KEY = 'syncCursor';
const LAST_PULL_AT_KEY = 'lastPullAt';
const DEVICE_ID_KEY = 'deviceId';

function mergeResourceContentsByResourceId(
  contents: readonly ResourceContent[],
): ResourceContent[] {
  const byResourceId = new Map<string, ResourceContent>();

  for (const content of contents) {
    const existing = byResourceId.get(content.resourceId);
    if (!existing) {
      const mergedLocales: Partial<Record<'fr' | 'ar', LocalizedResourceContentVariant>> = {
        ...(content.locales ?? {}),
      };
      if (content.sections.length > 0 && !mergedLocales[content.locale]) {
        mergedLocales[content.locale] = {
          sections: content.sections,
          ...(content.references.length > 0 ? { references: content.references } : {}),
          ...(content.keyTakeaways.length > 0 ? { keyTakeaways: content.keyTakeaways } : {}),
        };
      }
      byResourceId.set(content.resourceId, {
        ...content,
        ...(Object.keys(mergedLocales).length > 0 ? { locales: mergedLocales } : {}),
      });
      continue;
    }

    const mergedLocales: Partial<Record<'fr' | 'ar', LocalizedResourceContentVariant>> = {
      ...(existing.locales ?? {}),
      ...(content.locales ?? {}),
    };
    if (content.sections.length > 0) {
      mergedLocales[content.locale] = {
        sections: content.sections,
        ...(content.references.length > 0 ? { references: content.references } : {}),
        ...(content.keyTakeaways.length > 0 ? { keyTakeaways: content.keyTakeaways } : {}),
      };
    }

    const frVariant = mergedLocales.fr;
    const arVariant = mergedLocales.ar;
    const preferFr = Boolean(frVariant && frVariant.sections.length > 0);
    const primaryLocale = preferFr
      ? 'fr'
      : arVariant && arVariant.sections.length > 0
        ? 'ar'
        : content.locale;
    const primaryVariant = preferFr ? frVariant : arVariant;

    byResourceId.set(content.resourceId, {
      ...existing,
      ...content,
      locale: primaryLocale,
      sections: primaryVariant?.sections ?? content.sections,
      references: primaryVariant?.references ?? content.references,
      keyTakeaways: primaryVariant?.keyTakeaways ?? content.keyTakeaways,
      ...(Object.keys(mergedLocales).length > 0 ? { locales: mergedLocales } : {}),
    });
  }

  return Array.from(byResourceId.values());
}

function wrapSyncRead<T>(operation: string, action: () => Promise<T>): Promise<T> {
  return action().catch((error: unknown) => {
    if (error instanceof IspLearnError) {
      throw error;
    }
    throw new IspLearnError(
      'STORAGE_READ_ERROR',
      `Échec de lecture IndexedDB (${operation}).`,
      { cause: error },
    );
  });
}

function wrapSyncWrite<T>(operation: string, action: () => Promise<T>): Promise<T> {
  return action().catch((error: unknown) => {
    if (error instanceof IspLearnError) {
      throw error;
    }
    throw new IspLearnError(
      'STORAGE_WRITE_ERROR',
      `Échec d’écriture IndexedDB (${operation}).`,
      { cause: error },
    );
  });
}

export class DexieOutboxRepository implements OutboxRepository {
  private readonly db: IspLearnDatabase;

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async listAll(): Promise<SyncOutboxMetaRecord[]> {
    return wrapSyncRead('sync_outbox_meta.listAll', async () => {
      const rows = await this.db.sync_outbox_meta.toArray();
      return rows.sort(compareOutboxRecordsCausalOrder);
    });
  }

  async listByStatuses(statuses: readonly SyncOutboxStatus[]): Promise<SyncOutboxMetaRecord[]> {
    return wrapSyncRead('sync_outbox_meta.listByStatuses', async () => {
      const statusSet = new Set<SyncOutboxStatus>(statuses);
      const rows = await this.db.sync_outbox_meta.toArray();
      return rows
        .filter((row) => statusSet.has(row.status))
        .sort(compareOutboxRecordsCausalOrder);
    });
  }

  async getById(id: string): Promise<SyncOutboxMetaRecord | null> {
    return wrapSyncRead('sync_outbox_meta.get', async () => {
      const found = await this.db.sync_outbox_meta.get(id);
      return found ?? null;
    });
  }

  async put(record: SyncOutboxMetaRecord): Promise<void> {
    const validated = parseOrThrow(
      syncOutboxMetaRecordV2Schema,
      record,
      'VALIDATION_ERROR',
      'Entrée Outbox Sync invalide.',
    );
    await wrapSyncWrite('sync_outbox_meta.put', async () => {
      await this.db.sync_outbox_meta.put(validated);
    });
  }

  async bulkPut(records: readonly SyncOutboxMetaRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }
    const validated = records.map((record) =>
      parseOrThrow(
        syncOutboxMetaRecordV2Schema,
        record,
        'VALIDATION_ERROR',
        'Entrée Outbox Sync invalide.',
      ),
    );
    await wrapSyncWrite('sync_outbox_meta.bulkPut', async () => {
      await this.db.sync_outbox_meta.bulkPut(validated);
    });
  }

  async deleteIds(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await wrapSyncWrite('sync_outbox_meta.bulkDelete', async () => {
      await this.db.sync_outbox_meta.bulkDelete([...ids]);
    });
  }

  async recoverStaleInFlight(
    nowIso: IsoDateTimeString,
    timeoutMs: number = IN_FLIGHT_RECOVERY_TIMEOUT_MS,
  ): Promise<number> {
    return wrapSyncWrite('sync_outbox_meta.recoverStaleInFlight', async () => {
      const nowMs = Date.parse(nowIso);
      const cutoffMs = Number.isFinite(nowMs) ? nowMs - timeoutMs : Date.now() - timeoutMs;

      return this.db.transaction('rw', this.db.sync_outbox_meta, async () => {
        const rows = await this.db.sync_outbox_meta.toArray();
        const stale = rows.filter((row) => {
          if (row.status !== 'IN_FLIGHT') {
            return false;
          }
          if (!row.inFlightSince) {
            return true;
          }
          const inFlightMs = Date.parse(row.inFlightSince);
          return !Number.isFinite(inFlightMs) || inFlightMs <= cutoffMs;
        });

        if (stale.length === 0) {
          return 0;
        }

        const recovered = stale.map((row) => ({
          ...row,
          status: 'PENDING' as const,
          inFlightSince: null,
          updatedAt: nowIso,
        }));
        await this.db.sync_outbox_meta.bulkPut(recovered);
        return recovered.length;
      });
    });
  }

  async purgeOldSynced(
    nowIso: IsoDateTimeString,
    retentionDays: number = SYNCED_RETENTION_DAYS,
    maxArchived: number = SYNCED_MAX_ARCHIVED,
  ): Promise<number> {
    return wrapSyncWrite('sync_outbox_meta.purgeOldSynced', async () => {
      const nowMs = Date.parse(nowIso);
      const retentionMs = retentionDays * 24 * 60 * 60 * 1000;
      const cutoffMs = Number.isFinite(nowMs) ? nowMs - retentionMs : Date.now() - retentionMs;

      return this.db.transaction('rw', this.db.sync_outbox_meta, async () => {
        const rows = await this.db.sync_outbox_meta.toArray();
        const synced = rows
          .filter((row) => row.status === 'SYNCED')
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

        const idsToDelete = new Set<string>();
        synced.forEach((row, index) => {
          const updatedMs = Date.parse(row.updatedAt);
          const isExpired = Number.isFinite(updatedMs) && updatedMs <= cutoffMs;
          const isOverLimit = index >= maxArchived;
          if (isExpired || isOverLimit) {
            idsToDelete.add(row.id);
          }
        });

        if (idsToDelete.size === 0) {
          return 0;
        }
        await this.db.sync_outbox_meta.bulkDelete(Array.from(idsToDelete));
        return idsToDelete.size;
      });
    });
  }
}

export class DexieSyncStateRepository implements SyncStateRepository {
  private readonly db: IspLearnDatabase;

  constructor(db: IspLearnDatabase) {
    this.db = db;
  }

  async getSyncCursor(): Promise<string | null> {
    return wrapSyncRead('app_metadata.getSyncCursor', async () => {
      const record = await this.db.app_metadata.get(SYNC_CURSOR_KEY);
      return record && typeof record.value === 'string' && record.value.length > 0
        ? record.value
        : null;
    });
  }

  async setSyncCursor(cursor: string, syncedAt: IsoDateTimeString): Promise<void> {
    const cursorRecord = parseOrThrow(
      appMetadataRecordSchema,
      { key: SYNC_CURSOR_KEY, value: cursor, updatedAt: syncedAt },
      'VALIDATION_ERROR',
      'Curseur de synchronisation invalide.',
    );
    const pullRecord = parseOrThrow(
      appMetadataRecordSchema,
      { key: LAST_PULL_AT_KEY, value: syncedAt, updatedAt: syncedAt },
      'VALIDATION_ERROR',
      'Horodatage de synchronisation invalide.',
    );

    await wrapSyncWrite('app_metadata.setSyncCursor', async () => {
      await this.db.transaction('rw', this.db.app_metadata, async () => {
        await this.db.app_metadata.bulkPut([cursorRecord, pullRecord]);
      });
    });
  }

  async getLastSyncedAt(): Promise<IsoDateTimeString | null> {
    return wrapSyncRead('app_metadata.getLastSyncedAt', async () => {
      const record = await this.db.app_metadata.get(LAST_PULL_AT_KEY);
      return record && typeof record.value === 'string' && record.value.length > 0
        ? record.value
        : null;
    });
  }

  async getOrCreateDeviceId(nowIso: IsoDateTimeString): Promise<string> {
    return wrapSyncWrite('app_metadata.getOrCreateDeviceId', async () => {
      return this.db.transaction('rw', this.db.app_metadata, async () => {
        const existing = await this.db.app_metadata.get(DEVICE_ID_KEY);
        if (existing && typeof existing.value === 'string' && existing.value.length > 0) {
          return existing.value;
        }
        const deviceId = generateUuidV4();
        const validated = parseOrThrow(
          appMetadataRecordSchema,
          { key: DEVICE_ID_KEY, value: deviceId, updatedAt: nowIso },
          'VALIDATION_ERROR',
          'Identifiant appareil invalide.',
        );
        await this.db.app_metadata.put(validated);
        return deviceId;
      });
    });
  }

  async updateEntityServerRevision(
    entityStore: SyncablePushStore,
    entityId: string,
    serverRevision: string,
  ): Promise<void> {
    await wrapSyncWrite(`updateEntityServerRevision.${entityStore}`, async () => {
      switch (entityStore) {
        case 'user_preferences': {
          const existing = await this.db.user_preferences.get(entityId);
          if (existing) {
            await this.db.user_preferences.put({ ...existing, serverRevision });
          }
          break;
        }
        case 'reading_positions': {
          const existing = await this.db.reading_positions.get(entityId);
          if (existing) {
            await this.db.reading_positions.put({ ...existing, serverRevision });
          }
          break;
        }
        case 'favorites_and_plans': {
          const existing = await this.db.favorites_and_plans.get(entityId);
          if (existing) {
            await this.db.favorites_and_plans.put({ ...existing, serverRevision });
          }
          break;
        }
        case 'learning_events':
        case 'assessment_attempts':
          break;
      }
    });
  }

  async applyNoteConflictResolution(input: {
    remoteNote: PersonalNoteEntry;
    conflictCopy: PersonalNoteEntry;
  }): Promise<void> {
    const validatedRemote = parseOrThrow(
      favoriteAndPlanEntrySchema,
      input.remoteNote,
      'VALIDATION_ERROR',
      'Note distante invalide lors de la résolution de conflit.',
    );
    const validatedCopy = parseOrThrow(
      favoriteAndPlanEntrySchema,
      input.conflictCopy,
      'VALIDATION_ERROR',
      'Copie de conflit invalide.',
    );

    await wrapSyncWrite('favorites_and_plans.applyNoteConflictResolution', async () => {
      await this.db.transaction('rw', this.db.favorites_and_plans, async () => {
        await this.db.favorites_and_plans.bulkPut([validatedRemote, validatedCopy]);
      });
    });
  }

  async applyPullDeltaAndRecomputeProjections(
    delta: SyncPullDelta,
    nowIso: IsoDateTimeString,
    createConflictId: () => string,
  ): Promise<SyncPullApplySummary> {
    return wrapSyncWrite('applyPullDeltaAndRecomputeProjections', async () => {
      return this.db.transaction(
        'rw',
        [
          this.db.app_metadata,
          this.db.taxonomy_catalog,
          this.db.learning_paths,
          this.db.resources_catalog,
          this.db.resource_contents,
          this.db.assessments_catalog,
          this.db.watch_items_cache,
          this.db.user_preferences,
          this.db.reading_positions,
          this.db.learning_events,
          this.db.assessment_attempts,
          this.db.favorites_and_plans,
          this.db.progress_projections,
        ],
        async () => {
          let upsertedCatalogCount = 0;
          let removedSuspendedCount = 0;
          let mergedUserRecordCount = 0;
          let conflictCopyCount = 0;

          if (delta.taxonomyNodes && delta.taxonomyNodes.length > 0) {
            const validNodes = delta.taxonomyNodes.map((node) =>
              parseOrThrow(taxonomyNodeSchema, node, 'VALIDATION_ERROR', 'Taxonomie distante invalide.'),
            );
            await this.db.taxonomy_catalog.bulkPut(validNodes);
            upsertedCatalogCount += validNodes.length;
          }

          const suspendedResourceIds = new Set(delta.suspendedResourceIds ?? []);
          if (delta.resources) {
            for (const rawResource of delta.resources) {
              const resource = parseOrThrow(
                canonicalResourceSchema,
                rawResource,
                'VALIDATION_ERROR',
                'Ressource distante invalide.',
              );
              if (resource.status === 'SUSPENDED') {
                suspendedResourceIds.add(resource.id);
              } else {
                await this.db.resources_catalog.put(resource);
                upsertedCatalogCount += 1;
              }
            }
          }

          for (const suspendedId of suspendedResourceIds) {
            const existed = await this.db.resources_catalog.get(suspendedId);
            await this.db.resources_catalog.delete(suspendedId);
            await this.db.resource_contents.delete(suspendedId);
            if (existed) {
              removedSuspendedCount += 1;
            }
          }

          if (delta.resourceContents && delta.resourceContents.length > 0) {
            const validContents = mergeResourceContentsByResourceId(
              delta.resourceContents
                .map((content) =>
                  parseOrThrow(
                    resourceContentSchema,
                    content,
                    'VALIDATION_ERROR',
                    'Contenu distant invalide.',
                  ),
                )
                .filter((content) => !suspendedResourceIds.has(content.resourceId)),
            );
            if (validContents.length > 0) {
              await this.db.resource_contents.bulkPut(validContents);
              upsertedCatalogCount += validContents.length;
            }
          }

          const suspendedPathIds = new Set(delta.suspendedLearningPathIds ?? []);
          if (delta.learningPaths) {
            for (const rawPath of delta.learningPaths) {
              const path = parseOrThrow(
                learningPathSchema,
                rawPath,
                'VALIDATION_ERROR',
                'Parcours distant invalide.',
              );
              if (path.status === 'SUSPENDED') {
                suspendedPathIds.add(path.id);
              } else {
                await this.db.learning_paths.put(path);
                upsertedCatalogCount += 1;
              }
            }
          }
          for (const suspendedId of suspendedPathIds) {
            const existed = await this.db.learning_paths.get(suspendedId);
            await this.db.learning_paths.delete(suspendedId);
            if (existed) {
              removedSuspendedCount += 1;
            }
          }

          const suspendedAssessmentIds = new Set(delta.suspendedAssessmentIds ?? []);
          if (delta.assessments) {
            for (const rawAssessment of delta.assessments) {
              const assessment = parseOrThrow(
                assessmentDefinitionSchema,
                rawAssessment,
                'VALIDATION_ERROR',
                'Évaluation distante invalide.',
              );
              if (assessment.status === 'SUSPENDED') {
                suspendedAssessmentIds.add(assessment.id);
              } else {
                await this.db.assessments_catalog.put(assessment);
                upsertedCatalogCount += 1;
              }
            }
          }
          for (const suspendedId of suspendedAssessmentIds) {
            const existed = await this.db.assessments_catalog.get(suspendedId);
            await this.db.assessments_catalog.delete(suspendedId);
            if (existed) {
              removedSuspendedCount += 1;
            }
          }

          const suspendedWatchIds = new Set(delta.suspendedWatchItemIds ?? []);
          if (delta.watchItems) {
            for (const rawWatch of delta.watchItems) {
              const watchItem = parseOrThrow(
                watchItemCacheSchema,
                rawWatch,
                'VALIDATION_ERROR',
                'Élément de veille distant invalide.',
              );
              if (!isWatchItemCacheable(watchItem.status)) {
                suspendedWatchIds.add(watchItem.id);
              } else {
                assertSafeWatchCacheItem(watchItem);
                await this.db.watch_items_cache.put(watchItem);
                upsertedCatalogCount += 1;
              }
            }
          }
          for (const suspendedId of suspendedWatchIds) {
            const existed = await this.db.watch_items_cache.get(suspendedId);
            await this.db.watch_items_cache.delete(suspendedId);
            if (existed) {
              removedSuspendedCount += 1;
            }
          }

          if (delta.userPreferences) {
            const remotePrefs = parseOrThrow(
              userPreferencesSchema,
              delta.userPreferences,
              'VALIDATION_ERROR',
              'Préférences distantes invalides.',
            );
            const localPrefs = await this.db.user_preferences.get(remotePrefs.id);
            const resolved = localPrefs
              ? resolveUserPreferencesConflict(localPrefs, remotePrefs)
              : remotePrefs;
            await this.db.user_preferences.put(resolved);
            mergedUserRecordCount += 1;
          }

          if (delta.readingPositions) {
            for (const rawPos of delta.readingPositions) {
              const remotePos = parseOrThrow(
                readingPositionSchema,
                rawPos,
                'VALIDATION_ERROR',
                'Position de lecture distante invalide.',
              );
              const localPos = await this.db.reading_positions.get(remotePos.resourceId);
              const resolved = localPos
                ? resolveReadingPositionConflict(localPos, remotePos)
                : remotePos;
              await this.db.reading_positions.put(resolved);
              mergedUserRecordCount += 1;
            }
          }

          if (delta.learningEvents) {
            for (const rawEvent of delta.learningEvents) {
              const remoteEvent = parseOrThrow(
                learningEventSchema,
                rawEvent,
                'VALIDATION_ERROR',
                'Événement d’apprentissage distant invalide.',
              );
              const exists = await this.db.learning_events.get(remoteEvent.id);
              if (!exists) {
                await this.db.learning_events.put(remoteEvent);
                mergedUserRecordCount += 1;
              }
            }
          }

          if (delta.assessmentAttempts) {
            for (const rawAttempt of delta.assessmentAttempts) {
              const remoteAttempt = parseOrThrow(
                assessmentAttemptSchema,
                rawAttempt,
                'VALIDATION_ERROR',
                'Tentative d’évaluation distante invalide.',
              );
              const exists = await this.db.assessment_attempts.get(remoteAttempt.id);
              if (!exists) {
                await this.db.assessment_attempts.put(remoteAttempt);
                mergedUserRecordCount += 1;
              }
            }
          }

          if (delta.favoritesAndPlans) {
            for (const rawEntry of delta.favoritesAndPlans) {
              const remoteEntry = parseOrThrow(
                favoriteAndPlanEntrySchema,
                rawEntry,
                'VALIDATION_ERROR',
                'Entrée personnelle distante invalide.',
              );
              const localEntry = await this.db.favorites_and_plans.get(remoteEntry.id);

              if (!localEntry) {
                await this.db.favorites_and_plans.put(remoteEntry);
                mergedUserRecordCount += 1;
                continue;
              }

              if (remoteEntry.entryType === 'NOTE' && localEntry.entryType === 'NOTE') {
                const bodyChanged = localEntry.body !== remoteEntry.body;
                const revisionDiffers =
                  (localEntry.serverRevision ?? null) !== (remoteEntry.serverRevision ?? null);

                if (bodyChanged && !localEntry.deletedAt && revisionDiffers) {
                  const conflictCopy = createNoteConflictCopy(
                    localEntry,
                    nowIso,
                    createConflictId(),
                  );
                  await this.db.favorites_and_plans.bulkPut([remoteEntry, conflictCopy]);
                  conflictCopyCount += 1;
                } else if (remoteEntry.updatedAt.localeCompare(localEntry.updatedAt) >= 0) {
                  await this.db.favorites_and_plans.put(remoteEntry);
                }
                mergedUserRecordCount += 1;
                continue;
              }

              if (remoteEntry.entryType === 'FAVORITE' && localEntry.entryType === 'FAVORITE') {
                await this.db.favorites_and_plans.put(
                  resolveFavoriteOrPlanConflict(localEntry, remoteEntry),
                );
                mergedUserRecordCount += 1;
                continue;
              }

              if (remoteEntry.entryType === 'WEEKLY_PLAN' && localEntry.entryType === 'WEEKLY_PLAN') {
                await this.db.favorites_and_plans.put(
                  resolveFavoriteOrPlanConflict(localEntry, remoteEntry),
                );
                mergedUserRecordCount += 1;
              }
            }
          }

          // Deterministic local recomputation of progress_projections (never pushed)
          const [allResources, allPaths, allEvents] = await Promise.all([
            this.db.resources_catalog.toArray(),
            this.db.learning_paths.toArray(),
            this.db.learning_events.toArray(),
          ]);

          const visibleResources = allResources.filter((r) => isVisibleToLearners(r.status));
          const visibleResourceIds = new Set(visibleResources.map((r) => r.id));
          const visiblePaths = allPaths.filter((p) => isVisibleToLearners(p.status));

          const nextProjections = [
            ...visibleResources.map((resource) =>
              computeResourceProgress(resource.id, allEvents, nowIso),
            ),
            ...visiblePaths.map((path) =>
              computeLearningPathProgress(
                {
                  ...path,
                  items: path.items.filter((item) => visibleResourceIds.has(item.resourceId)),
                },
                allEvents,
                nowIso,
              ),
            ),
          ];

          await this.db.progress_projections.clear();
          if (nextProjections.length > 0) {
            await this.db.progress_projections.bulkPut(nextProjections);
          }

          const cursorRecord = parseOrThrow(
            appMetadataRecordSchema,
            { key: SYNC_CURSOR_KEY, value: delta.nextCursor, updatedAt: nowIso },
            'VALIDATION_ERROR',
            'Curseur de synchronisation invalide.',
          );
          const pullRecord = parseOrThrow(
            appMetadataRecordSchema,
            { key: LAST_PULL_AT_KEY, value: nowIso, updatedAt: nowIso },
            'VALIDATION_ERROR',
            'Horodatage de synchronisation invalide.',
          );
          await this.db.app_metadata.bulkPut([cursorRecord, pullRecord]);

          return {
            upsertedCatalogCount,
            removedSuspendedCount,
            mergedUserRecordCount,
            conflictCopyCount,
            recomputedProjectionsCount: nextProjections.length,
          };
        },
      );
    });
  }
}
