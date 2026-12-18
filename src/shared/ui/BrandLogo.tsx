import { useId } from 'react';

interface BrandLogoProps {
  className?: string;
  decorative?: boolean;
}

/**
 * Vector emblem for SoinNum: rounded medical cross (#1D3557 / #457B9D),
 * left-arm digitalization pixels, circuit traces (#14B8A6), and center heart with +.
 */
export function BrandLogo({ className = 'h-9 w-9', decorative = true }: BrandLogoProps) {
  const rawId = useId();
  const clipId = `soinnum-cross-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl bg-white p-0.5 ring-1 ring-[var(--border-subtle)] dark:bg-white/95 dark:ring-white/15 ${className}`}
    >
      <svg
        viewBox="0 0 128 128"
        className="h-full w-full"
        aria-hidden={decorative ? true : undefined}
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : 'SoinNum'}
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M52 10 H76 A10 10 0 0 1 86 20 V42 H102 A10 10 0 0 1 112 52 V76 A10 10 0 0 1 102 86 H86 V108 A10 10 0 0 1 76 118 H52 A10 10 0 0 1 42 108 V86 H26 A10 10 0 0 1 16 76 V52 A10 10 0 0 1 26 42 H42 V20 A10 10 0 0 1 52 10 Z" />
          </clipPath>
        </defs>

        {/* Medical cross base silhouette */}
        <path
          d="M52 10 H76 A10 10 0 0 1 86 20 V42 H102 A10 10 0 0 1 112 52 V76 A10 10 0 0 1 102 86 H86 V108 A10 10 0 0 1 76 118 H52 A10 10 0 0 1 42 108 V86 H26 A10 10 0 0 1 16 76 V52 A10 10 0 0 1 26 42 H42 V20 A10 10 0 0 1 52 10 Z"
          fill="#1D3557"
        />

        {/* Subtle steel-blue right-side shading */}
        <g clipPath={`url(#${clipId})`}>
          <rect x="64" y="10" width="50" height="108" fill="#457B9D" fillOpacity="0.44" />
        </g>

        {/* Left arm digitalization pixel squares */}
        <rect x="4" y="47" width="7" height="7" rx="1.5" fill="#14B8A6" />
        <rect x="13" y="43" width="7" height="7" rx="1.5" fill="#457B9D" />
        <rect x="13" y="53" width="7" height="7" rx="1.5" fill="#1D3557" />
        <rect x="4" y="61" width="7" height="7" rx="1.5" fill="#457B9D" />
        <rect x="13" y="63" width="7" height="7" rx="1.5" fill="#14B8A6" />
        <rect x="23" y="54" width="7" height="7" rx="1.5" fill="#14B8A6" />
        <rect x="13" y="75" width="7" height="7" rx="1.5" fill="#1D3557" />
        <rect x="4" y="75" width="7" height="7" rx="1.5" fill="#14B8A6" />
        <rect x="23" y="69" width="7" height="7" rx="1.5" fill="#457B9D" />

        {/* Right & vertical arms circuit-board traces */}
        <g
          fill="none"
          stroke="#14B8A6"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M64 42 V28 L72 20" />
          <path d="M55 38 V23" />
          <path d="M64 88 V100 L56 108" />
          <path d="M73 90 V105" />
          <path d="M84 64 H97 L103 57" />
          <path d="M88 73 H101" />
        </g>

        {/* Hollow circular circuit nodes */}
        <circle cx="74" cy="18" r="3.8" fill="#1D3557" stroke="#14B8A6" strokeWidth="2.4" />
        <circle cx="55" cy="20" r="3.4" fill="#1D3557" stroke="#14B8A6" strokeWidth="2.4" />
        <circle cx="54" cy="110" r="3.8" fill="#1D3557" stroke="#14B8A6" strokeWidth="2.4" />
        <circle cx="73" cy="108" r="3.4" fill="#1D3557" stroke="#14B8A6" strokeWidth="2.4" />
        <circle cx="105" cy="55" r="3.5" fill="#1D3557" stroke="#14B8A6" strokeWidth="2.4" />
        <circle cx="104" cy="73" r="3.5" fill="#1D3557" stroke="#14B8A6" strokeWidth="2.4" />

        {/* Center heart with white outline & centered medical cross */}
        <path
          d="M64 84 C64 84 42 70 42 56.5 C42 49.5 47.5 44.5 54 44.5 C58.5 44.5 62.2 47 64 50.5 C65.8 47 69.5 44.5 74 44.5 C80.5 44.5 86 49.5 86 56.5 C86 70 64 84 64 84 Z"
          fill="#14B8A6"
          stroke="#FFFFFF"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <rect x="61.5" y="55" width="5" height="16" rx="1.5" fill="#FFFFFF" />
        <rect x="56" y="60.5" width="16" height="5" rx="1.5" fill="#FFFFFF" />
      </svg>
    </span>
  );
}
