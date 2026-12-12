import type {
  BibliographicReference,
  LocaleCode,
  LocalizedText,
  ResourceContent,
  ResourceSection,
} from '../../core/application';

export interface ResolvedResourceContentView {
  locale: LocaleCode;
  sections: ResourceSection[];
  references: BibliographicReference[];
  keyTakeaways: string[];
}

function normalizeTargetLocale(language: string): LocaleCode {
  return language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
}

export function resolveLocalizedText(text: LocalizedText, language: string): string {
  if (normalizeTargetLocale(language) === 'ar' && text.ar && text.ar.trim().length > 0) {
    return text.ar;
  }
  return text.fr;
}

export function resolveLocalizedResourceContent(
  content: ResourceContent,
  language: string,
): ResolvedResourceContentView {
  const targetLocale = normalizeTargetLocale(language);
  const fallbackLocale: LocaleCode = targetLocale === 'ar' ? 'fr' : 'ar';

  const targetVariant = content.locales?.[targetLocale];
  if (targetVariant && targetVariant.sections.length > 0) {
    return {
      locale: targetLocale,
      sections: targetVariant.sections,
      references: targetVariant.references ?? content.references,
      keyTakeaways: targetVariant.keyTakeaways ?? content.keyTakeaways,
    };
  }

  if (content.locale === targetLocale && content.sections.length > 0) {
    return {
      locale: targetLocale,
      sections: content.sections,
      references: content.references,
      keyTakeaways: content.keyTakeaways,
    };
  }

  const fallbackVariant = content.locales?.[fallbackLocale];
  if (fallbackVariant && fallbackVariant.sections.length > 0) {
    return {
      locale: fallbackLocale,
      sections: fallbackVariant.sections,
      references: fallbackVariant.references ?? content.references,
      keyTakeaways: fallbackVariant.keyTakeaways ?? content.keyTakeaways,
    };
  }

  return {
    locale: content.locale,
    sections: content.sections,
    references: content.references,
    keyTakeaways: content.keyTakeaways,
  };
}
