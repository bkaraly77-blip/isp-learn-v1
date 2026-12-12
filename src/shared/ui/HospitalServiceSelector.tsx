import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { TaxonomyNode } from '../../core/application';
import { resolveLocalizedText } from '../utils/localized-text';

export interface HospitalServiceSelectorProps {
  id: string;
  label: string;
  services: readonly TaxonomyNode[];
  selectedIds: readonly string[];
  onChange: (nextIds: string[]) => void;
  language: string;
  disabled?: boolean;
  emptyHint: string;
  toggleLabel: string;
  searchPlaceholder: string;
  selectedCountLabel: string;
  noMatchLabel: string;
  removeActionLabel: string;
}

export function HospitalServiceSelector({
  id,
  label,
  services,
  selectedIds,
  onChange,
  language,
  disabled = false,
  emptyHint,
  toggleLabel,
  searchPlaceholder,
  selectedCountLabel,
  noMatchLabel,
  removeActionLabel,
}: HospitalServiceSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const serviceById = useMemo(() => {
    const map = new Map<string, TaxonomyNode>();
    for (const service of services) {
      map.set(service.id, service);
    }
    return map;
  }, [services]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return services;
    }
    return services.filter((service) => {
      const fr = service.title.fr.toLowerCase();
      const ar = (service.title.ar ?? '').toLowerCase();
      const code = service.code.toLowerCase();
      return fr.includes(q) || ar.includes(q) || code.includes(q);
    });
  }, [services, searchQuery]);

  function toggleService(serviceId: string) {
    if (disabled) {
      return;
    }
    if (selectedSet.has(serviceId)) {
      onChange(selectedIds.filter((item) => item !== serviceId));
    } else {
      onChange([...selectedIds, serviceId]);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={`${id}-label`} className="text-xs font-semibold text-[var(--text-primary)]">
          {label}
        </span>

        <button
          id={id}
          type="button"
          aria-expanded={isOpen}
          aria-controls={`${id}-panel`}
          disabled={disabled}
          onClick={() => setIsOpen((prev) => !prev)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-60"
        >
          <span>
            {toggleLabel} ({selectedIds.length}/{services.length})
          </span>
          {isOpen ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
          )}
        </button>
      </div>

      {selectedIds.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">{emptyHint}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5" aria-label={label}>
          {selectedIds.map((serviceId) => {
            const service = serviceById.get(serviceId);
            const displayTitle = service
              ? resolveLocalizedText(service.title, language)
              : serviceId;
            return (
              <span
                key={serviceId}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--brand-primary)] bg-[var(--brand-soft)] py-0 ps-3 pe-0.5 text-xs font-semibold text-[var(--brand-text)]"
              >
                <span>{displayTitle}</span>
                {!disabled ? (
                  <button
                    type="button"
                    onClick={() => toggleService(serviceId)}
                    aria-label={`${removeActionLabel} ${displayTitle}`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-[var(--surface-card)]"
                  >
                    <X className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  </button>
                ) : null}
              </span>
            );
          })}
        </div>
      )}

      {isOpen ? (
        <div
          id={`${id}-panel`}
          role="group"
          aria-labelledby={`${id}-label`}
          className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden={true}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                disabled={disabled}
                className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-2 ps-9 pe-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:opacity-60"
              />
            </div>

            <span className="shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
              {selectedIds.length} {selectedCountLabel}
            </span>
          </div>

          {filteredServices.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">{noMatchLabel}</p>
          ) : (
            <div className="grid max-h-60 gap-1.5 overflow-y-auto sm:grid-cols-2">
              {filteredServices.map((service) => {
                const isChecked = selectedSet.has(service.id);
                const title = resolveLocalizedText(service.title, language);
                return (
                  <label
                    key={service.id}
                    className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                      isChecked
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={disabled}
                      onChange={() => toggleService(service.id)}
                      className="h-4 w-4 shrink-0"
                    />
                    <span className="min-w-0 flex-1">{title}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
