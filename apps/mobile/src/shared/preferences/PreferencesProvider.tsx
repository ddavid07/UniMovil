import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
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
import { useAuth } from '../../features/account/AuthProvider';
import { translate, type TranslationKey } from '../i18n';
import { presentInboxNotification } from '../notifications/presentation';
import {
  FALLBACK_PREFERENCES,
  PreferencesContext,
  type PreferencesContextValue,
} from './PreferencesContext';
import {
  loadLocalPresentationPreferences,
  saveLocalPresentationPreferences,
} from './storage';

export { usePreferences, type PreferencesContextValue } from './PreferencesContext';

export function PreferencesProvider({ children }: PropsWithChildren) {
  const { user, request } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences>(FALLBACK_PREFERENCES);
  const [savedRoutes, setSavedRoutes] = useState<readonly SavedRoute[]>([]);
  const [recentHistory, setRecentHistory] = useState<readonly RecentHistoryEntry[]>([]);
  const [notifications, setNotifications] = useState<readonly PersonalNotification[]>(
    [],
  );
  const [personalData, setPersonalData] = useState<PersonalDataOverview | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  const refreshAccountData = useCallback(async () => {
    if (!user) {
      const local = await loadLocalPresentationPreferences();
      setPreferences((current) => ({
        ...FALLBACK_PREFERENCES,
        ...local,
        revision: current.revision,
      }));
      setSavedRoutes([]);
      setRecentHistory([]);
      setNotifications([]);
      setPersonalData(null);
      setSyncError('');
      return;
    }

    setSyncing(true);
    setSyncError('');
    try {
      const [prefsRes, routesRes, historyRes, personalRes, notificationsRes] =
        await Promise.allSettled([
          request('/me/preferences'),
          request('/me/saved-routes'),
          request('/me/history'),
          request('/me/personal-data'),
          request('/me/notifications'),
        ]);

      let activePreferences = preferencesRef.current;

      if (prefsRes.status === 'fulfilled') {
        const data = (await prefsRes.value.json()) as {
          preferences?: UserPreferences;
        };
        if (data.preferences) {
          activePreferences = data.preferences;
          setPreferences(data.preferences);
          void saveLocalPresentationPreferences({
            language: data.preferences.language,
            distanceUnit: data.preferences.distanceUnit,
            timeFormat: data.preferences.timeFormat,
          });
        }
      }
      if (routesRes.status === 'fulfilled') {
        const data = (await routesRes.value.json()) as { routes?: SavedRoute[] };
        if (Array.isArray(data.routes)) {
          setSavedRoutes(data.routes);
        }
      }
      if (historyRes.status === 'fulfilled') {
        const data = (await historyRes.value.json()) as {
          entries?: RecentHistoryEntry[];
        };
        if (Array.isArray(data.entries)) {
          setRecentHistory(data.entries);
        }
      }
      if (personalRes.status === 'fulfilled') {
        const data = (await personalRes.value.json()) as PersonalDataOverview;
        if (data?.account && data?.counts) {
          setPersonalData(data);
        }
      }
      if (notificationsRes.status === 'fulfilled') {
        const data = (await notificationsRes.value.json()) as {
          notifications?: PersonalNotification[];
        };
        if (Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
          void Promise.allSettled(
            data.notifications
              .filter((notification) => !notification.readAt)
              .slice(0, 5)
              .map((notification) =>
                presentInboxNotification(notification, activePreferences, (key) =>
                  translate(activePreferences.language, key),
                ),
              ),
          );
        }
      }
    } catch (cause) {
      setSyncError(
        cause instanceof Error
          ? cause.message
          : 'No se pudieron sincronizar tus preferencias.',
      );
    } finally {
      setSyncing(false);
    }
  }, [request, user]);

  useEffect(() => {
    void refreshAccountData();
  }, [refreshAccountData]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshAccountData();
    });
    return () => subscription.remove();
  }, [refreshAccountData]);

  const updatePreferences = useCallback(
    async (patch: UserPreferencesPatchInput) => {
      setSyncError('');
      const current = preferencesRef.current;
      const optimistic: UserPreferences = {
        ...current,
        ...patch,
        preferredModes: patch.preferredModes ?? current.preferredModes,
      };
      setPreferences(optimistic);
      await saveLocalPresentationPreferences({
        language: optimistic.language,
        distanceUnit: optimistic.distanceUnit,
        timeFormat: optimistic.timeFormat,
      });

      if (!user) return;

      try {
        const response = await request('/me/preferences', {
          method: 'PATCH',
          body: JSON.stringify({
            ...patch,
            expectedRevision: patch.expectedRevision ?? current.revision,
          }),
        });
        const data = (await response.json()) as { preferences?: UserPreferences };
        if (data.preferences) {
          setPreferences(data.preferences);
          await saveLocalPresentationPreferences({
            language: data.preferences.language,
            distanceUnit: data.preferences.distanceUnit,
            timeFormat: data.preferences.timeFormat,
          });
        }
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : 'No se pudieron guardar las preferencias.';
        setSyncError(message);
        await refreshAccountData();
        throw cause instanceof Error ? cause : new Error(message);
      }
    },
    [refreshAccountData, request, user],
  );

  const resetPreferences = useCallback(
    async (section: PreferenceResetSection = 'all') => {
      setSyncError('');
      const current = preferencesRef.current;
      if (!user) {
        const next: UserPreferences = {
          ...current,
          ...(section === 'all' || section === 'presentation'
            ? {
                language: DEFAULT_USER_PREFERENCES.language,
                distanceUnit: DEFAULT_USER_PREFERENCES.distanceUnit,
                timeFormat: DEFAULT_USER_PREFERENCES.timeFormat,
              }
            : {}),
        };
        setPreferences(next);
        await saveLocalPresentationPreferences({
          language: next.language,
          distanceUnit: next.distanceUnit,
          timeFormat: next.timeFormat,
        });
        return;
      }

      try {
        const response = await request('/me/preferences/reset', {
          method: 'POST',
          body: JSON.stringify({ section, expectedRevision: current.revision }),
        });
        const data = (await response.json()) as { preferences?: UserPreferences };
        if (data.preferences) {
          setPreferences(data.preferences);
          await saveLocalPresentationPreferences({
            language: data.preferences.language,
            distanceUnit: data.preferences.distanceUnit,
            timeFormat: data.preferences.timeFormat,
          });
        }
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : 'No se pudieron restablecer las preferencias.';
        setSyncError(message);
        await refreshAccountData();
        throw cause instanceof Error ? cause : new Error(message);
      }
    },
    [refreshAccountData, request, user],
  );

  const createSavedRoute = useCallback(
    async (input: SavedRouteCreateInput): Promise<SavedRoute | null> => {
      if (!user) return null;
      const response = await request('/me/saved-routes', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const data = (await response.json()) as { route?: SavedRoute };
      if (data.route) {
        setSavedRoutes((current) => [data.route!, ...current]);
        return data.route;
      }
      return null;
    },
    [request, user],
  );

  const updateSavedRoute = useCallback(
    async (
      routeId: string,
      patch: SavedRoutePatchInput,
    ): Promise<SavedRoute | null> => {
      if (!user) return null;
      const response = await request(`/me/saved-routes/${routeId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = (await response.json()) as { route?: SavedRoute };
      if (data.route) {
        setSavedRoutes((current) =>
          current.map((item) => (item.id === routeId ? data.route! : item)),
        );
        return data.route;
      }
      return null;
    },
    [request, user],
  );

  const deleteSavedRoute = useCallback(
    async (routeId: string) => {
      if (!user) return;
      await request(`/me/saved-routes/${routeId}`, { method: 'DELETE' });
      setSavedRoutes((current) => current.filter((item) => item.id !== routeId));
    },
    [request, user],
  );

  const recordHistory = useCallback(
    async (input: CreateRecentHistoryInput) => {
      if (!user || !preferencesRef.current.saveRecentHistory) return;
      try {
        const response = await request('/me/history', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        const data = (await response.json()) as {
          persisted?: boolean;
          entry?: RecentHistoryEntry | null;
        };
        if (data.persisted && data.entry) {
          setRecentHistory((current) => [data.entry!, ...current].slice(0, 30));
        }
      } catch {
        // Recording history is best-effort and never blocks campus navigation.
      }
    },
    [request, user],
  );

  const deleteHistoryEntry = useCallback(
    async (entryId: string) => {
      if (!user) return;
      await request(`/me/history/${entryId}`, { method: 'DELETE' });
      setRecentHistory((current) => current.filter((item) => item.id !== entryId));
    },
    [request, user],
  );

  const clearHistory = useCallback(async () => {
    if (!user) return;
    await request('/me/history', { method: 'DELETE' });
    setRecentHistory([]);
  }, [request, user]);

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!user) return;
      await request(`/me/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: 'PATCH',
      });
      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((item) =>
          item.id === notificationId ? { ...item, readAt } : item,
        ),
      );
    },
    [request, user],
  );

  const clearNotifications = useCallback(async () => {
    if (!user) return;
    await request('/me/notifications', { method: 'DELETE' });
    setNotifications([]);
  }, [request, user]);

  const t = useCallback(
    (key: TranslationKey) => translate(preferences.language, key),
    [preferences.language],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      signedIn: Boolean(user),
      preferences,
      savedRoutes,
      recentHistory,
      notifications,
      personalData,
      syncing,
      syncError,
      t,
      updatePreferences,
      resetPreferences,
      createSavedRoute,
      updateSavedRoute,
      deleteSavedRoute,
      recordHistory,
      deleteHistoryEntry,
      clearHistory,
      markNotificationRead,
      clearNotifications,
      refreshAccountData,
    }),
    [
      clearHistory,
      clearNotifications,
      createSavedRoute,
      deleteHistoryEntry,
      deleteSavedRoute,
      personalData,
      markNotificationRead,
      notifications,
      preferences,
      recentHistory,
      recordHistory,
      refreshAccountData,
      resetPreferences,
      savedRoutes,
      syncError,
      syncing,
      t,
      updatePreferences,
      updateSavedRoute,
      user,
    ],
  );

  return (
    <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
  );
}
