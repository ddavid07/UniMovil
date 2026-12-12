import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PersonalNotification } from '@unimovil/contracts';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import { getNotificationHref } from '../../shared/notifications/notification-routing';
import { colors } from '../../shared/theme';

interface NotificationInboxPanelProps {
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}

export function NotificationInboxPanel({
  onError,
  onNotice,
}: NotificationInboxPanelProps) {
  const { notifications, preferences, t, markNotificationRead, clearNotifications } =
    usePreferences();

  function getText(notification: PersonalNotification): string {
    if (notification.eventType === 'incident_status_changed') {
      return t('notificationIncidentBody');
    }
    return t('notificationNoticeBody');
  }

  function getTitle(notification: PersonalNotification): string {
    if (notification.eventType === 'incident_status_changed') {
      return t('notificationIncidentTitle');
    }
    return notification.category === 'favorites'
      ? t('notificationFavoriteTitle')
      : t('notificationGeneralTitle');
  }

  async function openNotification(notification: PersonalNotification): Promise<void> {
    if (!notification.readAt) {
      try {
        await markNotificationRead(notification.id);
      } catch (cause) {
        onError(cause instanceof Error ? cause.message : t('notificationReadFailed'));
      }
    }
    router.push(
      getNotificationHref(notification.resourceType, notification.resourceId) as Href,
    );
  }

  async function clearInbox(): Promise<void> {
    try {
      await clearNotifications();
      onNotice(t('notificationInboxEmpty'));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : t('notificationClearFailed'));
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('notificationInboxTitle')}
        </Text>
        {notifications.length > 0 ? (
          <Pressable
            accessibilityLabel={t('clearNotificationsAction')}
            accessibilityRole="button"
            onPress={() => void clearInbox()}
            style={styles.clearButton}
          >
            <Text style={styles.clearButtonText}>{t('clearNotificationsAction')}</Text>
          </Pressable>
        ) : null}
      </View>
      {notifications.length === 0 ? (
        <Text style={styles.copy}>{t('notificationInboxEmpty')}</Text>
      ) : (
        notifications.map((notification) => {
          const date = new Date(notification.createdAt).toLocaleString(
            preferences.language === 'es' ? 'es-ES' : 'en-GB',
          );
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${getTitle(notification)}. ${getText(notification)} ${date}`}
              key={notification.id}
              onPress={() => void openNotification(notification)}
              style={[styles.item, !notification.readAt && styles.unreadItem]}
            >
              <Text style={styles.itemTitle}>{getTitle(notification)}</Text>
              <Text style={styles.copy}>{getText(notification)}</Text>
              <Text style={styles.date}>{date}</Text>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
    padding: 18,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
  title: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  clearButton: {
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  clearButtonText: { color: colors.universityRed, fontSize: 13, fontWeight: '700' },
  item: { borderRadius: 10, gap: 5, padding: 11 },
  unreadItem: {
    backgroundColor: colors.canvas,
    borderLeftColor: colors.universityRed,
    borderLeftWidth: 3,
  },
  itemTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  date: { color: colors.muted, fontSize: 12 },
});
