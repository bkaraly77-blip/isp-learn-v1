import type { RemoteConfigPort, RemoteConfigState } from '../../application';

export type EnvRecord = Readonly<Record<string, string | boolean | undefined>>;

function isAllowedSupabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') {
      return parsed.hostname.length > 0;
    }
    if (parsed.protocol === 'http:') {
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Reads only public VITE_SUPABASE_* environment variables.
 * Never reads or expects secret server keys in the client bundle (ADR-001).
 */
export function readRemoteConfig(env: EnvRecord = import.meta.env): RemoteConfigState {
  const rawUrl = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
  const rawAnonKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  if (rawUrl.length === 0 || rawAnonKey.length === 0) {
    return {
      mode: 'LOCAL_ONLY',
      supabaseUrl: null,
      supabaseAnonKeyConfigured: false,
      reason: 'MISSING_ENV',
    };
  }

  if (!isAllowedSupabaseUrl(rawUrl)) {
    return {
      mode: 'LOCAL_ONLY',
      supabaseUrl: null,
      supabaseAnonKeyConfigured: false,
      reason: 'INVALID_URL',
    };
  }

  return {
    mode: 'SUPABASE_CONFIGURED',
    supabaseUrl: rawUrl.replace(/\/+$/, ''),
    supabaseAnonKeyConfigured: true,
  };
}

export function createEnvRemoteConfigPort(env: EnvRecord = import.meta.env): RemoteConfigPort {
  return {
    getConfig: () => readRemoteConfig(env),
  };
}
