import { useCallback, useEffect, useState } from 'react';
import { router, type Href } from 'expo-router';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type {
  NotificationPlatform,
  NotificationsInboxResponse,
  RegisteredNotificationDevice,
  UserNotificationEvent,
} from '@unimovil/contracts';
import { useAuth } from './AuthProvider';
import { devicePermissionsGateway, type DevicePermissionStatus } from './permissions';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import { loadOrCreateInstallationId } from '../../shared/preferences/storage';
import { colors } from '../../shared/theme';

interface NotificationsInboxPanelProps {
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}

function currentPlatform(): NotificationPlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

function defaultDeviceLabel(): string {
  if (Platform.OS === 'web') return 'Navegador web';
  if (Platform.OS === 'ios') return 'Dispositivo iOS';
  return 'Dispositivo Android';
}

export function NotificationsInboxPanel({
  onError,
  onNotice,
}: NotificationsInboxPanelProps) {
  const { user, request } = useAuth();
  const userId = user?.id ?? null;
  const { t } = usePreferences();
  const [items, setItems] = useState<readonly UserNotificationEvent[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [devices, setDevices] = useState<readonly RegisteredNotificationDevice[]>([]);
  const [installationId, setInstallationId] = useState<string | null>(null);

  const loadInboxAndDevices = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setUnreadCount(0);
      setDevices([]);
      return;
    }

    try {
      const [instId, inboxRes, devicesRes] = await Promise.all([
        loadOrCreateInstallationId(),
        request('/me/notifications'),
        request('/me/devices'),
      ]);
      setInstallationId(instId);

      const inboxJson = (await inboxRes.json()) as Partial<NotificationsInboxResponse>;
      const nextItems = Array.isArray(inboxJson.items) ? inboxJson.items : [];
      setItems(nextItems);
      setUnreadCount(
        typeof inboxJson.unreadCount === 'number'
          ? inboxJson.unreadCount
          : nextItems.filter((item) => item.readAt === null).length,
      );

      const devicesJson = (await devicesRes.json()) as {
        devices?: RegisteredNotificationDevice[];
      };
      const nextDevices = Array.isArray(devicesJson.devices) ? devicesJson.devices : [];
      setDevices(nextDevices);

      // Automatically propagate OS/browser permission revocation to the server registry (HU-007, HU-063.4).
      const matchingDevice = nextDevices.find(
        (device) => device.installationId === instId,
      );
      if (matchingDevice && matchingDevice.permissionStatus === 'granted') {
        const liveSnapshot = await devicePermissionsGateway.readStatus();
        if (liveSnapshot.notifications !== 'granted') {
          const syncedRes = await request('/me/devices', {
            method: 'PUT',
            body: JSON.stringify({
              installationId: instId,
              platform: currentPlatform(),
              permissionStatus: liveSnapshot.notifications,
              label: matchingDevice.label ?? defaultDeviceLabel(),
            }),
          });
          const syncedJson = (await syncedRes.json()) as {
            device?: RegisteredNotificationDevice;
          };
          if (syncedJson.device) {
            setDevices((current) =>
              current.map((item) =>
                item.id === syncedJson.device!.id ? syncedJson.device! : item,
              ),
            );
          }
        }
      }
    } catch {
      // Keep account screen usable if notification endpoints are unreachable offline.
    }
  }, [request, userId]);

  useEffect(() => {
    void loadInboxAndDevices();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void loadInboxAndDevices();
      }
    });
    return () => subscription.remove();
  }, [loadInboxAndDevices]);

  async function syncCurrentDevice(): Promise<void> {
    onError('');
    try {
      const [instId, permSnapshot] = await Promise.all([
        installationId ? Promise.resolve(installationId) : loadOrCreateInstallationId(),
        devicePermissionsGateway.readStatus(),
      ]);
      setInstallationId(instId);

      const response = await request('/me/devices', {
        method: 'PUT',
        body: JSON.stringify({
          installationId: instId,
          platform: currentPlatform(),
          permissionStatus: permSnapshot.notifications as DevicePermissionStatus,
          label: defaultDeviceLabel(),
        }),
      });
      const data = (await response.json()) as { device?: RegisteredNotificationDevice };
      if (data.device) {
        setDevices((current) => {
          const exists = current.some((item) => item.id === data.device!.id);
          return exists
            ? current.map((item) => (item.id === data.device!.id ? data.device! : item))
            : [data.device!, ...current];
        });
      }
      onNotice('Estado de permisos de este dispositivo sincronizado.');
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo sincronizar el dispositivo.',
      );
    }
  }

  async function revokeDevice(deviceId: string): Promise<void> {
    onError('');
    try {
      const response = await request(`/me/devices/${deviceId}/revoke`, {
        method: 'POST',
      });
      const data = (await response.json()) as { device?: RegisteredNotificationDevice };
      if (data.device) {
        setDevices((current) =>
          current.map((item) => (item.id === deviceId ? data.device! : item)),
        );
      }
      onNotice('Dispositivo revocado.');
    } catch (cause) {
      onError(
        cause instanceof Error ? cause.message : 'No se pudo revocar el dispositivo.',
      );
    }
  }

  async function deleteDevice(deviceId: string): Promise<void> {
    onError('');
    try {
      await request(`/me/devices/${deviceId}`, { method: 'DELETE' });
      setDevices((current) => current.filter((item) => item.id !== deviceId));
    } catch (cause) {
      onError(
        cause instanceof Error ? cause.message : 'No se pudo eliminar el dispositivo.',
      );
    }
  }

  async function markItemRead(eventId: string): Promise<void> {
    try {
      const response = await request(`/me/notifications/${eventId}/read`, {
        method: 'PATCH',
      });
      const data = (await response.json()) as { notification?: UserNotificationEvent };
      if (data.notification) {
        setItems((current) => {
          const next = current.map((item) =>
            item.id === eventId ? data.notification! : item,
          );
          setUnreadCount(next.filter((item) => item.readAt === null).length);
          return next;
        });
      }
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo actualizar la notificación.',
      );
    }
  }

  async function openNotificationTarget(item: UserNotificationEvent): Promise<void> {
    if (!item.readAt) {
      await markItemRead(item.id);
    }
    router.push(item.deepLinkPath as Href);
  }

  async function markAllRead(): Promise<void> {
    onError('');
    try {
      await request('/me/notifications/read-all', { method: 'POST' });
      const nowIso = new Date().toISOString();
      setItems((current) =>
        current.map((item) => ({ ...item, readAt: item.readAt ?? nowIso })),
      );
      setUnreadCount(0);
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message
          : 'No se pudieron marcar los avisos como leídos.',
      );
    }
  }

  async function removeNotification(eventId: string): Promise<void> {
    onError('');
    try {
      await request(`/me/notifications/${eventId}`, { method: 'DELETE' });
      setItems((current) => {
        const next = current.filter((item) => item.id !== eventId);
        setUnreadCount(next.filter((item) => item.readAt === null).length);
        return next;
      });
    } catch (cause) {
      onError(
        cause instanceof Error ? cause.message : 'No se pudo eliminar la notificación.',
      );
    }
  }

  return (
    <>
      <View style={styles.card} testID="notifications-inbox-panel">
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('notificationsInboxTitle')}
            {unreadCount > 0 ? ` (${unreadCount})` : ''}
          </Text>
          {unreadCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void markAllRead()}
              style={styles.outlineButton}
              testID="mark-all-notifications-read"
            >
              <Text style={styles.outlineButtonText}>
                {t('notificationsMarkAllRead')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.explanation}>{t('notificationsInboxSubtitle')}</Text>

        {items.length === 0 ? (
          <Text style={styles.copy}>{t('notificationsInboxEmpty')}</Text>
        ) : (
          items.map((item) => (
            <View
              key={item.id}
              style={[styles.eventBox, !item.readAt && styles.eventBoxUnread]}
              testID={`notification-event-${item.id}`}
            >
              <Text style={styles.reasonText}>{item.reasonLabel}</Text>
              <Text style={styles.eventTitle}>{item.title}</Text>
              <Text style={styles.copy}>{item.body}</Text>
              <Text style={styles.metaText}>
                {item.createdAt.slice(0, 10)} ·{' '}
                {item.deliveryStatus === 'suppressed_quiet_hours'
                  ? t('notificationsSuppressedQuietHours')
                  : t('notificationsInAppChannelNote')}
              </Text>
              <View style={styles.actionsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void openNotificationTarget(item)}
                  style={styles.primaryAction}
                  testID={`open-notification-${item.id}`}
                >
                  <Text style={styles.primaryActionText}>
                    {t('notificationsOpenTarget')}
                  </Text>
                </Pressable>
                {!item.readAt ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void markItemRead(item.id)}
                    style={styles.outlineButton}
                  >
                    <Text style={styles.outlineButtonText}>
                      {t('notificationsMarkRead')}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void removeNotification(item.id)}
                  style={styles.dangerButton}
                >
                  <Text style={styles.dangerButtonText}>{t('deleteAction')}</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.card} testID="registered-devices-panel">
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('registeredDevicesTitle')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void syncCurrentDevice()}
            style={styles.primaryAction}
            testID="sync-current-device-button"
          >
            <Text style={styles.primaryActionText}>{t('syncCurrentDeviceAction')}</Text>
          </Pressable>
        </View>

        {devices.length === 0 ? (
          <Text style={styles.copy}>{t('registeredDevicesEmpty')}</Text>
        ) : (
          devices.map((device) => (
            <View key={device.id} style={styles.deviceRow}>
              <View style={styles.deviceCopy}>
                <Text style={styles.eventTitle}>
                  {device.label ?? device.platform.toUpperCase()} · {device.platform}
                </Text>
                <Text style={styles.metaText}>
                  Permiso: {device.permissionStatus} ·{' '}
                  {device.active ? 'Activo' : 'Revocado / inactivo'} · Caduca:{' '}
                  {device.expiresAt.slice(0, 10)}
                  {device.tokenHint ? ` · Token ${device.tokenHint}` : ''}
                </Text>
              </View>
              <View style={styles.actionsRow}>
                {device.active ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void revokeDevice(device.id)}
                    style={styles.outlineButton}
                    testID={`revoke-device-${device.id}`}
                  >
                    <Text style={styles.outlineButtonText}>
                      {t('revokeDeviceAction')}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void deleteDevice(device.id)}
                  style={styles.dangerButton}
                >
                  <Text style={styles.dangerButtonText}>{t('deleteAction')}</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </View>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', flex: 1 },
  copy: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  explanation: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  eventBox: {
    gap: 5,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.canvas,
  },
  eventBoxUnread: {
    borderColor: colors.universityRed,
    backgroundColor: '#FDF7F8',
  },
  reasonText: {
    color: colors.universityRedDark,
    fontSize: 11,
    fontWeight: '800',
  },
  eventTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  metaText: { color: colors.muted, fontSize: 11 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  primaryAction: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: '#F2E3E7',
  },
  primaryActionText: {
    color: colors.universityRedDark,
    fontSize: 12,
    fontWeight: '700',
  },
  outlineButton: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
  },
  outlineButtonText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  dangerButton: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: '#FCE8EC',
  },
  dangerButtonText: { color: colors.error, fontSize: 11, fontWeight: '800' },
  deviceRow: {
    gap: 6,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  deviceCopy: { gap: 2 },
});
