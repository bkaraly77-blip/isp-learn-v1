import {
  Bot,
  ClipboardCheck,
  Compass,
  GraduationCap,
  HelpCircle,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { useUserGuide } from './guide-context';

const GUIDE_SECTIONS = [
  {
    id: 'formations',
    icon: GraduationCap,
    titleKey: 'guide.formationsTitle',
    bodyKey: 'guide.formationsBody',
  },
  {
    id: 'assessments',
    icon: ClipboardCheck,
    titleKey: 'guide.assessmentsTitle',
    bodyKey: 'guide.assessmentsBody',
  },
  {
    id: 'watch',
    icon: Compass,
    titleKey: 'guide.watchTitle',
    bodyKey: 'guide.watchBody',
  },
  {
    id: 'ai-legal',
    icon: Bot,
    titleKey: 'guide.aiLegalTitle',
    bodyKey: 'guide.aiLegalBody',
  },
] as const;

export function UserGuideModal() {
  const { t } = useTranslation();
  const { isGuideOpen, closeGuide } = useUserGuide();

  useEffect(() => {
    if (!isGuideOpen || typeof window === 'undefined') {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeGuide();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGuideOpen, closeGuide]);

  if (!isGuideOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-4">
      <div
        aria-hidden={true}
        onClick={closeGuide}
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-guide-modal-title"
        className="relative z-10 flex max-h-[85dvh] w-full flex-col rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-start shadow-[var(--shadow-elevated)] md:max-w-xl md:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
              <HelpCircle className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <h2
                id="user-guide-modal-title"
                className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
              >
                {t('guide.modalTitle')}
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t('guide.modalSubtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label={t('guide.closeButton')}
            onClick={closeGuide}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden={true} />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5">
          {GUIDE_SECTIONS.map(({ id, icon: Icon, titleKey, bodyKey }) => (
            <div
              key={id}
              className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
            >
              <div className="flex items-center gap-2">
                <Icon
                  className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                  aria-hidden={true}
                />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t(titleKey)}
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t(bodyKey)}
              </p>
            </div>
          ))}

          <NonClinicalNotice compact={true} />
        </div>
      </section>
    </div>
  );
}
