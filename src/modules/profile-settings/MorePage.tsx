import { ArrowRight, Bot, Languages, Monitor, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useRouter } from '../../app/router-context';
import { useTheme, type ThemeMode } from '../../app/theme-context';
import { changeAppLanguage, type SupportedLanguage } from '../../core/i18n';
import { Card } from '../../shared/ui/Card';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';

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

  const currentLang: SupportedLanguage = i18n.language === 'ar' ? 'ar' : 'fr';

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('more.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">{t('more.intro')}</p>
      </div>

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
                onClick={() => void changeAppLanguage(option.value)}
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

        <div role="group" aria-label={t('theme.label')} className="grid gap-3 sm:grid-cols-3">
          {THEME_OPTIONS.map(({ value, labelKey, icon: Icon }) => {
            const isSelected = theme === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setTheme(value)}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
                  isSelected
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{t(labelKey)}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-start text-base font-semibold text-[var(--text-primary)]">
          {t('more.toolsSection')}
        </h2>

        <button
          type="button"
          onClick={() => navigate('ai-assistant')}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-start hover:border-[var(--brand-primary)]"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <Bot className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                {t('more.aiCardTitle')}
              </span>
              <span className="block text-xs text-[var(--text-muted)]">
                {t('more.aiCardDescription')}
              </span>
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-2">
            <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-card)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
              {t('status.connectedOnlyBadge')}
            </span>
            <ArrowRight
              className="h-4 w-4 text-[var(--text-muted)] rtl:rotate-180"
              aria-hidden={true}
            />
          </span>
        </button>
      </Card>

      <NonClinicalNotice />
    </div>
  );
}
