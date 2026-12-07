import { Platform } from 'react-native';
import {
  DEFAULT_USER_PREFERENCES,
  distanceUnits,
  supportedLanguages,
  timeFormats,
  type DistanceUnit,
  type SupportedLanguage,
  type TimeFormat,
} from '@unimovil/contracts';

const LOCAL_PRESENTATION_KEY = 'unimovil.presentation_preferences.v1';
const DEVICE_INSTALLATION_KEY = 'unimovil.device_installation_id.v1';

export interface LocalPresentationPreferences {
  language: SupportedLanguage;
  distanceUnit: DistanceUnit;
  timeFormat: TimeFormat;
}

export const DEFAULT_LOCAL_PRESENTATION: LocalPresentationPreferences = {
  language: DEFAULT_USER_PREFERENCES.language,
  distanceUnit: DEFAULT_USER_PREFERENCES.distanceUnit,
  timeFormat: DEFAULT_USER_PREFERENCES.timeFormat,
};

let memoryPresentationFallback: LocalPresentationPreferences = {
  ...DEFAULT_LOCAL_PRESENTATION,
};
let memoryInstallationId: string | null = null;

function generateSafeInstallationId(): string {
  const prefix = Platform.OS === 'web' ? 'inst-web-' : `inst-${Platform.OS}-`;
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}${globalThis.crypto.randomUUID()}`;
  }
  const randomPart = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}${randomPart}`;
}

export async function loadOrCreateInstallationId(): Promise<string> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const existing = window.localStorage.getItem(DEVICE_INSTALLATION_KEY);
        if (existing && existing.length >= 8 && existing.length <= 120) {
          memoryInstallationId = existing;
          return existing;
        }
        const created = memoryInstallationId ?? generateSafeInstallationId();
        memoryInstallationId = created;
        window.localStorage.setItem(DEVICE_INSTALLATION_KEY, created);
        return created;
      }
    } catch {
      // Fall back to in-memory installation ID in restricted browsing contexts.
    }
    memoryInstallationId = memoryInstallationId ?? generateSafeInstallationId();
    return memoryInstallationId;
  }

  try {
    const SecureStore = await import('expo-secure-store');
    const existing = await SecureStore.getItemAsync(DEVICE_INSTALLATION_KEY);
    if (existing && existing.length >= 8 && existing.length <= 120) {
      memoryInstallationId = existing;
      return existing;
    }
    const created = memoryInstallationId ?? generateSafeInstallationId();
    memoryInstallationId = created;
    await SecureStore.setItemAsync(DEVICE_INSTALLATION_KEY, created);
    return created;
  } catch {
    memoryInstallationId = memoryInstallationId ?? generateSafeInstallationId();
    return memoryInstallationId;
  }
}

function sanitizeLocalPresentation(raw: unknown): LocalPresentationPreferences {
  if (typeof raw !== 'object' || raw === null) {
    return { ...DEFAULT_LOCAL_PRESENTATION };
  }
  const candidate = raw as Record<string, unknown>;
  const language = supportedLanguages.includes(candidate.language as SupportedLanguage)
    ? (candidate.language as SupportedLanguage)
    : DEFAULT_LOCAL_PRESENTATION.language;
  const distanceUnit = distanceUnits.includes(candidate.distanceUnit as DistanceUnit)
    ? (candidate.distanceUnit as DistanceUnit)
    : DEFAULT_LOCAL_PRESENTATION.distanceUnit;
  const timeFormat = timeFormats.includes(candidate.timeFormat as TimeFormat)
    ? (candidate.timeFormat as TimeFormat)
    : DEFAULT_LOCAL_PRESENTATION.timeFormat;
  return { language, distanceUnit, timeFormat };
}

export async function loadLocalPresentationPreferences(): Promise<LocalPresentationPreferences> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(LOCAL_PRESENTATION_KEY);
        if (!stored) return { ...memoryPresentationFallback };
        return sanitizeLocalPresentation(JSON.parse(stored));
      }
    } catch {
      return { ...memoryPresentationFallback };
    }
    return { ...memoryPresentationFallback };
  }

  try {
    const SecureStore = await import('expo-secure-store');
    const stored = await SecureStore.getItemAsync(LOCAL_PRESENTATION_KEY);
    if (!stored) return { ...memoryPresentationFallback };
    return sanitizeLocalPresentation(JSON.parse(stored));
  } catch {
    return { ...memoryPresentationFallback };
  }
}

export async function saveLocalPresentationPreferences(
  next: LocalPresentationPreferences,
): Promise<void> {
  const sanitized = sanitizeLocalPresentation(next);
  memoryPresentationFallback = sanitized;

  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LOCAL_PRESENTATION_KEY, JSON.stringify(sanitized));
      }
    } catch {
      // Ignore storage quota or restricted browsing mode errors.
    }
    return;
  }

  try {
    const SecureStore = await import('expo-secure-store');
    await SecureStore.setItemAsync(LOCAL_PRESENTATION_KEY, JSON.stringify(sanitized));
  } catch {
    // Keep in-memory fallback if SecureStore is unavailable in test or locked state.
  }
}
