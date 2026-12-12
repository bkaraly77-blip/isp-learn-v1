import {
  ArrowLeft,
  BookOpen,
  Compass,
  FolderHeart,
  GraduationCap,
  Home,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Stethoscope,
  WifiOff,
} from 'lucide-react';
import { useState, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter, type PrimaryNavId } from '../../app/router-context';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { PwaUpdatePrompt } from './PwaUpdatePrompt';

interface NavDestination {
  id: PrimaryNavId;
  labelKey:
    | 'nav.home'
    | 'nav.catalog'
    | 'nav.library'
    | 'nav.scientificWatch'
    | 'nav.more';
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const PRIMARY_DESTINATIONS: readonly NavDestination[] = [
  { id: 'home', labelKey: 'nav.home', icon: Home },
  { id: 'catalog', labelKey: 'nav.catalog', icon: GraduationCap },
  { id: 'library', labelKey: 'nav.library', icon: BookOpen },
  { id: 'scientific-watch', labelKey: 'nav.scientificWatch', icon: Compass },
  { id: 'more', labelKey: 'nav.more', icon: Menu },
];

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { t, i18n } = useTranslation();
  const { route, activeNav, getHref, navigate, returnFromReader } = useRouter();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const isOnline = useOnlineStatus();

  const handleNavClick = (event: MouseEvent<HTMLAnchorElement>, id: PrimaryNavId) => {
    event.preventDefault();
    navigate(id);
  };

  const currentLang = i18n.language === 'ar' ? 'AR' : 'FR';
  const isDedicatedReader = route === 'content-reader';

  if (isDedicatedReader) {
    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--brand-on-primary)] focus:shadow-lg"
        >
          {t('a11y.skipToContent')}
        </a>

        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-4 backdrop-blur-sm md:px-8">
          <button
            type="button"
            onClick={returnFromReader}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
            <span>{t('reader.exitReader')}</span>
          </button>

          <div className="flex items-center gap-2">
            {!isOnline ? (
              <span
                role="status"
                aria-live="polite"
                title={t('pwa.offlineHint')}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[var(--notice-border)] bg-[var(--notice-bg)] px-2.5 text-xs font-semibold text-[var(--notice-text)]"
              >
                <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span>{t('pwa.offlineBadge')}</span>
              </span>
            ) : null}
            <span className="inline-flex min-h-8 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-xs font-semibold text-[var(--text-secondary)]">
              {t('app.milestoneBadge')}
            </span>
            <span className="inline-flex min-h-8 items-center rounded-full bg-[var(--brand-soft)] px-2.5 text-xs font-bold text-[var(--brand-text)]">
              {currentLang}
            </span>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-3xl px-4 py-6 pb-12 focus:outline-none md:px-8 md:py-8"
        >
          {children}
        </main>
        <PwaUpdatePrompt isDedicatedReader={true} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] md:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--brand-on-primary)] focus:shadow-lg"
      >
        {t('a11y.skipToContent')}
      </a>

      <aside
        className={`hidden shrink-0 flex-col border-e border-[var(--border-subtle)] bg-[var(--surface-card)] transition-all md:flex ${
          isSidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3">
          {!isSidebarCollapsed ? (
            <div className="flex min-w-0 items-center gap-2.5 px-1">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
                <Stethoscope className="h-5 w-5" aria-hidden={true} />
              </span>
              <div className="min-w-0 text-start">
                <span className="block truncate text-sm font-bold text-[var(--text-primary)]">
                  {t('app.name')}
                </span>
                <span className="block truncate text-xs text-[var(--text-muted)]">
                  {t('app.milestoneBadge')}
                </span>
              </div>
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

        <nav aria-label={t('a11y.navSidebar')} className="flex-1 space-y-1.5 p-3">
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
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  isSidebarCollapsed ? 'justify-center' : ''
                } ${
                  isActive
                    ? 'bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden={true} />
                {!isSidebarCollapsed ? <span className="truncate text-start">{label}</span> : null}
              </a>
            );
          })}
        </nav>

        {!isSidebarCollapsed ? (
          <div className="border-t border-[var(--border-subtle)] p-3 text-start">
            <div className="flex items-center gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]">
              <FolderHeart className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
              <span className="truncate">{t('app.subtitle')}</span>
            </div>
          </div>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-4 backdrop-blur-sm md:px-8">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] md:hidden">
              <Stethoscope className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="text-start">
              <span className="block text-sm font-bold text-[var(--text-primary)] md:hidden">
                {t('app.name')}
              </span>
              <span className="hidden text-sm font-medium text-[var(--text-secondary)] md:block">
                {t('app.subtitle')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isOnline ? (
              <span
                role="status"
                aria-live="polite"
                title={t('pwa.offlineHint')}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[var(--notice-border)] bg-[var(--notice-bg)] px-2.5 text-xs font-semibold text-[var(--notice-text)]"
              >
                <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span>{t('pwa.offlineBadge')}</span>
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => navigate('search')}
              aria-label={t('a11y.openSearch')}
              aria-current={route === 'search' ? 'page' : undefined}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                route === 'search'
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
              }`}
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span className="hidden sm:inline">{t('search.shortAction')}</span>
            </button>
            <span className="inline-flex min-h-8 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-xs font-semibold text-[var(--text-secondary)]">
              {t('app.milestoneBadge')}
            </span>
            <span className="inline-flex min-h-8 items-center rounded-full bg-[var(--brand-soft)] px-2.5 text-xs font-bold text-[var(--brand-text)]">
              {currentLang}
            </span>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] focus:outline-none md:px-8 md:py-8 md:pb-10"
        >
          {children}
        </main>
      </div>

      <nav
        aria-label={t('a11y.navBottom')}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
      >
        {PRIMARY_DESTINATIONS.map(({ id, labelKey, icon: Icon }) => {
          const isActive = activeNav === id;
          const label = t(labelKey);
          return (
            <a
              key={id}
              href={getHref(id)}
              onClick={(event) => handleNavClick(event, id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-14 min-w-11 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium ${
                isActive
                  ? 'font-semibold text-[var(--brand-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden={true} />
              <span className="max-w-full truncate">{label}</span>
            </a>
          );
        })}
      </nav>
      <PwaUpdatePrompt />
    </div>
  );
}
