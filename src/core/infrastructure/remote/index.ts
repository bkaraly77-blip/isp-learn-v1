import type { AuthPort } from '../../application';
import { createLocalOnlyAuthAdapter } from './local-only-auth-adapter';
import { readRemoteConfig, type EnvRecord } from './remote-config';
import { createSupabaseAuthAdapter } from './supabase-auth-adapter';

export * from './remote-config';
export * from './local-only-auth-adapter';
export * from './supabase-auth-adapter';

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
