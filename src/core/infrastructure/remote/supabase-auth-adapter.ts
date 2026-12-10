import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import {
  IspLearnError,
  isIspRole,
  validateAuditLogEntry,
  validateSignInCredentials,
  type AuditAction,
  type AuthPort,
  type AuthSession,
  type IspRole,
  type LocaleCode,
  type RemoteConfigState,
  type SignInCredentials,
} from '../../application';

export interface SupabaseRawUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

export interface SupabaseRawSession {
  user: SupabaseRawUser;
}

export interface ProfileRow {
  id: string;
  display_name: string;
  preferred_locale: string;
  is_active: boolean;
}

export interface RoleAssignmentRow {
  role: string;
}

export interface SupabaseClientLike {
  getSession(): Promise<{ session: SupabaseRawSession | null; errorMessage?: string }>;
  signInWithPassword(
    email: string,
    password: string,
  ): Promise<{ session: SupabaseRawSession | null; errorMessage?: string }>;
  signOut(): Promise<{ errorMessage?: string }>;
  onAuthStateChange(listener: (session: SupabaseRawSession | null) => void): () => void;
  fetchUserProfile(userId: string): Promise<ProfileRow | null>;
  fetchUserRoles(userId: string): Promise<RoleAssignmentRow[]>;
  insertAuditLog(payload: {
    actor_user_id: string;
    actor_role: IspRole | null;
    actor_type: 'HUMAN_USER';
    action: AuditAction;
    target_type: string;
    target_id: string;
    metadata: Record<string, string | number | boolean | null>;
  }): Promise<void>;
}

export interface SupabaseAuthAdapterOptions {
  supabaseUrl: string;
  supabaseAnonKey: string;
  config: RemoteConfigState;
  clientFactory?: (url: string, anonKey: string) => SupabaseClientLike;
  isOnline?: () => boolean;
  now?: () => string;
}

function toRawSession(session: Session | null): SupabaseRawSession | null {
  if (!session?.user) {
    return null;
  }
  return {
    user: {
      id: session.user.id,
      email: session.user.email,
      user_metadata: session.user.user_metadata as Record<string, unknown> | undefined,
    },
  };
}

function wrapOfficialSupabaseClient(client: SupabaseClient): SupabaseClientLike {
  return {
    async getSession() {
      const { data, error } = await client.auth.getSession();
      return {
        session: toRawSession(data.session),
        errorMessage: error?.message,
      };
    },

    async signInWithPassword(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      return {
        session: toRawSession(data.session),
        errorMessage: error?.message,
      };
    },

    async signOut() {
      const { error } = await client.auth.signOut();
      return {
        errorMessage: error?.message,
      };
    },

    onAuthStateChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        listener(toRawSession(session));
      });
      return () => {
        data.subscription.unsubscribe();
      };
    },

    async fetchUserProfile(userId) {
      const { data, error } = await client
        .from('user_profiles')
        .select('id, display_name, preferred_locale, is_active')
        .eq('id', userId)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      return {
        id: String(data.id),
        display_name: String(data.display_name ?? ''),
        preferred_locale: String(data.preferred_locale ?? 'fr'),
        is_active: Boolean(data.is_active ?? true),
      };
    },

    async fetchUserRoles(userId) {
      const { data, error } = await client
        .from('user_role_assignments')
        .select('role')
        .eq('user_id', userId);

      if (error || !Array.isArray(data)) {
        return [];
      }

      return data.map((row) => ({ role: String(row.role ?? '') }));
    },

    async insertAuditLog(payload) {
      await client.from('audit_logs').insert(payload);
    },
  };
}

function createDefaultClient(url: string, anonKey: string): SupabaseClientLike {
  const client = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return wrapOfficialSupabaseClient(client);
}

function deriveFallbackDisplayName(user: SupabaseRawUser): string {
  const metaName =
    typeof user.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name.trim()
      : '';
  if (metaName.length > 0) {
    return metaName;
  }
  if (typeof user.email === 'string' && user.email.includes('@')) {
    const prefix = user.email.split('@')[0]?.trim();
    if (prefix && prefix.length > 0) {
      return prefix;
    }
  }
  return 'Apprenant ISP-Learn';
}

function deriveLocale(rawLocale: unknown): LocaleCode {
  return rawLocale === 'ar' ? 'ar' : 'fr';
}

function defaultIsOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

/**
 * Supabase Auth adapter isolated in Infrastructure (ADR-001).
 * Hydrates minimal profile and 6-role RBAC assignments and emits best-effort BR-16 audit events.
 */
