import {
  StateBanner,
  confirmDiscard,
  classifyFailure,
  type Failure,
} from '../../shared/errors';
import { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  mobilityPriorities,
  userPreferencesPatchSchema,
  type DistanceUnit,
  type MobilityMode,
  type MobilityPriority,
  type SupportedLanguage,
  type TimeFormat,
} from '@unimovil/contracts';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import { colors } from '../../shared/theme';
import {
  devicePermissionsGateway,
  type DevicePermissionStatus,
  type DevicePermissionsSnapshot,
} from './permissions';

interface PreferencesPanelProps {
  signedIn: boolean;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

function ChoiceChip({
  label,
  selected,
  multiple = false,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  multiple?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
      testID={testID}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

function ToggleRow({
  label,
  checked,
  onPress,
  testID,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      aria-checked={checked}
      onPress={onPress}
      style={styles.toggleRow}
      testID={testID}
    >
      <Text style={styles.toggleLabel}>{label}</Text>
      <View style={[styles.badge, checked && styles.badgeActive]}>
        <Text style={[styles.badgeText, checked && styles.badgeTextActive]}>
          {checked ? '✓' : '○'}
        </Text>
      </View>
    </Pressable>
  );
}

function permissionStatusLabel(
  status: DevicePermissionStatus,
  t: ReturnType<typeof usePreferences>['t'],
): string {
  switch (status) {
    case 'granted':
      return t('permissionStatusGranted');
    case 'denied':
      return t('permissionStatusDenied');
    case 'blocked':
      return t('permissionStatusBlocked');
    case 'unsupported':
      return t('permissionStatusUnsupported');
    case 'undetermined':
    default:
      return t('permissionStatusUndetermined');
  }
}

export function PreferencesPanel({
  signedIn,
  onNotice,
  onError,
}: PreferencesPanelProps) {
  const {
    preferences,
    personalData,
    syncError,
    refreshAccountData,
    t,
    updatePreferences,
    resetPreferences,
  } = usePreferences();

  const [editingHours, setEditingHours] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  function reset(section: Parameters<typeof resetPreferences>[0]) {
    confirmDiscard(t, () => {
      setFailure(null);
      void resetPreferences(section)
        .then(() => {
          if (section === 'notifications') setEditingHours(false);
        })
        .catch((cause) => setFailure(classifyFailure(cause)));
    });
  }
  const [permissions, setPermissions] = useState<DevicePermissionsSnapshot>({
    location: 'undetermined',
    locationServicesEnabled: true,
    notifications: Platform.OS === 'web' ? 'undetermined' : 'unsupported',
  });
  const [quietStart, setQuietStart] = useState(preferences.quietHoursStart ?? '22:00');
  const [quietEnd, setQuietEnd] = useState(preferences.quietHoursEnd ?? '08:00');

  useEffect(() => {
    if (editingHours) return;
    setQuietStart(preferences.quietHoursStart ?? '22:00');
    setQuietEnd(preferences.quietHoursEnd ?? '08:00');
  }, [editingHours, preferences.quietHoursEnd, preferences.quietHoursStart]);

  const refreshPermissions = useCallback(async () => {
    const snapshot = await devicePermissionsGateway.readStatus();
    setPermissions(snapshot);
  }, []);

  useEffect(() => {
    void refreshPermissions();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshPermissions();
      }
    });
    return () => subscription.remove();
  }, [refreshPermissions]);

  async function savePatch(
    patch: Parameters<typeof updatePreferences>[0],
    successMessage?: string,
  ): Promise<void> {
    onError('');
    setFailure(null);
    const parsed = userPreferencesPatchSchema.safeParse(patch);
    if (!parsed.success) {
      onError(
        t(
          'quietHoursStart' in patch || 'quietHoursEnd' in patch
            ? 'quietHoursInvalid'
            : 'preferencesSaveFailed',
        ),
      );
      return;
    }
    try {
      await updatePreferences(parsed.data);
      if ('quietHoursStart' in patch || 'quietHoursEnd' in patch)
        setEditingHours(false);
      if (successMessage) onNotice(successMessage);
    } catch (cause) {
      setFailure(classifyFailure(cause));
    }
  }

