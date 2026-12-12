import { ArrowLeft, ArrowRight, CalendarClock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter } from '../../app/router-context';
import type { WeeklyPlanOverview, WeeklyPlanStatus } from '../../core/application';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { LoadingSkeleton } from '../../shared/ui/LoadingSkeleton';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { getCurrentIsoWeek, shiftIsoWeek } from '../../shared/utils/iso-week';
import { resolveLocalizedText } from '../../shared/utils/localized-text';

export function WeeklyPlanPage() {
  const { t, i18n } = useTranslation();
  const { navigate, openResource } = useRouter();
  const { service, revision, notifyDataChanged } = useAppServices();

  const [weekIso, setWeekIso] = useState<string>(() => getCurrentIsoWeek());
  const [overview, setOverview] = useState<WeeklyPlanOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FormattedUiError | null>(null);

  const [label, setLabel] = useState('');
  const [minutes, setMinutes] = useState('20');
  const [selectedResourceId, setSelectedResourceId] = useState('');

  useEffect(() => {
    let active = true;

    void service
      .getWeeklyPlanOverview(weekIso)
      .then((result) => {
        if (active) {
          setError(null);
          setOverview(result);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(formatUiError(err, t('errors.genericRead')));
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [service, weekIso, revision, t]);

  async function handleAddPlanItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsedMinutes = Number(minutes);
    try {
      await service.saveWeeklyPlanItem({
        weekIso,
        label,
        plannedMinutes: Number.isFinite(parsedMinutes) ? Math.trunc(parsedMinutes) : -1,
        ...(selectedResourceId ? { resourceId: selectedResourceId } : {}),
      });
      setLabel('');
      setMinutes('20');
      setSelectedResourceId('');
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleStatusChange(itemId: string, status: WeeklyPlanStatus) {
    setError(null);
    try {
      await service.updateWeeklyPlanItemStatus(itemId, status);
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  async function handleDeleteItem(itemId: string) {
    setError(null);
    try {
      await service.deleteWorkspaceEntry(itemId);
      notifyDataChanged();
    } catch (err: unknown) {
      setError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  const resourceById = new Map(
    (overview?.availableResources ?? []).map((resource) => [resource.id, resource]),
  );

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
          {t('weeklyPlan.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('weeklyPlan.intro')}
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] px-4 py-3 text-start text-sm text-[var(--brand-text)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
        <p className="font-medium">{t('weeklyPlan.flexibleRuleNotice')}</p>
      </div>

      {error ? (
        <StatusAlert variant="error" message={error.message} details={error.details} />
      ) : null}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-start">
            <span className="block text-xs text-[var(--text-muted)]">
              {t('weeklyPlan.weekLabel')}
            </span>
            <span className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
              {weekIso}
            </span>
          </div>

          <div className="flex max-w-full gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <button
              type="button"
              onClick={() => setWeekIso((current) => shiftIsoWeek(current, -1))}
              className="min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              {t('weeklyPlan.previousWeek')}
            </button>
            <button
              type="button"
              onClick={() => setWeekIso(getCurrentIsoWeek())}
              className="min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--brand-text)]"
            >
              {t('weeklyPlan.currentWeek')}
            </button>
            <button
              type="button"
              onClick={() => setWeekIso((current) => shiftIsoWeek(current, 1))}
              className="min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              {t('weeklyPlan.nextWeek')}
            </button>
          </div>
        </div>

        {overview ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-xl bg-[var(--surface-subtle)] p-3 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('weeklyPlan.summaryPlanned')}
              </span>
              <span className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                {overview.summary.plannedCount}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)] p-3 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('weeklyPlan.summaryDone')}
              </span>
              <span className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                {overview.summary.doneCount}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)] p-3 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('weeklyPlan.summarySkipped')}
              </span>
              <span className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                {overview.summary.skippedCount}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface-subtle)] p-3 text-start">
              <span className="block text-xs text-[var(--text-muted)]">
                {t('weeklyPlan.summaryMinutes')}
              </span>
              <span className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                {overview.summary.completedMinutes} / {overview.summary.totalPlannedMinutes}
              </span>
            </div>
            <div className="col-span-2 rounded-xl bg-[var(--surface-subtle)] p-3 text-start sm:col-span-1">
              <span className="block text-xs text-[var(--text-muted)]">BR-05</span>
              <div className="mt-0.5">
                <Badge variant="brand">{t('weeklyPlan.summaryPenalty')}</Badge>
              </div>
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4 text-start">
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          {t('weeklyPlan.addTitle')}
        </h2>

        <form onSubmit={(event) => void handleAddPlanItem(event)} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="weekly-plan-label"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t('weeklyPlan.labelField')}
            </label>
            <input
              id="weekly-plan-label"
              type="text"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder={t('weeklyPlan.labelPlaceholder')}
              className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="weekly-plan-minutes"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t('weeklyPlan.minutesField')}
            </label>
            <input
              id="weekly-plan-minutes"
              type="number"
              min={0}
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="weekly-plan-resource"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t('weeklyPlan.resourceField')}
            </label>
            <select
              id="weekly-plan-resource"
              value={selectedResourceId}
              onChange={(event) => setSelectedResourceId(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="">{t('weeklyPlan.noResourceOption')}</option>
              {(overview?.availableResources ?? []).map((resource) => (
                <option key={resource.id} value={resource.id}>
                  {resolveLocalizedText(resource.title, i18n.language)}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)]"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{t('weeklyPlan.addButton')}</span>
            </button>
          </div>
        </form>
      </Card>

      {isLoading && !overview ? <LoadingSkeleton label={t('status.loading')} /> : null}

      {overview && overview.items.length === 0 ? (
        <HonestStateCard
          icon={CalendarClock}
          badge={weekIso}
          title={t('weeklyPlan.emptyTitle')}
          description={t('weeklyPlan.emptyDescription')}
          variant="local"
        />
      ) : null}

      {overview && overview.items.length > 0 ? (
        <ul className="space-y-3">
          {overview.items.map((item) => {
            const linkedResource = item.resourceId
              ? resourceById.get(item.resourceId) ?? null
              : null;

            return (
              <li key={item.id}>
                <Card className="space-y-3 text-start">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="break-words text-sm font-semibold text-[var(--text-primary)]">
                        {item.label}
                      </h3>
                      <p className="text-xs tabular-nums text-[var(--text-muted)]">
                        {item.plannedMinutes} min
                        {linkedResource
                          ? ` · ${resolveLocalizedText(linkedResource.title, i18n.language)}`
                          : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label={t('weeklyPlan.deleteItem')}
                      onClick={() => void handleDeleteItem(item.id)}
                      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger-text)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden={true} />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { status: 'PLANNED', labelKey: 'weeklyPlan.statusPlanned' },
                        { status: 'DONE', labelKey: 'weeklyPlan.statusDone' },
                        { status: 'SKIPPED', labelKey: 'weeklyPlan.statusSkipped' },
                      ] as const
                    ).map((option) => {
                      const isActive = item.status === option.status;
                      return (
                        <button
                          key={option.status}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => void handleStatusChange(item.id, option.status)}
                          className={`min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                            isActive
                              ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {t(option.labelKey)}
                        </button>
                      );
                    })}

                    {linkedResource ? (
                      <button
                        type="button"
                        onClick={() =>
                          openResource(linkedResource.id, { returnTo: 'weekly-plan' })
                        }
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-on-primary)]"
                      >
                        <span>{t('weeklyPlan.openLinkedResource')}</span>
                        <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden={true} />
                      </button>
                    ) : null}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : null}

      <NonClinicalNotice compact={true} />
    </div>
  );
}
