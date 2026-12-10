import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  MediaPortResult,
  MediaStoragePort,
  UploadEditorialMediaInput,
} from '../../application';
import {
  EDITORIAL_MEDIA_BUCKET,
  IspLearnError,
  buildEditorialMediaStoragePath,
  type EditorialMediaAsset,
} from '../../domain';
import { editorialMediaAssetSchema, parseOrThrow } from '../schemas';
import { generateUuidV4 } from '../uuid';

export interface SupabaseMediaDbError {
  code?: string;
  message: string;
}

export interface MediaSupabaseClientLike {
  listAssets(
    resourceId: string,
    resourceVersion?: string,
  ): Promise<{ rows: unknown[]; error?: SupabaseMediaDbError }>;
  uploadBinary(params: {
    bucket: string;
    path: string;
    content: Blob | ArrayBuffer | Uint8Array;
    contentType: string;
  }): Promise<{ error?: SupabaseMediaDbError }>;
  removeBinary(params: {
    bucket: string;
    paths: string[];
  }): Promise<{ error?: SupabaseMediaDbError }>;
  insertAssetMetadata(payload: {
    id: string;
    resource_id: string;
    resource_version: string;
    storage_bucket: string;
    storage_path: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    title_fr: string;
    title_ar: string | null;
    alt_text_fr: string | null;
    alt_text_ar: string | null;
    contains_real_patient_data: false;
    uploaded_by: string;
  }): Promise<{ row: unknown; error?: SupabaseMediaDbError }>;
  fetchAssetStoragePath(
    assetId: string,
  ): Promise<{ storagePath: string | null; error?: SupabaseMediaDbError }>;
  deleteAssetMetadata(assetId: string): Promise<{ error?: SupabaseMediaDbError }>;
  createSignedUrl(params: {
    bucket: string;
    path: string;
    expiresInSeconds: number;
  }): Promise<{ signedUrl: string | null; error?: SupabaseMediaDbError }>;
}

