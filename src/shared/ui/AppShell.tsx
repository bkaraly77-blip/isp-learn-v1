import {
  ArrowLeft,
  Bot,
  Compass,
  FolderHeart,
  GraduationCap,
  HelpCircle,
  Home,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Stethoscope,
  Sun,
} from 'lucide-react';
import { useCallback, useMemo, useState, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useRouter, type PrimaryNavId } from '../../app/router-context';
import { useTheme } from '../../app/theme-context';
import { changeAppLanguage, type SupportedLanguage } from '../../core/i18n';
import { UserGuideModal } from '../../modules/help-onboarding/UserGuideModal';
import { UserGuideContext } from '../../modules/help-onboarding/guide-context';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { PwaUpdatePrompt } from './PwaUpdatePrompt';

interface NavDestination {
  id: PrimaryNavId;
  labelKey:
    | 'nav.home'
    | 'nav.catalog'
    | 'nav.aiAssistant'
    | 'nav.scientificWatch'
    | 'nav.more';
  mobileLabelKey?: 'nav.aiAssistantShort' | 'nav.scientificWatchShort';
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const PRIMARY_DESTINATIONS: readonly NavDestination[] = [
  { id: 'home', labelKey: 'nav.home', icon: Home },
  { id: 'catalog', labelKey: 'nav.catalog', icon: GraduationCap },
  {
    id: 'ai-assistant',
    labelKey: 'nav.aiAssistant',
    mobileLabelKey: 'nav.aiAssistantShort',
    icon: Bot,
  },
  {
    id: 'scientific-watch',
    labelKey: 'nav.scientificWatch',
    mobileLabelKey: 'nav.scientificWatchShort',
    icon: Compass,
  },
  { id: 'more', labelKey: 'nav.more', icon: Menu },
];

interface HeaderUtilityControlsProps {
  showSearch?: boolean;
}

function HeaderUtilityControls({ showSearch = true }: HeaderUtilityControlsProps) {
  const { t, i18n } = useTranslation();
  const { route, navigate } = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { service } = useAppServices();
  const isOnline = useOnlineStatus();

  const currentLang: SupportedLanguage = i18n.language === 'ar' ? 'ar' : 'fr';
  const nextLang: SupportedLanguage = currentLang === 'ar' ? 'fr' : 'ar';
  const langToggleLabel =
    currentLang === 'fr' ? t('a11y.toggleLanguageToAr') : t('a11y.toggleLanguageToFr');

  const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
  const themeToggleLabel =
    resolvedTheme === 'dark' ? t('a11y.switchToLightTheme') : t('a11y.switchToDarkTheme');

  function handleLanguageToggle() {
    void changeAppLanguage(nextLang);
    void service.updatePreferences({ language: nextLang }).catch(() => {});
  }

  function handleThemeToggle() {
    setTheme(nextTheme);
    void service.updatePreferences({ theme: nextTheme }).catch(() => {});
  }

  return (
    <div className="flex shrink-0 items-center gap-1 sm:gap-2">
      <span
        aria-live="polite"
        title={isOnline ? t('pwa.onlineHint') : t('pwa.offlineHint')}
        className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-2 text-[11px] font-medium whitespace-nowrap sm:gap-1.5 sm:px-2.5 sm:text-xs ${
          isOnline
            ? 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
            : 'border-[var(--notice-border)] bg-[var(--notice-bg)] font-semibold text-[var(--notice-text)]'
        }`}
      >
        <span
          aria-hidden={true}
          className={`h-1.5 w-1.5 shrink-0 rounded-full sm:h-2 sm:w-2 ${
            isOnline ? 'bg-[var(--success-border)]' : 'bg-[var(--notice-border)]'
          }`}
        />
        {isOnline ? (
          <span>{t('pwa.onlineBadge')}</span>
        ) : (
          <>
            <span aria-hidden={true} className="sm:hidden">
              {t('pwa.offlineShortBadge')}
            </span>
            <span className="sr-only sm:not-sr-only">{t('pwa.offlineBadge')}</span>
          </>
        )}
      </span>

      {showSearch ? (
        <button
          type="button"
          onClick={() => navigate('search')}
          aria-label={t('a11y.openSearch')}
          aria-current={route === 'search' ? 'page' : undefined}
          className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors sm:px-3 ${
            route === 'search'
              ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
              : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
          }`}
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span className="hidden sm:inline">{t('search.shortAction')}</span>
        </button>
      ) : null}

      <button
        type="button"
        onClick={handleLanguageToggle}
        aria-label={langToggleLabel}
        title={langToggleLabel}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] px-2.5 text-xs font-bold text-[var(--brand-text)] transition-colors hover:border-[var(--brand-primary)]"
      >
        {currentLang.toUpperCase()}
      </button>

      <button
        type="button"
        onClick={handleThemeToggle}
        aria-label={themeToggleLabel}
        title={themeToggleLabel}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
      >
        {resolvedTheme === 'dark' ? (
          <Sun className="h-4 w-4 shrink-0" aria-hidden={true} />
        ) : (
          <Moon className="h-4 w-4 shrink-0" aria-hidden={true} />
        )}
      </button>
    </div>
  );
}

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { t } = useTranslation();
  const { route, activeNav, getHref, navigate, returnFromReader } = useRouter();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const openGuide = useCallback(() => {
    setIsGuideOpen(true);
  }, []);

  const closeGuide = useCallback(() => {
    setIsGuideOpen(false);
  }, []);

  const guideContextValue = useMemo(
    () => ({ isGuideOpen, openGuide, closeGuide }),
    [isGuideOpen, openGuide, closeGuide],
  );

  const handleNavClick = (event: MouseEvent<HTMLAnchorElement>, id: PrimaryNavId) => {
    event.preventDefault();
    navigate(id);
  };

  const isDedicatedReader = route === 'content-reader';

  if (isDedicatedReader) {
    return (
      <UserGuideContext.Provider value={guideContextValue}>
        <div className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--text-primary)]">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--brand-on-primary)] focus:shadow-lg print:hidden"
          >
            {t('a11y.skipToContent')}
          </a>

          <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:px-4 md:px-8 print:hidden">
            <button
              type="button"
              onClick={returnFromReader}
              className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] sm:px-3.5"
            >
              <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
              <span aria-hidden={true} className="sm:hidden">
                {t('reader.exitReaderShort')}
              </span>
              <span className="sr-only truncate sm:not-sr-only">{t('reader.exitReader')}</span>
            </button>

            <HeaderUtilityControls showSearch={false} />
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-3xl px-4 py-6 pb-[calc(3rem+env(safe-area-inset-bottom))] focus:outline-none md:px-8 md:py-8 print:max-w-none print:p-0"
          >
            {children}
          </main>
          <PwaUpdatePrompt isDedicatedReader={true} />
          <UserGuideModal />
        </div>
      </UserGuideContext.Provider>
    );
  }

  return (
    <UserGuideContext.Provider value={guideContextValue}>
      <div className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--text-primary)] md:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--brand-on-primary)] focus:shadow-lg print:hidden"
      >
        {t('a11y.skipToContent')}
      </a>

      <aside
        className={`hidden shrink-0 flex-col border-e border-[var(--border-subtle)] bg-[var(--surface-card)] transition-all md:sticky md:top-0 md:flex md:h-screen print:hidden ${
          isSidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3">
          {!isSidebarCollapsed ? (
            <div className="flex min-w-0 items-center gap-2.5 px-1">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
                <Stethoscope className="h-5 w-5" aria-hidden={true} />
              </span>
              <span className="block truncate text-sm font-bold text-[var(--text-primary)]">
                {t('app.name')}
              </span>
            </div>
          ) : (
            <span className="mx-auto inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
              <Stethoscope className="h-5 w-5" aria-hidden={true} />
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((prev) => !prev)}
            aria-expanded={!isSidebarCollapsed}
            aria-label={
              isSidebarCollapsed ? t('a11y.expandSidebar') : t('a11y.collapseSidebar')
            }
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="h-5 w-5 rtl:rotate-180" aria-hidden={true} />
            ) : (
              <PanelLeftClose className="h-5 w-5 rtl:rotate-180" aria-hidden={true} />
            )}
          </button>
        </div>

        <nav aria-label={t('a11y.navSidebar')} className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {PRIMARY_DESTINATIONS.map(({ id, labelKey, icon: Icon }) => {
            const isActive = activeNav === id;
            const label = t(labelKey);
            return (
              <a
                key={id}
                href={getHref(id)}
                onClick={(event) => handleNavClick(event, id)}
                aria-current={isActive ? 'page' : undefined}
                title={isSidebarCollapsed ? label : undefined}
                className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  isSidebarCollapsed ? 'justify-center' : ''
                } ${
                  isActive
                    ? 'bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isActive ? (
                  <span
                    aria-hidden={true}
                    className="absolute start-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-e-full bg-[var(--brand-primary)]"
                  />
                ) : null}
                <Icon className="h-5 w-5 shrink-0" aria-hidden={true} />
                {!isSidebarCollapsed ? <span className="truncate text-start">{label}</span> : null}
              </a>
            );
          })}
        </nav>

        <div className="shrink-0 space-y-2 border-t border-[var(--border-subtle)] p-3 text-start">
          <button
            type="button"
            onClick={openGuide}
            aria-label={t('guide.openGuideSidebarLabel')}
            title={isSidebarCollapsed ? t('guide.openGuideSidebarLabel') : undefined}
            className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] ${
              isSidebarCollapsed ? 'justify-center px-0' : ''
            }`}
          >
            <HelpCircle className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
            {!isSidebarCollapsed ? (
              <span className="truncate">{t('guide.openGuideSidebarLabel')}</span>
            ) : null}
          </button>

          {!isSidebarCollapsed ? (
            <div className="flex items-center gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]">
              <FolderHeart className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span className="truncate">{t('app.subtitle')}</span>
            </div>
          ) : null}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-sm sm:gap-2 sm:px-4 md:px-8 print:hidden">
          <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-2.5 md:shrink">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] sm:h-9 sm:w-9 md:hidden">
              <Stethoscope className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden={true} />
            </span>
            <div className="min-w-0 text-start">
              <span className="block whitespace-nowrap text-sm font-bold text-[var(--text-primary)] md:hidden">
                {t('app.name')}
              </span>
              <span className="hidden truncate text-sm font-medium text-[var(--text-secondary)] md:block">
                {t('app.subtitle')}
              </span>
            </div>
          </div>

          <HeaderUtilityControls showSearch={true} />
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className={`mx-auto w-full flex-1 px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] focus:outline-none md:px-8 md:py-8 md:pb-10 print:max-w-none print:p-0 ${
            route === 'editorial' ? 'max-w-6xl' : 'max-w-4xl'
          }`}
        >
          {children}
        </main>
      </div>

      <nav
        aria-label={t('a11y.navBottom')}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden print:hidden"
      >
        {PRIMARY_DESTINATIONS.map(({ id, labelKey, mobileLabelKey, icon: Icon }) => {
          const isActive = activeNav === id;
          const fullLabel = t(labelKey);
          const visibleLabel = mobileLabelKey ? t(mobileLabelKey) : fullLabel;
          return (
            <a
              key={id}
              href={getHref(id)}
              onClick={(event) => handleNavClick(event, id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={mobileLabelKey ? fullLabel : undefined}
              className={`relative flex min-h-14 min-w-11 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[10.5px] font-medium transition-colors sm:text-xs ${
                isActive
                  ? 'font-semibold text-[var(--brand-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isActive ? (
                <span
                  aria-hidden={true}
                  className="absolute inset-x-4 top-0 h-0.5 rounded-b-full bg-[var(--brand-primary)]"
                />
              ) : null}
              <span
                className={`inline-flex items-center justify-center rounded-full px-3 py-0.5 transition-colors ${
                  isActive ? 'bg-[var(--brand-soft)]' : ''
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden={true} />
              </span>
              <span className="max-w-full truncate">{visibleLabel}</span>
            </a>
          );
        })}
      </nav>
      <PwaUpdatePrompt />
      <UserGuideModal />
    </div>
    </UserGuideContext.Provider>
  );
}
