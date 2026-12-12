/**
 * Formats a label followed by a colon according to locale punctuation rules:
 * French keeps a non-breaking/standard space before ':', while Arabic attaches ':' directly.
 */
export function formatColonLabel(label: string, language: string): string {
  return language === 'ar' ? `${label}:` : `${label} :`;
}

/**
 * Formats an ISO timestamp using locale-aware Intl.DateTimeFormat (fr-FR / ar-DZ).
 */
export function formatLocaleDateTime(
  iso: string,
  language: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso.slice(0, 16).replace('T', ' ');
  }
  try {
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-DZ' : 'fr-FR', options).format(date);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/**
 * Formats an ISO date (without time) using locale-aware Intl.DateTimeFormat (fr-FR / ar-DZ).
 */
export function formatLocaleDate(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso.slice(0, 10);
  }
  try {
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-DZ' : 'fr-FR', {
      dateStyle: 'medium',
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * Formats a byte size with localized units (o/Ko/Mo in French, ب/ك.ب/م.ب in Arabic).
 */
export function formatLocalizedBytes(bytes: number, language: string): string {
  if (language === 'ar') {
    if (bytes < 1024) {
      return `${bytes} ب`;
    }
    if (bytes < 1024 * 1024) {
      return `${Math.round(bytes / 1024)} ك.ب`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} م.ب`;
  }

  if (bytes < 1024) {
    return `${bytes} o`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}
