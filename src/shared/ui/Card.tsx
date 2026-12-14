import type { ReactNode } from 'react';

export type CardVariant = 'default' | 'subtle' | 'elevated';
export type CardPadding = 'default' | 'compact' | 'none';

interface CardProps {
  children: ReactNode;
  className?: string;
  variant?: CardVariant;
  padding?: CardPadding;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]',
  subtle: 'border-[var(--border-subtle)] bg-[var(--surface-subtle)]',
  elevated: 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-elevated)]',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  default: 'p-4 sm:p-5',
  compact: 'p-3.5',
  none: '',
};

/**
 * Surface container with consistent calm borders and layered elevation.
 */
export function Card({
  children,
  className = '',
  variant = 'default',
  padding = 'default',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: CardProps) {
  return (
    <section
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`rounded-2xl border ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`.trim()}
    >
      {children}
    </section>
  );
}
