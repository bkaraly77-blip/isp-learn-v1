import { Building2, X } from 'lucide-react';
import type { TaxonomyNode } from '../../core/application';
import { resolveLocalizedText } from '../utils/localized-text';

export interface HospitalServiceFilterProps {
  id: string;
  label: string;
  allLabel: string;
  clearLabel: string;
  services: readonly TaxonomyNode[];
  selectedServiceId: string;
  onChange: (serviceId: string) => void;
  language: string;
  countsByServiceId?: Readonly<Record<string, number>>;
  totalCount?: number;
  showQuickPills?: boolean;
}

export function HospitalServiceFilter({
  id,
  label,
  allLabel,
  clearLabel,
  services,
  selectedServiceId,
  onChange,
  language,
  countsByServiceId,
  totalCount,
  showQuickPills = false,
}: HospitalServiceFilterProps) {
  const activeService =
    selectedServiceId === 'ALL'
      ? null
      : (services.find((service) => service.id === selectedServiceId) ?? null);

  const populatedServices = showQuickPills
    ? services.filter((service) => (countsByServiceId?.[service.id] ?? 0) > 0)
    : [];

  return (
    <div className="space-y-2.5 text-start">
      <label
        htmlFor={id}
        className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"
      >
        <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand-text)]" aria-hidden={true} />
        <span>{label}</span>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <select
          id={id}
          value={selectedServiceId}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] sm:max-w-md"
        >
          <option value="ALL">
            {typeof totalCount === 'number' ? `${allLabel} (${totalCount})` : allLabel}
          </option>
          {services.map((service) => {
            const title = resolveLocalizedText(service.title, language);
            const count = countsByServiceId?.[service.id];
            return (
              <option key={service.id} value={service.id}>
                {typeof count === 'number' ? `${title} (${count})` : title}
              </option>
            );
          })}
        </select>

        {activeService ? (
          <button
            type="button"
            onClick={() => onChange('ALL')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--brand-primary)] bg-[var(--brand-soft)] px-3 py-2 text-xs font-semibold text-[var(--brand-text)]"
          >
            <span className="truncate max-w-52">
              {resolveLocalizedText(activeService.title, language)}
            </span>
            <X className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span className="sr-only">{clearLabel}</span>
          </button>
        ) : null}
      </div>

      {showQuickPills && populatedServices.length > 0 ? (
        <div
          role="group"
          aria-label={allLabel}
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            aria-pressed={selectedServiceId === 'ALL'}
            onClick={() => onChange('ALL')}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              selectedServiceId === 'ALL'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {allLabel}
          </button>

          {populatedServices.map((service) => {
            const isActive = selectedServiceId === service.id;
            const title = resolveLocalizedText(service.title, language);
            const count = countsByServiceId?.[service.id];
            return (
              <button
                key={service.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onChange(service.id)}
                className={`min-h-11 shrink-0 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {typeof count === 'number' ? `${title} (${count})` : title}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
