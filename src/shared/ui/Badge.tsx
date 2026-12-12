import type { ReactNode } from 'react';

export type BadgeVariant = 'brand' | 'neutral' | 'success' | 'notice' | 'danger' | 'info';

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  brand: 'border-[var(--brand-soft-border)] bg-[var(--brand-soft)] text-[var(--brand-text)]',
  neutral: 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]',
  success: 'border-[var(--success-border)]/50 bg-[var(--success-bg)] text-[var(--success-text)]',
  notice: 'border-[var(--notice-border)]/60 bg-[var(--notice-bg)] text-[var(--notice-text)]',
  danger: 'border-[var(--danger-border)]/60 bg-[var(--danger-bg)] text-[var(--danger-text)]',
  info: 'border-[var(--info-border)]/60 bg-[var(--info-bg)] text-[var(--info-text)]',
};

/**
 * Compact semantic pill badge using calm clinical tokens and tabular numerals.
 */
export function Badge({ children, variant = 'neutral', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${BADGE_VARIANTS[variant]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