export function createSupabaseAuthAdapter(options: SupabaseAuthAdapterOptions): AuthPort {
  const isOnline = options.isOnline ?? defaultIsOnline;
  const now = options.now ?? (() => new Date().toISOString());
  let clientInstance: SupabaseClientLike | null = null;

  function getClient(): SupabaseClientLike {
    if (!clientInstance) {
      const factory = options.clientFactory ?? createDefaultClient;
      clientInstance = factory(options.supabaseUrl, options.supabaseAnonKey);
    }
    return clientInstance;
  }

  async function hydrateSession(rawSession: SupabaseRawSession | null): Promise<AuthSession | null> {
    if (!rawSession) {
      return null;
    }

    const client = getClient();
    let profile: ProfileRow | null;
    let roleRows: RoleAssignmentRow[];

    try {
      [profile, roleRows] = await Promise.all([
        client.fetchUserProfile(rawSession.user.id),
        client.fetchUserRoles(rawSession.user.id),
      ]);
    } catch {
      profile = null;
      roleRows = [];
    }

    const validRoles: IspRole[] = [];
    for (const row of roleRows) {
      if (isIspRole(row.role) && !validRoles.includes(row.role)) {
        validRoles.push(row.role);
      }
    }

    const roles: readonly IspRole[] =
      validRoles.length > 0 ? validRoles : ['APPRENANT'];

    const displayName =
      profile && profile.display_name.trim().length > 0
        ? profile.display_name.trim()
        : deriveFallbackDisplayName(rawSession.user);

    const preferredLocale = profile
      ? deriveLocale(profile.preferred_locale)
      : deriveLocale(rawSession.user.user_metadata?.preferred_locale);

    return {
      user: {
        id: rawSession.user.id,
        displayName,
        preferredLocale,
        roles,
        isActive: profile ? profile.is_active : true,
      },
      authenticatedAt: now(),
    };
  }

  async function recordAuthAuditBestEffort(
    action: 'AUTH_SIGN_IN' | 'AUTH_SIGN_OUT',
    session: AuthSession,
  ): Promise<void> {
    try {
      const primaryRole: IspRole | null = session.user.roles[0] ?? null;
      const occurredAt = now();
      const metadata: Record<string, string | number | boolean | null> = {
        channel: 'pwa_optional_auth',
        roleCount: session.user.roles.length,
      };

      validateAuditLogEntry({
        id: `client-${action.toLowerCase()}`,
        actorUserId: session.user.id,
        actorRole: primaryRole,
        actorType: 'HUMAN_USER',
        action,
        targetType: 'auth_session',
        targetId: session.user.id,
        metadata,
        occurredAt,
      });

      await getClient().insertAuditLog({
        actor_user_id: session.user.id,
        actor_role: primaryRole,
        actor_type: 'HUMAN_USER',
        action,
        target_type: 'auth_session',
        target_id: session.user.id,
        metadata,
      });
    } catch {
      // Best-effort audit logging must never block local learning or sign-out.
    }
  }

  return {
    getRemoteConfig(): RemoteConfigState {
      return options.config;
    },

    async getSession(): Promise<AuthSession | null> {
      try {
        const { session, errorMessage } = await getClient().getSession();
        if (errorMessage || !session) {
          return null;
        }
        return await hydrateSession(session);
      } catch {
        return null;
      }
    },

    async signInWithPassword(credentials: SignInCredentials): Promise<AuthSession> {
      const validated = validateSignInCredentials(credentials);

      if (!isOnline()) {
        throw new IspLearnError(
          'AUTH_ERROR',
          'Appareil hors ligne : la connexion au compte nécessite un accès réseau. Vos données locales restent accessibles.',
        );
      }

      let result: { session: SupabaseRawSession | null; errorMessage?: string };
      try {
        result = await getClient().signInWithPassword(validated.email, validated.password);
      } catch (err: unknown) {
        throw new IspLearnError(
          'AUTH_ERROR',
          'Échec de connexion au serveur d’authentification.',
          { cause: err },
        );
      }

      if (result.errorMessage || !result.session) {
        throw new IspLearnError(
          'AUTH_ERROR',
          result.errorMessage ?? 'Identifiants refusés par le serveur d’authentification.',
        );
      }

      const hydrated = await hydrateSession(result.session);
      if (!hydrated) {
        throw new IspLearnError(
          'AUTH_ERROR',
          'Session authentifiée introuvable après connexion.',
        );
      }

      if (!hydrated.user.isActive) {
        await getClient().signOut();
        throw new IspLearnError(
          'UNAUTHORIZED_ROLE',
          'Ce compte est désactivé. Contactez un administrateur ISP-Learn.',
        );
      }

      await recordAuthAuditBestEffort('AUTH_SIGN_IN', hydrated);
      return hydrated;
    },

    async signOut(): Promise<void> {
      const current = await this.getSession();
      if (current && isOnline()) {
        await recordAuthAuditBestEffort('AUTH_SIGN_OUT', current);
      }

      const { errorMessage } = await getClient().signOut();
      if (errorMessage) {
        throw new IspLearnError('AUTH_ERROR', errorMessage);
      }
    },

    onAuthStateChange(listener: (session: AuthSession | null) => void): () => void {
      return getClient().onAuthStateChange((rawSession) => {
        void hydrateSession(rawSession).then((hydrated) => {
          listener(hydrated);
        });
      });
    },
  };
}
