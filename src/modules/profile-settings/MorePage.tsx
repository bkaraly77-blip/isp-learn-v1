import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Download,
  FilePenLine,
  HelpCircle,
  Languages,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  PlusSquare,
  RefreshCw,
  Scale,
  Search,
  Share,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sun,
  WifiOff,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useAuth } from '../../app/auth-context';
import { usePwaStatus } from '../../app/pwa-context';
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
import { useToast } from '../../shared/ui/toast-context';
import { formatUiError, type FormattedUiError } from '../../shared/utils/error-display';
import { useUserGuide } from '../help-onboarding/guide-context';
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
  const {
    isStandalone,
    canPromptInstall,
    isIosSafari,
    isCheckingUpdate,
    promptInstall,
    checkForUpdate,
  } = usePwaStatus();
  const { openGuide } = useUserGuide();
  const { showToast } = useToast();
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
  const showPwaInstallHelper = !isStandalone && (canPromptInstall || isIosSafari);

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

  async function handleInstallClick() {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      showToast({ message: t('pwa.installSuccessToast'), variant: 'success' });
    }
  }

  async function handleCheckForUpdates() {
    const result = await checkForUpdate({ force: true });
    if (result === 'up-to-date' || result === 'unsupported') {
      showToast({ message: t('pwa.upToDateToast'), variant: 'info' });
    } else if (result === 'offline') {
      showToast({ message: t('pwa.checkOfflineToast'), variant: 'notice' });
    } else if (result === 'error') {
      showToast({ message: t('pwa.checkErrorToast'), variant: 'error' });
    }
  }

  async function handleSharePlatform() {
    const shareUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://isp-learn.app';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t('app.name'),
          text: t('more.sharePlatformText'),
          url: shareUrl,
        });
        return;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    let copied = false;
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } else if (typeof document !== 'undefined') {
        const helper = document.createElement('textarea');
        helper.value = shareUrl;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        copied = document.execCommand('copy');
        document.body.removeChild(helper);
      }
    } catch {
      copied = false;
    }

    if (copied) {
      showToast({ message: t('more.shareLinkCopiedToast'), variant: 'success' });
    } else {
      showToast({ message: t('more.shareErrorToast'), variant: 'error' });
    }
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

      {/* 1. Compte connecté (optionnel) + Raccourcis Gouvernance immédiats */}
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
          <div className="space-y-3 text-start">
            {!isOnline ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-3 text-start text-sm text-[var(--notice-text)]"
              >
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
                <p>{t('auth.offlineWarning')}</p>
              </div>
            ) : null}

            <form onSubmit={(event) => void handleSignInSubmit(event)} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="auth-email-input"
                    className="block text-start text-xs font-medium text-[var(--text-primary)] sm:text-sm"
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

                <div className="space-y-1">
                  <label
                    htmlFor="auth-password-input"
                    className="block text-start text-xs font-medium text-[var(--text-primary)] sm:text-sm"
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

            {showEditorialEntry || showAdminEntry ? (
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('more.governanceSection')}
                </p>

                {showEditorialEntry ? (
                  <button
                    type="button"
                    onClick={() => navigate('editorial')}
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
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
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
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
              </div>
            ) : null}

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

      {/* 2. Synchronisation Outbox */}
      <SyncStatusSection />

      {/* 3. Utilitaires rapides : Guide d'utilisation & Installation PWA */}
      <Card className="space-y-3 text-start">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {t('more.quickUtilitiesSection')}
        </h2>

        <button
          type="button"
          onClick={openGuide}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <HelpCircle className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.guideCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.guideCardDescription')}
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
          onClick={() => void handleSharePlatform()}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <Share2 className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.shareCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.shareCardDescription')}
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
          disabled={isCheckingUpdate}
          onClick={() => void handleCheckForUpdates()}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <RefreshCw
                className={`h-5 w-5 ${isCheckingUpdate ? 'animate-spin' : ''}`}
                aria-hidden={true}
              />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('pwa.checkUpdatesTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {isCheckingUpdate
                  ? t('pwa.checkingUpdatesAction')
                  : t('pwa.checkUpdatesDescription')}
              </span>
            </span>
          </span>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-[var(--text-muted)] rtl:rotate-180"
            aria-hidden={true}
          />
        </button>

        {showPwaInstallHelper ? (
          <div className="space-y-3 rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)]/50 p-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--brand-text)]">
                <Smartphone className="h-5 w-5" aria-hidden={true} />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t('pwa.installTitle')}
                </h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {canPromptInstall
                    ? t('pwa.installAndroidDescription')
                    : t('pwa.installIosDescription')}
                </p>
              </div>
            </div>

            {canPromptInstall ? (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{t('pwa.installAction')}</span>
              </button>
            ) : (
              <ol className="space-y-2 text-xs text-[var(--text-primary)]">
                <li className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2.5">
                  <Share className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                  <span>1. {t('pwa.installIosStep1')}</span>
                </li>
                <li className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2.5">
                  <PlusSquare
                    className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                    aria-hidden={true}
                  />
                  <span>2. {t('pwa.installIosStep2')}</span>
                </li>
              </ol>
            )}
          </div>
        ) : null}
      </Card>

      {/* 4. Suivi local (Bibliothèque en premier) */}
      <Card className="space-y-3">
        <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
          {t('more.localTrackingSection')}
        </h2>

        <button
          type="button"
          onClick={() => navigate('library')}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <BookOpen className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.libraryCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.libraryCardDescription')}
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

      {/* 5. Langue de l'interface & Apparence (raccourcis permanents déjà dans l'en-tête) */}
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

      {/* 6. Cadre éthique & réglementaire */}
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
