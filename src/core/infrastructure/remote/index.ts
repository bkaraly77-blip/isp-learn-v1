import type {
  AdminGovernancePort,
  AiAssistantPort,
  AuthPort,
  EditorialWorkflowPort,
  MediaStoragePort,
  SyncTransportPort,
  WatchRemotePort,
} from '../../application';
import { createLocalNoopAdminAdapter } from './local-noop-admin-adapter';
import { createLocalNoopAiAdapter } from './local-noop-ai-adapter';
import { createLocalNoopEditorialAdapter } from './local-noop-editorial-adapter';
import { createLocalNoopMediaAdapter } from './local-noop-media-adapter';
import { createLocalNoopSyncTransport } from './local-noop-sync-transport';
import { createLocalNoopWatchAdapter } from './local-noop-watch-adapter';
import { createLocalOnlyAuthAdapter } from './local-only-auth-adapter';
import { readRemoteConfig, type EnvRecord } from './remote-config';
import { createSupabaseAdminAdapter } from './supabase-admin-adapter';
import { createSupabaseAiAdapter } from './supabase-ai-adapter';
import { createSupabaseAuthAdapter } from './supabase-auth-adapter';
import { createSupabaseEditorialAdapter } from './supabase-editorial-adapter';
import { createSupabaseMediaAdapter } from './supabase-media-adapter';
import { createSupabaseSyncTransport } from './supabase-sync-transport';
import { createSupabaseWatchAdapter } from './supabase-watch-adapter';

export * from './remote-config';
export * from './local-only-auth-adapter';
export * from './supabase-auth-adapter';
export * from './local-noop-sync-transport';
export * from './supabase-sync-transport';
export * from './local-noop-watch-adapter';
export * from './supabase-watch-adapter';
export * from './local-noop-ai-adapter';
export * from './supabase-ai-adapter';
export * from './local-noop-editorial-adapter';
export * from './supabase-editorial-adapter';
export * from './local-noop-media-adapter';
export * from './supabase-media-adapter';
export * from './local-noop-admin-adapter';
export * from './supabase-admin-adapter';

/**
 * Selects the appropriate AuthPort adapter from public VITE_SUPABASE_* env vars.
 * Defaults cleanly to local-only mode when server config is absent (ADR-001).
 */
export function createAuthAdapterFromEnv(env: EnvRecord = import.meta.env): AuthPort {
  const config = readRemoteConfig(env);
  if (config.mode !== 'SUPABASE_CONFIGURED' || !config.supabaseUrl) {
    return createLocalOnlyAuthAdapter(config);
  }

  const anonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (anonKey.length === 0) {
    return createLocalOnlyAuthAdapter({
      mode: 'LOCAL_ONLY',
      supabaseUrl: null,
      supabaseAnonKeyConfigured: false,
      reason: 'MISSING_ENV',
    });
  }

  return createSupabaseAuthAdapter({
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: anonKey,
    config,
  });
}

/**
 * Selects the appropriate SyncTransportPort adapter from public VITE_SUPABASE_* env vars.
 * Guarantees local no-op mode when server config is absent (ADR-002).
 */
export function createSyncTransportFromEnv(
  env: EnvRecord = import.meta.env,
): SyncTransportPort {
  const config = readRemoteConfig(env);
  if (config.mode !== 'SUPABASE_CONFIGURED' || !config.supabaseUrl) {
    return createLocalNoopSyncTransport();
  }

  const anonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (anonKey.length === 0) {
    return createLocalNoopSyncTransport();
  }

  return createSupabaseSyncTransport({
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: anonKey,
  });
}

/**
 * Selects the appropriate WatchRemotePort adapter from public VITE_SUPABASE_* env vars.
 * Falls back cleanly to local no-op mode when server config is absent (ADR-003).
 */
export function createWatchRemoteAdapterFromEnv(
  env: EnvRecord = import.meta.env,
): WatchRemotePort {
  const config = readRemoteConfig(env);
  if (config.mode !== 'SUPABASE_CONFIGURED' || !config.supabaseUrl) {
    return createLocalNoopWatchAdapter();
  }

  const anonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (anonKey.length === 0) {
    return createLocalNoopWatchAdapter();
  }

  return createSupabaseWatchAdapter({
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: anonKey,
  });
}

/**
 * Selects the appropriate AiAssistantPort adapter from public VITE_SUPABASE_* env vars.
 * Falls back cleanly to local no-op mode when server config is absent (ADR-003).
 */
export function createAiAssistantAdapterFromEnv(
  env: EnvRecord = import.meta.env,
): AiAssistantPort {
  const config = readRemoteConfig(env);
  if (config.mode !== 'SUPABASE_CONFIGURED' || !config.supabaseUrl) {
    return createLocalNoopAiAdapter();
  }

  const anonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (anonKey.length === 0) {
    return createLocalNoopAiAdapter();
  }

  return createSupabaseAiAdapter({
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: anonKey,
  });
}

/**
 * Selects the appropriate EditorialWorkflowPort adapter from public VITE_SUPABASE_* env vars.
 */
export function createEditorialAdapterFromEnv(
  env: EnvRecord = import.meta.env,
): EditorialWorkflowPort {
  const config = readRemoteConfig(env);
  if (config.mode !== 'SUPABASE_CONFIGURED' || !config.supabaseUrl) {
    return createLocalNoopEditorialAdapter();
  }

  const anonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (anonKey.length === 0) {
    return createLocalNoopEditorialAdapter();
  }

  return createSupabaseEditorialAdapter({
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: anonKey,
  });
}

/**
 * Selects the appropriate MediaStoragePort adapter from public VITE_SUPABASE_* env vars.
 */
export function createMediaStorageAdapterFromEnv(
  env: EnvRecord = import.meta.env,
): MediaStoragePort {
  const config = readRemoteConfig(env);
  if (config.mode !== 'SUPABASE_CONFIGURED' || !config.supabaseUrl) {
    return createLocalNoopMediaAdapter();
  }

  const anonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (anonKey.length === 0) {
    return createLocalNoopMediaAdapter();
  }

  return createSupabaseMediaAdapter({
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: anonKey,
  });
}

/**
 * Selects the appropriate AdminGovernancePort adapter from public VITE_SUPABASE_* env vars.
 */
export function createAdminGovernanceAdapterFromEnv(
  env: EnvRecord = import.meta.env,
): AdminGovernancePort {
  const config = readRemoteConfig(env);
  if (config.mode !== 'SUPABASE_CONFIGURED' || !config.supabaseUrl) {
    return createLocalNoopAdminAdapter();
  }

  const anonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (anonKey.length === 0) {
    return createLocalNoopAdminAdapter();
  }

  return createSupabaseAdminAdapter({
    supabaseUrl: config.supabaseUrl,
    supabaseAnonKey: anonKey,
  });
}
