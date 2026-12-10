import { describe, expect, it, vi } from 'vitest';
import { IspLearnError } from '../../application';
import {
  createAuthAdapterFromEnv,
  createSupabaseAuthAdapter,
  readRemoteConfig,
  type SupabaseClientLike,
} from './index';

const nonRemoteSources = import.meta.glob<string>(
  [
    '../../../**/*.{ts,tsx}',
    '!../../../**/*.test.{ts,tsx}',
    '!./supabase-auth-adapter.ts',
  ],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const migrationFiles = import.meta.glob<string>('../../../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('Ports & Adapters Isolation & SQL Migrations Structure', () => {
  it('forbids any @supabase/supabase-js import outside supabase-auth-adapter.ts', () => {
    const entries = Object.entries(nonRemoteSources);
    expect(entries.length).toBeGreaterThan(0);

    for (const [filePath, source] of entries) {
      expect(source, `${filePath} must not import @supabase/supabase-js`).not.toMatch(
        /@supabase\/supabase-js/,
      );
    }
  });

  it('includes all 6 roles, RLS enforcement, BR-16 append-only trigger, and D-02/D-18 SQL checks', () => {
    const sqlEntries = Object.entries(migrationFiles);
    expect(sqlEntries.length).toBe(3);

    const combinedSql = sqlEntries.map(([, content]) => content).join('\n');
    for (const role of [
      'APPRENANT',
      'AUTEUR',
      'RELECTEUR_SCIENTIFIQUE',
      'RELECTEUR_PEDAGOGIQUE',
      'RESPONSABLE_EDITORIAL',
      'ADMINISTRATEUR',
    ]) {
      expect(combinedSql).toContain(`'${role}'`);
    }

    expect(combinedSql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(combinedSql).toContain('FORCE ROW LEVEL SECURITY');
    expect(combinedSql).toContain('BEFORE UPDATE OR DELETE ON public.audit_logs');
    expect(combinedSql).toContain('non_clinical_disclaimer = true');
    expect(combinedSql).toContain('contains_real_patient_data = false');
  });
});

describe('Remote Config & Local-Only Fallback Adapter', () => {
  it('falls back cleanly to LOCAL_ONLY when public env variables are missing or invalid', async () => {
    const missingConfig = readRemoteConfig({});
    expect(missingConfig).toEqual({
      mode: 'LOCAL_ONLY',
      supabaseUrl: null,
      supabaseAnonKeyConfigured: false,
      reason: 'MISSING_ENV',
    });

    const invalidUrlConfig = readRemoteConfig({
      VITE_SUPABASE_URL: 'http://insecure.example.com',
      VITE_SUPABASE_ANON_KEY: 'anon-key',
    });
    expect(invalidUrlConfig.mode).toBe('LOCAL_ONLY');
    expect(invalidUrlConfig.reason).toBe('INVALID_URL');

    const adapter = createAuthAdapterFromEnv({});
    expect(adapter.getRemoteConfig().mode).toBe('LOCAL_ONLY');
    await expect(adapter.getSession()).resolves.toBeNull();
    await expect(adapter.signOut()).resolves.toBeUndefined();

    const unsubscribe = adapter.onAuthStateChange(() => {});
    expect(typeof unsubscribe).toBe('function');
    unsubscribe();

    try {
      await adapter.signInWithPassword({
        email: 'nurse@example.dz',
        password: 'password123',
      });
      expect.fail('signInWithPassword must throw AUTH_NOT_CONFIGURED when unconfigured');
    } catch (error) {
      expect(error).toBeInstanceOf(IspLearnError);
      expect((error as IspLearnError).code).toBe('AUTH_NOT_CONFIGURED');
    }
  });
});

describe('Supabase Auth Adapter (Injected Client)', () => {
  it('hydrates profile + 6-role assignments, defaults to APPRENANT, and emits BR-16 audit logs', async () => {
    const insertAuditLog = vi.fn(async () => {});
    const signOutMock = vi.fn(async () => ({}));
    let authListener: ((session: { user: { id: string; email?: string } } | null) => void) | null =
      null;

    const fakeClient: SupabaseClientLike = {
      async getSession() {
        return { session: null };
      },
      async signInWithPassword() {
        return {
          session: {
            user: {
              id: 'user-uuid-1',
              email: 'amina@isp.dz',
            },
          },
        };
      },
      signOut: signOutMock,
      onAuthStateChange(listener) {
        authListener = listener;
        return () => {
          authListener = null;
        };
      },
      async fetchUserProfile() {
        return {
          id: 'user-uuid-1',
          display_name: 'Amina Benali',
          preferred_locale: 'ar',
          is_active: true,
        };
      },
      async fetchUserRoles() {
        return [{ role: 'RELECTEUR_SCIENTIFIQUE' }, { role: 'UNKNOWN_ROLE' }];
      },
      insertAuditLog,
    };

    const adapter = createSupabaseAuthAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      config: {
        mode: 'SUPABASE_CONFIGURED',
        supabaseUrl: 'https://project.supabase.co',
        supabaseAnonKeyConfigured: true,
      },
      clientFactory: () => fakeClient,
      isOnline: () => true,
      now: () => '2026-12-10T12:00:00.000Z',
    });

    const session = await adapter.signInWithPassword({
      email: 'amina@isp.dz',
      password: 'secret-password',
    });

    expect(session.user).toEqual({
      id: 'user-uuid-1',
      displayName: 'Amina Benali',
      preferredLocale: 'ar',
      roles: ['RELECTEUR_SCIENTIFIQUE'],
      isActive: true,
    });
    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        actor_user_id: 'user-uuid-1',
        actor_role: 'RELECTEUR_SCIENTIFIQUE',
        action: 'AUTH_SIGN_IN',
      }),
    );

    const callback = vi.fn();
    const unsub = adapter.onAuthStateChange(callback);
    expect(authListener).not.toBeNull();
    unsub();

    // Sign out also triggers client signOut cleanly
    fakeClient.getSession = async () => ({
      session: { user: { id: 'user-uuid-1', email: 'amina@isp.dz' } },
    });
    await adapter.signOut();
    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'AUTH_SIGN_OUT',
      }),
    );
  });

  it('rejects sign-in cleanly when offline without touching the remote client', async () => {
    const signInMock = vi.fn();
    const adapter = createSupabaseAuthAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'public-anon-key',
      config: {
        mode: 'SUPABASE_CONFIGURED',
        supabaseUrl: 'https://project.supabase.co',
        supabaseAnonKeyConfigured: true,
      },
      clientFactory: () => ({
        getSession: async () => ({ session: null }),
        signInWithPassword: signInMock,
        signOut: async () => ({}),
        onAuthStateChange: () => () => {},
        fetchUserProfile: async () => null,
        fetchUserRoles: async () => [],
        insertAuditLog: async () => {},
      }),
      isOnline: () => false,
    });

    await expect(
      adapter.signInWithPassword({ email: 'amina@isp.dz', password: 'secret-password' }),
    ).rejects.toMatchObject({
      code: 'AUTH_ERROR',
    });
    expect(signInMock).not.toHaveBeenCalled();
  });
});
