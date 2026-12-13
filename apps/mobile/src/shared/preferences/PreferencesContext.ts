import type { Failure } from '../errors';
import { createContext, useContext } from 'react';
import {
  DEFAULT_USER_PREFERENCES,
  type CreateRecentHistoryInput,
  type PersonalDataOverview,
  type PersonalNotification,
  type PreferenceResetSection,
  type RecentHistoryEntry,
  type SavedRoute,
  type SavedRouteCreateInput,
  type SavedRoutePatchInput,
  type UserPreferences,
  type UserPreferencesPatchInput,
} from '@unimovil/contracts';
import { translate, type TranslationKey } from '../i18n';

export const FALLBACK_PREFERENCES: UserPreferences = {
  preferredModes: [...DEFAULT_USER_PREFERENCES.preferredModes],
  mobilityPriority: DEFAULT_USER_PREFERENCES.mobilityPriority,
  notifyFavorites: DEFAULT_USER_PREFERENCES.notifyFavorites,
  notifyOwnIncidents: DEFAULT_USER_PREFERENCES.notifyOwnIncidents,
  notifyGeneralAlerts: DEFAULT_USER_PREFERENCES.notifyGeneralAlerts,
  quietHoursEnabled: DEFAULT_USER_PREFERENCES.quietHoursEnabled,
  quietHoursStart: DEFAULT_USER_PREFERENCES.quietHoursStart,
  quietHoursEnd: DEFAULT_USER_PREFERENCES.quietHoursEnd,
  language: DEFAULT_USER_PREFERENCES.language,
  distanceUnit: DEFAULT_USER_PREFERENCES.distanceUnit,
  timeFormat: DEFAULT_USER_PREFERENCES.timeFormat,
  saveRecentHistory: DEFAULT_USER_PREFERENCES.saveRecentHistory,
  revision: 1,
  updatedAt: '1970-01-01T00:00:00.000Z',
};

export interface PreferencesContextValue {
  signedIn: boolean;
  preferences: UserPreferences;
  savedRoutes: readonly SavedRoute[];
  recentHistory: readonly RecentHistoryEntry[];
  notifications: readonly PersonalNotification[];
  personalData: PersonalDataOverview | null;
  syncing: boolean;
  syncError: Failure | '';
  t: (key: TranslationKey) => string;
  updatePreferences: (patch: UserPreferencesPatchInput) => Promise<void>;
  resetPreferences: (section?: PreferenceResetSection) => Promise<void>;
  createSavedRoute: (input: SavedRouteCreateInput) => Promise<SavedRoute | null>;
  updateSavedRoute: (
    routeId: string,
    patch: SavedRoutePatchInput,
  ) => Promise<SavedRoute | null>;
  deleteSavedRoute: (routeId: string) => Promise<void>;
  recordHistory: (input: CreateRecentHistoryInput) => Promise<void>;
  deleteHistoryEntry: (entryId: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  clearNotifications: () => Promise<void>;
  refreshAccountData: () => Promise<void>;
}

export const PreferencesContext = createContext<PreferencesContextValue | null>(null);

const DEFAULT_CONTEXT_VALUE: PreferencesContextValue = {
  signedIn: false,
  preferences: FALLBACK_PREFERENCES,
  savedRoutes: [],
  recentHistory: [],
  notifications: [],
  personalData: null,
  syncing: false,
  syncError: '',
  t: (key) => translate('es', key),
  updatePreferences: async () => undefined,
  resetPreferences: async () => undefined,
  createSavedRoute: async () => null,
  updateSavedRoute: async () => null,
  deleteSavedRoute: async () => undefined,
  recordHistory: async () => undefined,
  deleteHistoryEntry: async () => undefined,
  clearHistory: async () => undefined,
  markNotificationRead: async () => undefined,
  clearNotifications: async () => undefined,
  refreshAccountData: async () => undefined,
};

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext) ?? DEFAULT_CONTEXT_VALUE;
}
