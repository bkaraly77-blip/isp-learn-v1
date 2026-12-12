import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarClock,
  ClipboardCheck,
  FilePenLine,
  Languages,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  Sun,
  WifiOff,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useAuth } from '../../app/auth-context';
import { useRouter } from '../../app/router-context';
import { useTheme, type ThemeMode } from '../../app/theme-context';
import {
  canAccessAdminConsole,
  canAccessEditorialWorkspace,
} from '../../core/application';
import { changeAppLanguage, type SupportedLanguage } from '../../core/i18n';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { SyncStatusSection } from '../sync/SyncStatusSection';

const THEME_OPTIONS: readonly {
  value: ThemeMode;
  labelKey: 'theme.light' | 'theme.dark' | 'theme.system';
  icon: typeof Sun;
}[] = [
  { value: 'light', labelKey: 'theme.light', icon: Sun },
  { value: 'dark', labelKey: 'theme.dark', icon: Moon },
  { value: 'system', labelKey: 'theme.system', icon: Monitor },
];

const LANGUAGE_OPTIONS: readonly {
  value: SupportedLanguage;
  labelKey: 'language.fr' | 'language.ar';
  descKey: 'language.frDesc' | 'language.arDesc';
}[] = [
  { value: 'fr', labelKey: 'language.fr', descKey: 'language.frDesc' },
  { value: 'ar', labelKey: 'language.ar', descKey: 'language.arDesc' },
];