export interface SupabaseMediaAdapterOptions {
  supabaseUrl: string;
  supabaseAnonKey: string;
  clientFactory?: (url: string, anonKey: string) => MediaSupabaseClientLike;
  isOnline?: () => boolean;
  now?: () => string;
  createId?: () => string;
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function mapRawMediaRow(raw: unknown): EditorialMediaAsset {
  const row = (raw ?? {}) as Record<string, unknown>;
  return parseOrThrow(
    editorialMediaAssetSchema,
    {
      id: row.id,
      resourceId: row.resource_id,
      resourceVersion: row.resource_version,
      storageBucket: row.storage_bucket,
      storagePath: row.storage_path,
      fileName: row.file_name,
      mimeType: row.mime_type,
      sizeBytes: typeof row.size_bytes === 'string' ? Number(row.size_bytes) : row.size_bytes,
      ...(typeof row.sha256_checksum === 'string' && row.sha256_checksum.length === 64
        ? { sha256Checksum: row.sha256_checksum }
        : {}),
      titleFr: row.title_fr,
      ...(typeof row.title_ar === 'string' && row.title_ar.trim().length > 0
        ? { titleAr: row.title_ar }
        : {}),
      ...(typeof row.alt_text_fr === 'string' && row.alt_text_fr.trim().length > 0
        ? { altTextFr: row.alt_text_fr }
        : {}),
      ...(typeof row.alt_text_ar === 'string' && row.alt_text_ar.trim().length > 0
        ? { altTextAr: row.alt_text_ar }
        : {}),
      containsRealPatientData: row.contains_real_patient_data,
      uploadedBy: row.uploaded_by,
      createdAt: row.created_at,
    },
    'VALIDATION_ERROR',
    'Métadonnées média P1 distantes invalides.',
  );
}

function mapMediaError<T>(error: SupabaseMediaDbError): MediaPortResult<T> {
  const code = error.code ?? '';
  const lower = error.message.toLowerCase();
  if (code === 'PGRST301' || lower.includes('jwt') || lower.includes('401')) {
    return {
      kind: 'AUTH_REQUIRED',
      message: 'Session expirée ou authentification requise pour accéder aux médias P1.',
    };
  }
  if (
    code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return {
      kind: 'FORBIDDEN',
      message: error.message || 'Accès refusé au stockage média P1.',
    };
  }
  return {
    kind: 'ERROR',
    code: code || 'MEDIA_STORAGE_ERROR',
    message: error.message || 'Erreur du stockage objet des médias P1.',
  };
}

function wrapSupabaseMediaClient(client: SupabaseClient): MediaSupabaseClientLike {
  const selectColumns =
    'id, resource_id, resource_version, storage_bucket, storage_path, file_name, mime_type, size_bytes, sha256_checksum, title_fr, title_ar, alt_text_fr, alt_text_ar, contains_real_patient_data, uploaded_by, created_at';

  return {
    async listAssets(resourceId, resourceVersion) {
      let query = client
        .from('editorial_media_assets')
        .select(selectColumns)
        .eq('resource_id', resourceId)
        .order('created_at', { ascending: false });

      if (resourceVersion) {
        query = query.eq('resource_version', resourceVersion);
      }

      const { data, error } = await query;
      if (error) {
        return { rows: [], error: { code: error.code, message: error.message } };
      }
      return { rows: Array.isArray(data) ? data : [] };
    },

    async uploadBinary({ bucket, path, content, contentType }) {
      const { error } = await client.storage.from(bucket).upload(path, content, {
        contentType,
        upsert: false,
      });
      if (error) {
        return { error: { message: error.message } };
      }
      return {};
    },

    async removeBinary({ bucket, paths }) {
      const { error } = await client.storage.from(bucket).remove(paths);
      if (error) {
        return { error: { message: error.message } };
      }
      return {};
    },

    async insertAssetMetadata(payload) {
      const { data, error } = await client
        .from('editorial_media_assets')
        .insert(payload)
        .select(selectColumns)
        .single();

      if (error) {
        return { row: null, error: { code: error.code, message: error.message } };
      }
      return { row: data };
    },

    async fetchAssetStoragePath(assetId) {
      const { data, error } = await client
        .from('editorial_media_assets')
        .select('storage_path')
        .eq('id', assetId)
        .maybeSingle();

      if (error) {
        return { storagePath: null, error: { code: error.code, message: error.message } };
      }
      return {
        storagePath:
          data && typeof data.storage_path === 'string' ? data.storage_path : null,
      };
    },

    async deleteAssetMetadata(assetId) {
      const { error } = await client
        .from('editorial_media_assets')
        .delete()
        .eq('id', assetId);
      if (error) {
        return { error: { code: error.code, message: error.message } };
      }
      return {};
    },

    async createSignedUrl({ bucket, path, expiresInSeconds }) {
      const { data, error } = await client.storage
        .from(bucket)
        .createSignedUrl(path, expiresInSeconds);
      if (error || !data?.signedUrl) {
        return {
          signedUrl: null,
          error: { message: error?.message ?? 'URL signée indisponible.' },
        };
      }
      return { signedUrl: data.signedUrl };
    },
  };
}

/**
 * Supabase Storage + metadata adapter for heavy P1 media assets.
 * Never writes binary payloads or metadata into IndexedDB.
 */
export function createSupabaseMediaAdapter(
  options: SupabaseMediaAdapterOptions,
): MediaStoragePort {
  const isOnline = options.isOnline ?? defaultIsOnline;
  const nowMs = () => Date.now();
  const createId = options.createId ?? generateUuidV4;
  let clientInstance: MediaSupabaseClientLike | null = null;

  function getClient(): MediaSupabaseClientLike {
    if (!clientInstance) {
      if (options.clientFactory) {
        clientInstance = options.clientFactory(options.supabaseUrl, options.supabaseAnonKey);
      } else {
        const supabase = createClient(options.supabaseUrl, options.supabaseAnonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
          },
        });
        clientInstance = wrapSupabaseMediaClient(supabase);
      }
    }
    return clientInstance;
  }

  function offlineResult<T>(): MediaPortResult<T> {
    return {
      kind: 'OFFLINE',
      message: 'Appareil hors ligne : les médias lourds P1 nécessitent une connexion.',
    };
  }

  function handleCaught<T>(error: unknown): MediaPortResult<T> {
    if (error instanceof IspLearnError) {
      return { kind: 'ERROR', code: error.code, message: error.message };
    }
    return {
      kind: 'ERROR',
      code: 'MEDIA_STORAGE_ERROR',
      message:
        error instanceof Error && error.message
          ? error.message
          : 'Impossible d’accéder au stockage média P1.',
    };
  }

  return {
    mode: 'REMOTE_SUPABASE',

    async listAssets(resourceId, resourceVersion) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const { rows, error } = await getClient().listAssets(resourceId, resourceVersion);
        if (error) {
          return mapMediaError(error);
        }
        return { kind: 'OK', data: rows.map(mapRawMediaRow) };
      } catch (error: unknown) {
        return handleCaught(error);
      }
    },

    async uploadAsset(input: UploadEditorialMediaInput) {
      if (!isOnline()) {
        return offlineResult();
      }
      const assetId = createId();
      const storagePath = buildEditorialMediaStoragePath({
        resourceId: input.resourceId,
        resourceVersion: input.resourceVersion,
        assetId,
        fileName: input.fileName,
      });

      try {
        const client = getClient();
        const uploadRes = await client.uploadBinary({
          bucket: EDITORIAL_MEDIA_BUCKET,
          path: storagePath,
          content: input.content,
          contentType: input.mimeType,
        });
        if (uploadRes.error) {
          return mapMediaError(uploadRes.error);
        }

        const insertRes = await client.insertAssetMetadata({
          id: assetId,
          resource_id: input.resourceId,
          resource_version: input.resourceVersion,
          storage_bucket: EDITORIAL_MEDIA_BUCKET,
          storage_path: storagePath,
          file_name: input.fileName.trim(),
          mime_type: input.mimeType,
          size_bytes: input.sizeBytes,
          title_fr: input.titleFr.trim(),
          title_ar: input.titleAr?.trim() || null,
          alt_text_fr: input.altTextFr?.trim() || null,
          alt_text_ar: input.altTextAr?.trim() || null,
          contains_real_patient_data: false,
          uploaded_by: input.uploadedBy,
        });

        if (insertRes.error) {
          await client.removeBinary({
            bucket: EDITORIAL_MEDIA_BUCKET,
            paths: [storagePath],
          });
          return mapMediaError(insertRes.error);
        }

        return { kind: 'OK', data: mapRawMediaRow(insertRes.row) };
      } catch (error: unknown) {
        return handleCaught(error);
      }
    },

    async deleteAsset(assetId) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const client = getClient();
        const pathRes = await client.fetchAssetStoragePath(assetId);
        if (pathRes.error) {
          return mapMediaError(pathRes.error);
        }

        const deleteRes = await client.deleteAssetMetadata(assetId);
        if (deleteRes.error) {
          return mapMediaError(deleteRes.error);
        }

        if (pathRes.storagePath) {
          await client.removeBinary({
            bucket: EDITORIAL_MEDIA_BUCKET,
            paths: [pathRes.storagePath],
          });
        }

        return { kind: 'OK', data: undefined };
      } catch (error: unknown) {
        return handleCaught(error);
      }
    },

    async getSignedDownloadUrl(storagePath, expiresInSeconds = 300) {
      if (!isOnline()) {
        return offlineResult();
      }
      try {
        const ttl = Math.min(Math.max(expiresInSeconds, 60), 3600);
        const { signedUrl, error } = await getClient().createSignedUrl({
          bucket: EDITORIAL_MEDIA_BUCKET,
          path: storagePath,
          expiresInSeconds: ttl,
        });
        if (error || !signedUrl) {
          return mapMediaError(
            error ?? { message: 'Impossible de générer une URL signée pour ce média.' },
          );
        }
        const expiresAt = options.now
          ? options.now()
          : new Date(nowMs() + ttl * 1000).toISOString();
        return {
          kind: 'OK',
          data: { signedUrl, expiresAt },
        };
      } catch (error: unknown) {
        return handleCaught(error);
      }
    },
  };
}
