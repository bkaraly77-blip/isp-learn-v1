import {
  ArrowLeft,
  Lock,
  RefreshCw,
  ScrollText,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useAuth } from '../../app/auth-context';
import { useRouter } from '../../app/router-context';
import {
  AUDIT_ACTIONS,
  ISP_ROLES,
  canAccessAdminConsole,
  canAssignRole,
  canReadAuditLogs,
  type AuditAction,
  type AuditLogEntry,
  type EditorialActorContext,
  type IspRole,
  type ManagedUserSummary,
} from '../../core/application';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';

export function AdminConsolePage() {
  const { t } = useTranslation();
  const { navigate } = useRouter();
  const { adminService } = useAppServices();
  const { status: authStatus, session } = useAuth();
  const isOnline = useOnlineStatus();

  const [users, setUsers] = useState<ManagedUserSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState<IspRole>('AUTEUR');
  const [assignReason, setAssignReason] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | AuditAction>('ALL');
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const actor: EditorialActorContext | null = useMemo(() => {
    if (authStatus !== 'AUTHENTICATED' || !session) {
      return null;
    }
    return {
      userId: session.user.id,
      roles: session.user.roles,
    };
  }, [authStatus, session]);

  const isUnconfigured = adminService.mode === 'LOCAL_NOOP';
  const hasAdminConsoleAccess = actor ? canAccessAdminConsole(actor.roles) : false;
  const isAdministrator = actor ? canAssignRole(actor.roles) : false;
  const canViewAuditLogs = actor ? canReadAuditLogs(actor.roles) : false;

  const loadGovernanceData = useCallback(async () => {
    if (!actor || !hasAdminConsoleAccess || isUnconfigured || !isOnline) {
      return;
    }
    setIsBusy(true);
    setErrorMessage(null);
    try {
      if (isAdministrator) {
        const usersResult = await adminService.listManagedUsers(actor);
        if (usersResult.kind === 'OK') {
          setUsers(usersResult.data);
          setSelectedUserId((current) => current || usersResult.data[0]?.id || '');
        } else {
          setErrorMessage(usersResult.message);
        }
      }

      if (canViewAuditLogs) {
        const auditResult = await adminService.listAuditLogs(actor, {
          ...(actionFilter !== 'ALL' ? { action: actionFilter } : {}),
          limit: 50,
        });
        if (auditResult.kind === 'OK') {
          setAuditLogs(auditResult.data);
        } else {
          setErrorMessage(auditResult.message);
        }
      }
    } finally {
      setIsBusy(false);
    }
  }, [
    actionFilter,
    actor,
    adminService,
    canViewAuditLogs,
    hasAdminConsoleAccess,
    isAdministrator,
    isOnline,
    isUnconfigured,
  ]);

  useEffect(() => {
    if (!actor || !hasAdminConsoleAccess || isUnconfigured || !isOnline) {
      return undefined;
    }
    let active = true;

    const usersPromise = isAdministrator
      ? adminService.listManagedUsers(actor)
      : Promise.resolve(null);
    const auditPromise = canViewAuditLogs
      ? adminService.listAuditLogs(actor, {
          ...(actionFilter !== 'ALL' ? { action: actionFilter } : {}),
          limit: 50,
        })
      : Promise.resolve(null);

    void Promise.all([usersPromise, auditPromise]).then(([usersResult, auditResult]) => {
      if (!active) {
        return;
      }
      if (usersResult) {
        if (usersResult.kind === 'OK') {
          setUsers(usersResult.data);
          setSelectedUserId((current) => current || usersResult.data[0]?.id || '');
        } else {
          setErrorMessage(usersResult.message);
        }
      }
      if (auditResult) {
        if (auditResult.kind === 'OK') {
          setAuditLogs(auditResult.data);
        } else {
          setErrorMessage(auditResult.message);
        }
      }
    });

    return () => {
      active = false;
    };
  }, [
    actionFilter,
    actor,
    adminService,
    canViewAuditLogs,
    hasAdminConsoleAccess,
    isAdministrator,
    isOnline,
    isUnconfigured,
  ]);

  async function handleAssignRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actor || !selectedUserId || isBusy) {
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const result = await adminService.assignRole(
        actor,
        selectedUserId,
        selectedRole,
        assignReason,
      );
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      setAssignReason('');
      setStatusMessage(t('admin.roleAssignedStatus'));
      await loadGovernanceData();
    } finally {
      setIsBusy(false);
    }
  }

  async function handleRevokeRole(targetUserId: string, role: IspRole) {
    if (!actor || isBusy) {
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const result = await adminService.revokeRole(actor, targetUserId, role);
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      setStatusMessage(t('admin.roleRevokedStatus'));
      await loadGovernanceData();
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={() => navigate('more')}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
          <span>{t('a11y.backToMore')}</span>
        </button>
      </div>

      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('admin.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('admin.intro')}
        </p>
      </div>

      <NonClinicalNotice />

      {isUnconfigured ? (
        <HonestStateCard
          icon={Shield}
          badge={t('status.connectedOnlyBadge')}
          title={t('admin.unconfiguredTitle')}
          description={t('admin.unconfiguredDescription')}
          variant="connected"
        />
      ) : !isOnline ? (
        <HonestStateCard
          icon={WifiOff}
          badge={t('pwa.offlineBadge')}
          title={t('admin.offlineTitle')}
          description={t('admin.offlineDescription')}
          variant="connected"
        />
      ) : !actor ? (
        <HonestStateCard
          icon={Lock}
          badge={t('status.connectedOnlyBadge')}
          title={t('admin.authRequiredTitle')}
          description={t('admin.authRequiredDescription')}
          variant="connected"
        />
      ) : !hasAdminConsoleAccess ? (
        <HonestStateCard
          icon={ShieldAlert}
          badge={t('status.connectedOnlyBadge')}
          title={t('admin.forbiddenTitle')}
          description={t('admin.forbiddenDescription')}
          variant="connected"
        />
      ) : (
        <div className="space-y-6">
          <div aria-live="polite" className="space-y-3">
            {errorMessage ? <StatusAlert variant="error" message={errorMessage} /> : null}
            {statusMessage ? <StatusAlert variant="success" message={statusMessage} /> : null}
          </div>

          {isAdministrator ? (
            <Card className="space-y-4 text-start">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    {t('admin.rolesSectionTitle')}
                  </h2>
                </div>
                <span className="rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)]">
                  {t('admin.connectedBadge')}
                </span>
              </div>

              {users.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('admin.emptyUsersTitle')}
                </p>
              ) : (
                <>
                  <ul className="space-y-3">
                    {users.map((managedUser) => (
                      <li
                        key={managedUser.id}
                        className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {managedUser.displayName}
                          </span>
                          <span className="break-all text-xs text-[var(--text-muted)]">
                            {managedUser.id}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {managedUser.roles.map((role) => (
                            <span
                              key={`${managedUser.id}-${role}`}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--brand-soft)] py-0 ps-3 pe-1 text-xs font-semibold text-[var(--brand-text)]"
                            >
                              <span>{t(`auth.roles.${role}`)}</span>
                              <button
                                type="button"
                                onClick={() => void handleRevokeRole(managedUser.id, role)}
                                disabled={
                                  isBusy ||
                                  (managedUser.id === actor.userId && role === 'ADMINISTRATEUR')
                                }
                                aria-label={`${t('admin.revokeRoleButton')} ${t(`auth.roles.${role}`)} (${managedUser.displayName})`}
                                className="inline-flex min-h-11 items-center rounded-full px-2.5 py-1 text-xs font-bold text-[var(--danger-text)] hover:bg-[var(--danger-bg)] disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {t('admin.revokeRoleButton')}
                              </button>
                            </span>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>

                  <form
                    onSubmit={(event) => void handleAssignRole(event)}
                    className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="admin-target-user"
                          className="block text-xs font-semibold text-[var(--text-primary)]"
                        >
                          {t('admin.targetUserLabel')}
                        </label>
                        <select
                          id="admin-target-user"
                          value={selectedUserId}
                          onChange={(event) => setSelectedUserId(event.target.value)}
                          className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                        >
                          {users.map((managedUser) => (
                            <option key={managedUser.id} value={managedUser.id}>
                              {managedUser.displayName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="admin-target-role"
                          className="block text-xs font-semibold text-[var(--text-primary)]"
                        >
                          {t('admin.roleToAssignLabel')}
                        </label>
                        <select
                          id="admin-target-role"
                          value={selectedRole}
                          onChange={(event) => setSelectedRole(event.target.value as IspRole)}
                          className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                        >
                          {ISP_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {t(`auth.roles.${role}`)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="admin-assign-reason"
                        className="block text-xs font-semibold text-[var(--text-primary)]"
                      >
                        {t('admin.assignReasonLabel')}
                      </label>
                      <input
                        id="admin-assign-reason"
                        type="text"
                        value={assignReason}
                        onChange={(event) => setAssignReason(event.target.value)}
                        placeholder={t('admin.assignReasonPlaceholder')}
                        className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isBusy || !selectedUserId}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
                    >
                      <UserPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
                      <span>{t('admin.assignRoleButton')}</span>
                    </button>
                  </form>
                </>
              )}
            </Card>
          ) : (
            <HonestStateCard
              icon={Shield}
              badge={t('admin.auditReadOnlyBadge')}
              title={t('admin.rolesAdminOnlyTitle')}
              description={t('admin.rolesAdminOnlyDescription')}
              variant="connected"
            />
          )}

          <Card className="space-y-4 text-start">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScrollText className="h-5 w-5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {t('admin.auditSectionTitle')}
                </h2>
              </div>
              <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]">
                {t('admin.auditReadOnlyBadge')}
              </span>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-full space-y-1 sm:w-auto">
                <label
                  htmlFor="admin-audit-action-filter"
                  className="block text-xs font-semibold text-[var(--text-primary)]"
                >
                  {t('admin.auditActionFilterLabel')}
                </label>
                <select
                  id="admin-audit-action-filter"
                  value={actionFilter}
                  onChange={(event) =>
                    setActionFilter(event.target.value as 'ALL' | AuditAction)
                  }
                  className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] sm:w-auto"
                >
                  <option value="ALL">{t('admin.allActionsOption')}</option>
                  {AUDIT_ACTIONS.map((action) => (
                    <option key={action} value={action}>
                      {t(`admin.auditActions.${action}`)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => void loadGovernanceData()}
                disabled={isBusy}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span>{t('admin.refreshAuditButton')}</span>
              </button>
            </div>

            {auditLogs.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {t('admin.emptyAuditTitle')}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {t('admin.emptyAuditDescription')}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                <table className="min-w-full border-collapse text-start text-xs">
                  <thead className="bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        {t('admin.auditColumns.occurredAt')}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        {t('admin.auditColumns.action')}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        {t('admin.auditColumns.actor')}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        {t('admin.auditColumns.target')}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        {t('admin.auditColumns.reason')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--surface-card)]">
                    {auditLogs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="whitespace-nowrap px-3 py-2.5 text-[var(--text-muted)]">
                          {entry.occurredAt}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[var(--text-primary)]">
                          {t(`admin.auditActions.${entry.action}`)}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                          {entry.actorRole ? t(`auth.roles.${entry.actorRole}`) : entry.actorType}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                          {entry.targetType}:{entry.targetId}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                          {entry.reason ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
