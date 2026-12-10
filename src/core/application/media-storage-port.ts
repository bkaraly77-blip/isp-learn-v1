import type {
  AllowedEditorialMediaMimeType,
  EditorialMediaAsset,
  IsoDateTimeString,
} from '../domain';

export type MediaAdapterMode = 'LOCAL_NOOP' | 'REMOTE_SUPABASE';

export type MediaPortResult<T> =
  | {
      kind: 'OK';
      data: T;
    }
  | {
      kind: 'NOT_CONFIGURED';
      message: string;
    }
  | {
      kind: 'OFFLINE';
      message: string;
    }
  | {
      kind: 'AUTH_REQUIRED';
      message: string;
    }
  | {
      kind: 'FORBIDDEN';
      message: string;
    }
  | {
      kind: 'ERROR';
      code: string;
      message: string;
    };

export interface UploadEditorialMediaInput {
  resourceId: string;
  resourceVersion: string;
  fileName: string;
  mimeType: AllowedEditorialMediaMimeType;
  sizeBytes: number;
  content: Blob | ArrayBuffer | Uint8Array;
  titleFr: string;
  titleAr?: string;
  altTextFr?: string;
  altTextAr?: string;
  uploadedBy: string;
  containsRealPatientData: false;
}

export interface SignedMediaUrlResult {
  signedUrl: string;
  expiresAt: IsoDateTimeString;
}

/**
 * Application port for heavy P1 media storage (`editorial-media-p1` bucket + `editorial_media_assets` table).
 * Keeps heavy binaries completely out of IndexedDB so J1 Offline-First stays lightweight.
 */
export interface MediaStoragePort {
  readonly mode: MediaAdapterMode;
  listAssets(resourceId: string, resourceVersion?: string): Promise<MediaPortResult<EditorialMediaAsset[]>>;
  uploadAsset(input: UploadEditorialMediaInput): Promise<MediaPortResult<EditorialMediaAsset>>;
  deleteAsset(assetId: string): Promise<MediaPortResult<void>>;
  getSignedDownloadUrl(
    storagePath: string,
    expiresInSeconds?: number,
  ): Promise<MediaPortResult<SignedMediaUrlResult>>;
}
