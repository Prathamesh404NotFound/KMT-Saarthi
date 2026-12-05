import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import type {LanguageCode} from '../models/types';
import {en} from './locales/en';
import {mr} from './locales/mr';
import {hi} from './locales/hi';

const LANGUAGE_STORAGE_KEY = 'kmt-saarthi-lang';

function detectInitialLanguage(): LanguageCode {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'en' || saved === 'mr' || saved === 'hi') {
      return saved;
    }
  }
  return 'en';
}

export function persistLanguage(lang: LanguageCode): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    document.documentElement.lang = lang;
  }
}

void i18n.use(initReactI18next).init({
  resources: {
    en: {translation: en},
    mr: {translation: mr},
    hi: {translation: hi},
  },
  lng: detectInitialLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = i18n.language || 'en';
}

export default i18n;
