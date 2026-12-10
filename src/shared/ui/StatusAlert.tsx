import { AlertTriangle, CheckCircle2 } from 'lucide-react';

interface StatusAlertProps {
  variant: 'error' | 'success';
  message: string;
  details?: readonly string[];
}

export function StatusAlert({ variant, message, details = [] }: StatusAlertProps) {
  const isError = variant === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      aria-atomic={true}
      className={`rounded-xl border p-4 text-start ${
        isError
          ? 'border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]'
          : 'border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-text)]'
      }`}
    >
      <div className="flex items-start gap-3">
        {isError ? (
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden={true} />
        ) : (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden={true} />
        )}
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm font-semibold">{message}</p>
          {details.length > 0 ? (
            <ul className="list-disc space-y-1 ps-5 text-xs">
              {details.map((detail, index) => (
                <li key={`${index}-${detail}`} className="break-words">
                  {detail}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
