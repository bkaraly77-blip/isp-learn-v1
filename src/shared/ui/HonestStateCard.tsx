import type { ComponentType, ReactNode } from 'react';
import { Card } from './Card';

interface HonestStateCardProps {
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  badge: string;
  title: string;
  description: string;
  variant?: 'local' | 'connected';
  children?: ReactNode;
}

export function HonestStateCard({
  icon: Icon,
  badge,
  title,
  description,
  variant = 'local',
  children,
}: HonestStateCardProps) {
  const badgeClasses =
    variant === 'connected'
      ? 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
      : 'border-transparent bg-[var(--brand-soft)] text-[var(--brand-text)]';

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
          <Icon className="h-5 w-5" aria-hidden={true} />
        </span>
        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${badgeClasses}`}
        >
          {badge}
        </span>
      </div>
      <div className="space-y-2 text-start">
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h2>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
      </div>
      {children ? <div className="pt-1">{children}</div> : null}
    </Card>
  );
}
