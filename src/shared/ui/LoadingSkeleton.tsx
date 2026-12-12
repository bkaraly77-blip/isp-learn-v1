import { useTranslation } from 'react-i18next';
import { Card } from './Card';

interface LoadingSkeletonProps {
  label?: string;
  lines?: number;
}

/**
 * Calm accessible loading placeholder card with subtle animated skeleton lines.
 */
export function LoadingSkeleton({ label, lines = 3 }: LoadingSkeletonProps) {
  const { t } = useTranslation();
  const statusText = label ?? t('status.loading');

  return (
    <Card className="space-y-3 text-start">
      <p role="status" aria-live="polite" className="text-sm font-medium text-[var(--text-secondary)]">
        {statusText}
      </p>
      <div className="space-y-2.5" aria-hidden="true">
        <div className="h-3.5 w-2/3 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
        {lines >= 2 ? (
          <div className="h-3.5 w-full animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
        ) : null}
        {lines >= 3 ? (
          <div className="h-3.5 w-4/5 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
        ) : null}
      </div>
    </Card>
  );
}
