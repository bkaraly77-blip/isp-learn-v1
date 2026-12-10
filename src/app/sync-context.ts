import { createContext, useContext } from 'react';
import type {
  SyncCycleResult,
  SyncOutboxMetaRecord,
  SyncStatusSnapshot,
} from '../core/application';

export interface SyncContextValue {
  snapshot: SyncStatusSnapshot;
  deadLetterItems: SyncOutboxMetaRecord[];
  syncNow: () => Promise<SyncCycleResult>;
  retryDeadLetterItem: (outboxId: string) => Promise<void>;
  discardDeadLetterItem: (outboxId: string) => Promise<void>;
}

export const SyncContext = createContext<SyncContextValue | null>(null);

export function useSync(): SyncContextValue {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSync must be used within a SyncProvider');
  }
  return context;
}
