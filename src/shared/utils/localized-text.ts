import type { LocalizedText } from '../../core/application';

export function resolveLocalizedText(text: LocalizedText, language: string): string {
  if (language === 'ar' && text.ar && text.ar.trim().length > 0) {
    return text.ar;
  }
  return text.fr;
}