  function toggleMobilityMode(mode: MobilityMode): void {
    const exists = preferences.preferredModes.includes(mode);
    const next = exists
      ? preferences.preferredModes.filter((item) => item !== mode)
      : [...preferences.preferredModes, mode];
    if (next.length === 0) {
      onError(t('preferredModeRequired'));
      return;
    }
    void savePatch({ preferredModes: next });
  }

  function priorityLabel(priority: MobilityPriority): string {
    if (priority === 'accessible') return t('mobilityPriorityAccessible');
    if (priority === 'fewest_transfers') return t('mobilityPriorityTransfers');
    return t('mobilityPriorityFastest');
  }

  return (
    <>
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('presentationTitle')}
          </Text>
          <Pressable
            accessibilityLabel={`${t('resetSection')} · ${t('presentationTitle')}`}
            accessibilityRole="button"
            onPress={() => reset('presentation')}
            style={styles.resetButton}
          >
            <Text style={styles.resetButtonText}>{t('resetSection')}</Text>
          </Pressable>
        </View>
        <Text style={styles.copy}>{t('presentationDescription')}</Text>

        <Text style={styles.label}>{t('languageLabel')}</Text>
        <View style={styles.chipRow}>
          {(
            [
              { id: 'es', label: t('languageSpanish') },
              { id: 'en', label: t('languageEnglish') },
            ] as const satisfies readonly { id: SupportedLanguage; label: string }[]
          ).map((item) => (
            <ChoiceChip
              key={item.id}
              label={item.label}
              selected={preferences.language === item.id}
              testID={`lang-option-${item.id}`}
              onPress={() => void savePatch({ language: item.id })}
            />
          ))}
        </View>

        <Text style={styles.label}>{t('distanceUnitLabel')}</Text>
        <View style={styles.chipRow}>
          {(
            [
              { id: 'metric', label: t('distanceMetric') },
              { id: 'imperial', label: t('distanceImperial') },
            ] as const satisfies readonly { id: DistanceUnit; label: string }[]
          ).map((item) => (
            <ChoiceChip
              key={item.id}
              label={item.label}
              selected={preferences.distanceUnit === item.id}
              testID={`unit-option-${item.id}`}
              onPress={() => void savePatch({ distanceUnit: item.id })}
            />
          ))}
        </View>

