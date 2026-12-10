import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ar } from './locales/ar';
import { fr } from './locales/fr';

export type SupportedLanguage = 'fr' | 'ar';

export const LANGUAGE_STORAGE_KEY = 'isp-learn:language';

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return value === 'fr' || value === 'ar';
}

export function getLanguageDirection(lang: SupportedLanguage): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

export function readStoredLanguage(): SupportedLanguage {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'fr';
}

export function applyDocumentLanguage(lang: SupportedLanguage): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.lang = lang;
  document.documentElement.dir = getLanguageDirection(lang);
}

const initialLanguage = readStoredLanguage();

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      fr: { translation: fr },
      ar: { translation: ar },
    },
    lng: initialLanguage,
    fallbackLng: 'fr',
    interpolation: {
      escapeValue: false,
    },
  });
}

i18n.on('languageChanged', (lng) => {
  const normalized: SupportedLanguage = isSupportedLanguage(lng) ? lng : 'fr';
  applyDocumentLanguage(normalized);
});

applyDocumentLanguage(initialLanguage);

export async function changeAppLanguage(lang: SupportedLanguage): Promise<void> {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage access errors in restricted environments
  }
  await i18n.changeLanguage(lang);
  applyDocumentLanguage(lang);
}

export { i18n };