export function MorePage() {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const { navigate } = useRouter();
  const { service } = useAppServices();
  const { status: authStatus, session, isSubmitting, signIn, signOut } = useAuth();
  const isOnline = useOnlineStatus();
  const [preferenceError, setPreferenceError] = useState<FormattedUiError | null>(null);
  const [authError, setAuthError] = useState<FormattedUiError | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  const currentLang: SupportedLanguage = i18n.language === 'ar' ? 'ar' : 'fr';
  const showEditorialEntry =
    authStatus === 'AUTHENTICATED' &&
    session !== null &&
    canAccessEditorialWorkspace(session.user.roles);
  const showAdminEntry =
    authStatus === 'AUTHENTICATED' &&
    session !== null &&
    canAccessAdminConsole(session.user.roles);

  async function handleSignInSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError(null);
    try {
      await signIn({ email: emailInput, password: passwordInput });
      setPasswordInput('');
    } catch (err: unknown) {
      setAuthError(formatUiError(err, t('auth.genericAuthError')));
    }
  }

  async function handleSignOut() {
    setAuthError(null);
    try {
      await signOut();
    } catch (err: unknown) {
      setAuthError(formatUiError(err, t('auth.genericAuthError')));
    }
  }

  async function handleLanguageSelect(language: SupportedLanguage) {
    setPreferenceError(null);
    await changeAppLanguage(language);
    try {
      await service.updatePreferences({ language });
    } catch (err: unknown) {
      setPreferenceError(formatUiError(err, t('errors.genericWrite')));
    }
  }

  function handleThemeSelect(nextTheme: ThemeMode) {
    setPreferenceError(null);
    setTheme(nextTheme);
    void service.updatePreferences({ theme: nextTheme }).catch((err: unknown) => {
      setPreferenceError(formatUiError(err, t('errors.genericWrite')));
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('more.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">{t('more.intro')}</p>
      </div>

      {preferenceError ? (
        <StatusAlert
          variant="error"
          message={preferenceError.message}
          details={preferenceError.details}
        />
      ) : null}

      <Card className="space-y-4">
        <div className="flex items-center gap-2.5 text-start">
          <Languages className="h-5 w-5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('more.languageSection')}
          </h2>
        </div>

        <div role="group" aria-label={t('language.label')} className="grid gap-3 sm:grid-cols-2">
          {LANGUAGE_OPTIONS.map((option) => {
            const isSelected = currentLang === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => void handleLanguageSelect(option.value)}
                className={`flex min-h-14 flex-col items-start justify-center rounded-xl border px-4 py-3 text-start transition-colors ${
                  isSelected
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="text-sm font-semibold">{t(option.labelKey)}</span>
                <span className="text-xs text-[var(--text-muted)]">{t(option.descKey)}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
          {t('more.themeSection')}
        </h2>

        <div role="group" aria-label={t('theme.label')} className="grid grid-cols-3 gap-2 sm:gap-3">
          {THEME_OPTIONS.map(({ value, labelKey, icon: Icon }) => {
            const isSelected = theme === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleThemeSelect(value)}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-medium transition-colors sm:gap-2 sm:px-4 sm:text-sm ${
                  isSelected
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span className="truncate">{t(labelKey)}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
          {t('more.localTrackingSection')}
        </h2>

        <button
          type="button"
          onClick={() => navigate('progress')}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <BarChart3 className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.progressCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.progressCardDescription')}
              </span>
            </span>
          </span>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
            aria-hidden={true}
          />
        </button>

        <button
          type="button"
          onClick={() => navigate('weekly-plan')}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <CalendarClock className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.weeklyPlanCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.weeklyPlanCardDescription')}
              </span>
            </span>
          </span>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
            aria-hidden={true}
          />
        </button>

        <button
          type="button"
          onClick={() => navigate('assessments')}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <ClipboardCheck className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.assessmentsCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.assessmentsCardDescription')}
              </span>
            </span>
          </span>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
            aria-hidden={true}
          />
        </button>

        <button
          type="button"
          onClick={() => navigate('search')}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <Search className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.searchCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.searchCardDescription')}
              </span>
            </span>
          </span>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
            aria-hidden={true}
          />
        </button>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
          {t('more.toolsSection')}
        </h2>

        <button
          type="button"
          onClick={() => navigate('ai-assistant')}
          className="flex min-h-14 w-full flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)] sm:flex-row sm:items-center sm:justify-between sm:gap-3"
        >
          <span className="flex min-w-0 flex-1 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <Bot className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.aiCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.aiCardDescription')}
              </span>
            </span>
          </span>

          <span className="flex shrink-0 items-center justify-between gap-2 ps-[3.25rem] sm:justify-end sm:ps-0">
            <Badge variant="neutral">{t('status.connectedOnlyBadge')}</Badge>
            <ArrowRight
              className="h-4 w-4 text-[var(--text-muted)] rtl:rotate-180"
              aria-hidden={true}
            />
          </span>
        </button>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 text-start">
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              className="h-5 w-5 shrink-0 text-[var(--brand-text)]"
              aria-hidden={true}
            />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('auth.sectionTitle')}
            </h2>
          </div>

          <Badge
            variant={authStatus === 'AUTHENTICATED' ? 'success' : 'neutral'}
            className="min-h-7 rounded-xl sm:rounded-full"
          >
            {authStatus === 'AUTHENTICATED'
              ? t('auth.connectedBadge')
              : authStatus === 'UNCONFIGURED'
                ? t('auth.unconfiguredBadge')
                : t('auth.localWithoutAccountBadge')}
          </Badge>
        </div>

        <p className="text-start text-sm leading-relaxed text-[var(--text-secondary)]">
          {t('auth.sectionDescription')}
        </p>

        {authError ? (
          <StatusAlert
            variant="error"
            message={authError.message}
            details={authError.details}
          />
        ) : null}

        {authStatus === 'UNCONFIGURED' ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start">
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('auth.unconfiguredDescription')}
            </p>
          </div>
        ) : null}

        {authStatus === 'LOADING' ? (
          <p role="status" aria-live="polite" className="text-start text-sm text-[var(--text-muted)]">
            {t('auth.loadingStatus')}
          </p>
        ) : null}

        {authStatus === 'LOCAL_ONLY' ? (
          <div className="space-y-4 text-start">
            {!isOnline ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-3.5 text-start text-sm text-[var(--notice-text)]"
              >
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
                <p>{t('auth.offlineWarning')}</p>
              </div>
            ) : null}

            <form onSubmit={(event) => void handleSignInSubmit(event)} className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email-input"
                  className="block text-start text-sm font-medium text-[var(--text-primary)]"
                >
                  {t('auth.emailLabel')}
                </label>
                <input
                  id="auth-email-input"
                  type="email"
                  autoComplete="email"
                  value={emailInput}
                  onChange={(event) => setEmailInput(event.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  disabled={!isOnline || isSubmitting}
                  className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-start text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password-input"
                  className="block text-start text-sm font-medium text-[var(--text-primary)]"
                >
                  {t('auth.passwordLabel')}
                </label>
                <input
                  id="auth-password-input"
                  type="password"
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(event) => setPasswordInput(event.target.value)}
                  placeholder={t('auth.passwordPlaceholder')}
                  disabled={!isOnline || isSubmitting}
                  className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-start text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              <button
                type="submit"
                disabled={!isOnline || isSubmitting}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-on-primary)] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LogIn className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{isSubmitting ? t('auth.signingInButton') : t('auth.signInButton')}</span>
              </button>
            </form>
          </div>
        ) : null}

        {authStatus === 'AUTHENTICATED' && session ? (
          <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-start">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {t('auth.signedInAsLabel')}
              </p>
              <p className="text-base font-semibold text-[var(--text-primary)]">
                {session.user.displayName}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--text-muted)]">{t('auth.rolesLabel')}</p>
              <ul className="flex flex-wrap gap-2">
                {session.user.roles.map((role) => (
                  <li key={role}>
                    <Badge variant="brand" className="min-h-7">
                      {t(`auth.roles.${role}`)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {t('auth.syncNotice')}
            </p>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogOut className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
              <span>{isSubmitting ? t('auth.signingOutButton') : t('auth.signOutButton')}</span>
            </button>
          </div>
        ) : null}
      </Card>

      <SyncStatusSection />

      {showEditorialEntry || showAdminEntry ? (
        <Card className="space-y-4">
          <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
            {t('more.governanceSection')}
          </h2>

          {showEditorialEntry ? (
            <button
              type="button"
              onClick={() => navigate('editorial')}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
                  <FilePenLine className="h-5 w-5" aria-hidden={true} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[var(--text-primary)]">
                    {t('more.editorialCardTitle')}
                  </span>
                  <span className="block text-xs text-[var(--text-muted)]">
                    {t('more.editorialCardDescription')}
                  </span>
                </span>
              </span>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
                aria-hidden={true}
              />
            </button>
          ) : null}

          {showAdminEntry ? (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
                  <Shield className="h-5 w-5" aria-hidden={true} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[var(--text-primary)]">
                    {t('more.adminCardTitle')}
                  </span>
                  <span className="block text-xs text-[var(--text-muted)]">
                    {t('more.adminCardDescription')}
                  </span>
                </span>
              </span>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
                aria-hidden={true}
              />
            </button>
          ) : null}
        </Card>
      ) : null}

      <Card className="space-y-4 text-start">
        <section aria-labelledby="more-legal-ethics-title" className="space-y-3">
          <div className="flex items-center gap-2.5">
            <Scale className="h-5 w-5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
            <h2
              id="more-legal-ethics-title"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              {t('more.legalEthicsTitle')}
            </h2>
          </div>

          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {t('more.legalEthicsSubtitle')}
          </p>

          <ul className="space-y-2.5">
            <li className="space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t('more.legalDataProtectionTitle')}
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t('more.legalDataProtectionBody')}
              </p>
            </li>
            <li className="space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t('more.legalNursingFrameworkTitle')}
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t('more.legalNursingFrameworkBody')}
              </p>
            </li>
            <li className="space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t('more.legalHumanOversightTitle')}
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t('more.legalHumanOversightBody')}
              </p>
            </li>
          </ul>
        </section>
      </Card>

      <NonClinicalNotice />
    </div>
  );
}
