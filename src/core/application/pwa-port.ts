export type PwaUpdateCheckResult =
  | 'update-available'
  | 'up-to-date'
  | 'offline'
  | 'throttled'
  | 'unsupported'
  | 'error';

export interface PwaRegistrationHandlers {
  onNeedRefresh: () => void;
  onOfflineReady: () => void;
  onRegisterError: (error: unknown) => void;
}

export interface PwaUpdateAdapter {
  register(handlers: PwaRegistrationHandlers): () => Promise<void>;
  checkForUpdate?: () => Promise<PwaUpdateCheckResult>;
}