        <Text style={styles.label}>{t('timeFormatLabel')}</Text>
        <View style={styles.chipRow}>
          {(
            [
              { id: '24h', label: t('timeFormat24h') },
              { id: '12h', label: t('timeFormat12h') },
            ] as const satisfies readonly { id: TimeFormat; label: string }[]
          ).map((item) => (
            <ChoiceChip
              key={item.id}
              label={item.label}
              selected={preferences.timeFormat === item.id}
              testID={`time-option-${item.id}`}
              onPress={() => void savePatch({ timeFormat: item.id })}
            />
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('permissionsTitle')}
          </Text>
          <Pressable
            accessibilityLabel={t('permissionRefresh')}
            accessibilityRole="button"
            onPress={() => void refreshPermissions()}
            style={styles.resetButton}
          >
            <Text style={styles.resetButtonText}>{t('permissionRefresh')}</Text>
          </Pressable>
        </View>

        <View style={styles.permissionBox} testID="location-permission-card">
          <Text style={styles.label}>{t('locationPermissionName')}</Text>
          <Text style={styles.statusText}>
            {permissionStatusLabel(permissions.location, t)}
            {!permissions.locationServicesEnabled
              ? ` · ${t('permissionLocationServicesDisabled')}`
              : ''}
          </Text>
          <Text style={styles.explanation}>{t('permissionLocationPurpose')}</Text>
          <View style={styles.actionRow}>
            <Pressable
              accessibilityLabel={t('permissionRequestLocation')}
              accessibilityRole="button"
              onPress={() =>
                void devicePermissionsGateway
                  .requestLocationPermission()
                  .then(() => refreshPermissions())
              }
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>
                {t('permissionRequestLocation')}
              </Text>
            </Pressable>
            {Platform.OS !== 'web' ? (
              <Pressable
                accessibilityLabel={t('openDeviceSettings')}
                accessibilityRole="button"
                onPress={() =>
                  void devicePermissionsGateway
                    .openSettings()
                    .catch(() => onError(t('openSettingsFailed')))
                }
                style={styles.resetButton}
              >
                <Text style={styles.resetButtonText}>{t('openDeviceSettings')}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.permissionBox} testID="notifications-permission-card">
          <Text style={styles.label}>{t('notificationsPermissionName')}</Text>
          <Text style={styles.statusText}>
            {permissionStatusLabel(permissions.notifications, t)}
          </Text>
          <Text style={styles.explanation}>{t('permissionNotificationPurpose')}</Text>
          {permissions.notifications !== 'unsupported' ? (
            <Pressable
              accessibilityLabel={t('permissionRequestNotifications')}
              accessibilityRole="button"
              onPress={() =>
                void devicePermissionsGateway
                  .requestNotificationPermission()
                  .then(() => refreshPermissions())
              }
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>
                {t('permissionRequestNotifications')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {signedIn ? (
        <>
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                {t('mobilityPrefsTitle')}
              </Text>
              <Pressable
                accessibilityLabel={`${t('resetSection')} · ${t('mobilityPrefsTitle')}`}
                accessibilityRole="button"
                onPress={() => reset('mobility')}
                style={styles.resetButton}
              >
                <Text style={styles.resetButtonText}>{t('resetSection')}</Text>
              </Pressable>
            </View>
            <Text style={styles.explanation}>{t('mobilityPrefsNote')}</Text>

            <Text style={styles.label}>{t('mobilityModesLabel')}</Text>
            <View style={styles.chipRow}>
              <ChoiceChip
                multiple
                label={t('routeModeWalk')}
                selected={preferences.preferredModes.includes('walking')}
                onPress={() => toggleMobilityMode('walking')}
              />
              <ChoiceChip
                multiple
                label={t('routeModeBus')}
                selected={preferences.preferredModes.includes('transit')}
                onPress={() => toggleMobilityMode('transit')}
              />
            </View>

            <Text style={styles.label}>{t('mobilityPriorityLabel')}</Text>
            <View style={styles.chipRow}>
              {mobilityPriorities.map((priority) => (
                <ChoiceChip
                  key={priority}
                  label={priorityLabel(priority)}
                  selected={preferences.mobilityPriority === priority}
                  onPress={() => void savePatch({ mobilityPriority: priority })}
                />
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                {t('notificationPrefsTitle')}
              </Text>
              <Pressable
                accessibilityLabel={`${t('resetSection')} · ${t('notificationPrefsTitle')}`}
                accessibilityRole="button"
                onPress={() => reset('notifications')}
                style={styles.resetButton}
              >
                <Text style={styles.resetButtonText}>{t('resetSection')}</Text>
              </Pressable>
            </View>

            <ToggleRow
              label={t('notifyFavoritesLabel')}
              checked={preferences.notifyFavorites}
              onPress={() =>
                void savePatch({ notifyFavorites: !preferences.notifyFavorites })
              }
            />
            <ToggleRow
              label={t('notifyOwnIncidentsLabel')}
              checked={preferences.notifyOwnIncidents}
              onPress={() =>
                void savePatch({
                  notifyOwnIncidents: !preferences.notifyOwnIncidents,
                })
              }
            />
            <ToggleRow
              label={t('notifyGeneralAlertsLabel')}
              checked={preferences.notifyGeneralAlerts}
              onPress={() =>
                void savePatch({
                  notifyGeneralAlerts: !preferences.notifyGeneralAlerts,
                })
              }
            />
            <ToggleRow
              label={t('quietHoursEnableLabel')}
              checked={preferences.quietHoursEnabled}
              onPress={() =>
                void savePatch({
                  quietHoursEnabled: !preferences.quietHoursEnabled,
                  quietHoursStart: quietStart,
                  quietHoursEnd: quietEnd,
                })
              }
            />

            <View style={styles.quietRow}>
              <View style={styles.quietField}>
                <Text style={styles.explanation}>{t('quietHoursStartLabel')}</Text>
                <TextInput
                  accessibilityLabel={t('quietHoursStartLabel')}
                  onChangeText={(value) => {
                    setEditingHours(true);
                    setQuietStart(value);
                  }}
                  placeholder="22:00"
                  style={styles.input}
                  value={quietStart}
                />
              </View>
              <View style={styles.quietField}>
                <Text style={styles.explanation}>{t('quietHoursEndLabel')}</Text>
                <TextInput
                  accessibilityLabel={t('quietHoursEndLabel')}
                  onChangeText={(value) => {
                    setEditingHours(true);
                    setQuietEnd(value);
                  }}
                  placeholder="08:00"
                  style={styles.input}
                  value={quietEnd}
                />
              </View>
            </View>
            <Pressable
              accessibilityLabel={t('saveQuietHours')}
              accessibilityRole="button"
              onPress={() =>
                void savePatch(
                  {
                    quietHoursEnabled: preferences.quietHoursEnabled,
                    quietHoursStart: quietStart.trim(),
                    quietHoursEnd: quietEnd.trim(),
                  },
                  t('quietHoursSaved'),
                )
              }
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>{t('saveQuietHours')}</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {t('personalDataTitle')}
            </Text>
            <ToggleRow
              label={t('privacyHistoryToggle')}
              checked={preferences.saveRecentHistory}
              onPress={() =>
                void savePatch({ saveRecentHistory: !preferences.saveRecentHistory })
              }
            />
            {personalData ? (
              <View style={styles.dataSummary}>
                <Text style={styles.copy}>
                  Favoritos: {personalData.counts.favorites} · Rutas guardadas:{' '}
                  {personalData.counts.savedRoutes} · Historial reciente:{' '}
                  {personalData.counts.recentHistory} · Incidencias:{' '}
                  {personalData.counts.ownIncidents}
                </Text>
                {personalData.purposes.map((item) => (
                  <Text key={item.category} style={styles.explanation}>
                    • {item.purpose} ({item.retention})
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        </>
      ) : null}

      {failure || syncError ? (
        <StateBanner
          state={failure || syncError || 'unknown'}
          onRetry={failure ? undefined : refreshAccountData}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', flex: 1 },
  copy: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  label: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  explanation: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
  },
  chipSelected: { borderColor: colors.universityRed, backgroundColor: '#F2E3E7' },
  chipText: { color: colors.muted, fontSize: 12 },
  chipTextSelected: { color: colors.universityRedDark, fontWeight: '700' },
  permissionBox: {
    gap: 6,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.canvas,
  },
  statusText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  secondaryButton: {
    minHeight: 36,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#F2E3E7',
  },
  secondaryButtonText: {
    color: colors.universityRedDark,
    fontSize: 12,
    fontWeight: '700',
  },
  resetButton: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resetButtonText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  toggleRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  toggleLabel: { flex: 1, color: colors.ink, fontSize: 13 },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  badgeActive: {
    borderColor: colors.universityRed,
    backgroundColor: '#F2E3E7',
  },
  badgeText: { color: colors.muted, fontWeight: '800' },
  badgeTextActive: { color: colors.universityRedDark },
  quietRow: { flexDirection: 'row', gap: 10 },
  quietField: { flex: 1, gap: 4 },
  input: {
    minHeight: 40,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.canvas,
    color: colors.ink,
  },
  dataSummary: { gap: 4, paddingTop: 4 },
  syncError: {
    padding: 10,
    borderRadius: 10,
    color: colors.error,
    backgroundColor: '#FCE8EC',
    fontSize: 12,
  },
});
