import { Building2, Check, ChevronDown, Pin, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import type { TaxonomyNode } from '../../core/application';
import { resolveLocalizedText } from '../utils/localized-text';
import { getHospitalServiceIcon } from './hospital-service-icons';

export interface HospitalServiceFilterProps {
  id: string;
  label: string;
  allLabel: string;
  allShortLabel: string;
  allServicesTriggerLabel: string;
  modalTitle: string;
  modalSearchPlaceholder: string;
  closeLabel: string;
  clearLabel: string;
  services: readonly TaxonomyNode[];
  selectedServiceId: string;
  onChange: (serviceId: string) => void;
  language: string;
  countsByServiceId?: Readonly<Record<string, number>>;
  totalCount?: number;
  pinnedServiceId?: string | null;
  onTogglePin?: (serviceId: string) => void;
  pinLabel?: string;
  unpinLabel?: string;
}

export function HospitalServiceFilter({
  id,
  label,
  allLabel,
  allShortLabel,
  allServicesTriggerLabel,
  modalTitle,
  modalSearchPlaceholder,
  closeLabel,
  clearLabel,
  services,
  selectedServiceId,
  onChange,
  language,
  countsByServiceId,
  totalCount,
  pinnedServiceId = null,
  onTogglePin,
  pinLabel,
  unpinLabel,
}: HospitalServiceFilterProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalQuery, setModalQuery] = useState('');
  const modalTitleId = useId();
  const modalSearchId = useId();

  useEffect(() => {
    if (!isModalOpen) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen]);

  const orderedServices = useMemo(() => {
    if (!pinnedServiceId) {
      return [...services];
    }
    return [...services].sort((a, b) => {
      const aPinned = a.id === pinnedServiceId ? 1 : 0;
      const bPinned = b.id === pinnedServiceId ? 1 : 0;
      if (aPinned !== bPinned) {
        return bPinned - aPinned;
      }
      return a.order - b.order;
    });
  }, [services, pinnedServiceId]);

  const visibleHorizontalServices = useMemo(() => {
    const result: TaxonomyNode[] = [];
    const seen = new Set<string>();

    const pushIfNew = (node: TaxonomyNode | undefined) => {
      if (node && !seen.has(node.id)) {
        seen.add(node.id);
        result.push(node);
      }
    };

    if (pinnedServiceId) {
      pushIfNew(services.find((service) => service.id === pinnedServiceId));
    }

    for (const service of orderedServices) {
      if ((countsByServiceId?.[service.id] ?? 0) > 0) {
        pushIfNew(service);
      }
    }

    if (selectedServiceId !== 'ALL') {
      pushIfNew(services.find((service) => service.id === selectedServiceId));
    }

    return result;
  }, [orderedServices, services, countsByServiceId, pinnedServiceId, selectedServiceId]);

  const filteredModalServices = useMemo(() => {
    const normalized = modalQuery.trim().toLowerCase();
    if (!normalized) {
      return orderedServices;
    }
    return orderedServices.filter((service) => {
      const title = resolveLocalizedText(service.title, language).toLowerCase();
      const desc = service.description
        ? resolveLocalizedText(service.description, language).toLowerCase()
        : '';
      return title.includes(normalized) || desc.includes(normalized);
    });
  }, [orderedServices, modalQuery, language]);

  function openModal() {
    setModalQuery('');
    setIsModalOpen(true);
  }

  function handleSelectService(serviceId: string) {
    onChange(serviceId);
    setIsModalOpen(false);
  }

  return (
    <div id={id} className="space-y-2.5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
          <span>{label}</span>
        </span>

        {selectedServiceId !== 'ALL' ? (
          <button
            type="button"
            onClick={() => onChange('ALL')}
            className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>{clearLabel}</span>
          </button>
        ) : null}
      </div>

      <div
        role="group"
        aria-label={label}
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        <button
          type="button"
          aria-pressed={selectedServiceId === 'ALL'}
          onClick={() => onChange('ALL')}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            selectedServiceId === 'ALL'
              ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
              : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span>{allShortLabel}</span>
          {typeof totalCount === 'number' ? (
            <span className="rounded-full bg-[var(--surface-card)] px-1.5 py-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
              {totalCount}
            </span>
          ) : null}
        </button>

        {visibleHorizontalServices.map((service) => {
          const Icon = getHospitalServiceIcon(service.id);
          const isActive = selectedServiceId === service.id;
          const isPinned = pinnedServiceId === service.id;
          const title = resolveLocalizedText(service.title, language);
          const count = countsByServiceId?.[service.id];
          return (
            <button
              key={service.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChange(service.id)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                isActive
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isPinned ? (
                <Pin className="h-3.5 w-3.5 shrink-0 fill-current text-[var(--brand-text)]" aria-hidden={true} />
              ) : null}
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{title}</span>
              {typeof count === 'number' ? (
                <span className="rounded-full bg-[var(--surface-card)] px-1.5 py-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}

        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isModalOpen}
          onClick={openModal}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
        >
          <span>{allServicesTriggerLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden={true} />
        </button>
      </div>

      {isModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsModalOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={modalTitleId}
            className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-elevated)]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex min-w-0 items-center gap-2">
                <Building2 className="h-5 w-5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                <h2
                  id={modalTitleId}
                  className="truncate text-base font-semibold text-[var(--text-primary)]"
                >
                  {modalTitle}
                </h2>
              </div>
              <button
                type="button"
                aria-label={closeLabel}
                onClick={() => setIsModalOpen(false)}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            </div>

            <div className="border-b border-[var(--border-subtle)] px-5 py-3">
              <label htmlFor={modalSearchId} className="sr-only">
                {modalSearchPlaceholder}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden={true}
                />
                <input
                  id={modalSearchId}
                  type="search"
                  value={modalQuery}
                  onChange={(event) => setModalQuery(event.target.value)}
                  placeholder={modalSearchPlaceholder}
                  className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-2 ps-10 pe-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            <div className="grid gap-2 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:grid-cols-2">
              {modalQuery.trim().length === 0 ? (
                <button
                  type="button"
                  onClick={() => handleSelectService('ALL')}
                  className={`flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-start text-sm font-medium transition-colors sm:col-span-2 ${
                    selectedServiceId === 'ALL'
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Building2 className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                    <span>
                      {typeof totalCount === 'number' ? `${allLabel} (${totalCount})` : allLabel}
                    </span>
                  </span>
                  {selectedServiceId === 'ALL' ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden={true} />
                  ) : null}
                </button>
              ) : null}

              {filteredModalServices.map((service) => {
                const Icon = getHospitalServiceIcon(service.id);
                const title = resolveLocalizedText(service.title, language);
                const isSelected = selectedServiceId === service.id;
                const isPinned = pinnedServiceId === service.id;
                const count = countsByServiceId?.[service.id];
                const currentPinLabel = isPinned ? (unpinLabel ?? clearLabel) : (pinLabel ?? title);

                return (
                  <div
                    key={service.id}
                    className={`flex items-center gap-1 rounded-xl border p-1.5 transition-colors ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:border-[var(--brand-primary)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectService(service.id)}
                      className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-card)] text-[var(--brand-text)]">
                          <Icon className="h-4 w-4" aria-hidden={true} />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-[var(--text-primary)]">
                            {title}
                          </span>
                          {typeof count === 'number' ? (
                            <span className="block text-[11px] tabular-nums text-[var(--text-muted)]">
                              {count}
                            </span>
                          ) : null}
                        </span>
                      </span>
                      {isSelected ? (
                        <Check className="h-4 w-4 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
                      ) : null}
                    </button>

                    {onTogglePin ? (
                      <button
                        type="button"
                        aria-pressed={isPinned}
                        aria-label={`${currentPinLabel} — ${title}`}
                        title={currentPinLabel}
                        onClick={() => onTogglePin(service.id)}
                        className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${
                          isPinned
                            ? 'text-[var(--brand-text)] hover:bg-[var(--surface-card)]'
                            : 'text-[var(--text-muted)] hover:bg-[var(--surface-card)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Pin
                          className={`h-4 w-4 ${isPinned ? 'fill-current' : ''}`}
                          aria-hidden={true}
                        />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
