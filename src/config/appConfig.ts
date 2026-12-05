import type {AppSettings, LanguageCode} from '../models/types';

export interface AppConfig {
  appName: string;
  tagline: string;
  supportingLine: string;
  disclaimer: string;
  env: 'development' | 'demo' | 'production';
  dataMode: 'demo' | 'production';
  defaultLanguage: LanguageCode;
  kolhapurCenter: {
    lat: number;
    lng: number;
    zoom: number;
  };
  defaultSettings: AppSettings;
}

function readEnv(key: string, fallback: string): string {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    const val = (import.meta.env as Record<string, string | undefined>)[key];
    if (val && val.trim().length > 0) {
      return val.trim();
    }
  }
  return fallback;
}

export const APP_CONFIG: AppConfig = {
  appName: readEnv('VITE_APP_NAME', 'KMT Saarthi'),
  tagline: 'Your guide to KMT buses.',
  supportingLine: 'Find buses. Explore routes. Travel informed.',
  disclaimer: 'Independent concept/demo; not an official KMT service unless approved.',
  env: (readEnv('VITE_APP_ENV', 'demo') as AppConfig['env']) || 'demo',
  dataMode: readEnv('VITE_DATA_MODE', 'demo') === 'production' ? 'production' : 'demo',
  defaultLanguage: 'en',
  kolhapurCenter: {
    lat: 16.705,
    lng: 74.2433,
    zoom: 13,
  },
  defaultSettings: {
    demoModeEnabled: true,
    freshnessThresholds: {
      freshSeconds: 60,
      delayedSeconds: 180,
    },
    mapProvider: 'openstreetmap',
    defaultVerificationStatus: 'demo',
    announcement: '',
    defaultLanguage: 'en',
    transferBufferMinutes: 5,
  },
};

export interface EnvValidationResult {
  valid: boolean;
  mode: 'demo' | 'production';
  missingFirebaseKeys: string[];
  warnings: string[];
}

export function validateEnvironment(): EnvValidationResult {
  const mode = APP_CONFIG.dataMode;
  const requiredFirebase = [
    'VITE_FIREBASE_API_KEY',
    'VITE_FIREBASE_AUTH_DOMAIN',
    'VITE_FIREBASE_PROJECT_ID',
    'VITE_FIREBASE_APP_ID',
  ];

  const missingFirebaseKeys = requiredFirebase.filter((key) => !readEnv(key, ''));
  const warnings: string[] = [];

  if (mode === 'production' && missingFirebaseKeys.length > 0) {
    warnings.push(
      `Production mode configured without Firebase keys (${missingFirebaseKeys.join(', ')}). Falling back to demo/server store.`
    );
  }

  return {
    valid: mode === 'demo' || missingFirebaseKeys.length === 0,
    mode,
    missingFirebaseKeys,
    warnings,
  };
}
