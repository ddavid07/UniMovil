import { SurfaceCard } from '../../shared/ui';
import { useState } from 'react';
import { StateBanner, classifyFailure, type Failure } from '../../shared/errors';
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

export function NotificationInboxPanel({ onNotice }: NotificationInboxPanelProps) {
  const [failure, setFailure] = useState<Failure | null>(null);
  const {
    syncError,
    syncing,
    notifications,
    preferences,
    t,
    markNotificationRead,
    clearNotifications,
  } = usePreferences();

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
      setFailure(null);
      try {
        await markNotificationRead(notification.id);
      } catch (cause) {
        setFailure(classifyFailure(cause));
      }
    }
    router.push(
      getNotificationHref(notification.resourceType, notification.resourceId) as Href,
    );
  }

  async function clearInbox(): Promise<void> {
    setFailure(null);
    try {
      await clearNotifications();
      onNotice(t('notificationInboxEmpty'));
    } catch (cause) {
      setFailure(classifyFailure(cause));
    }
  }

  return (
    <SurfaceCard style={styles.card}>
      {failure ? <StateBanner state={failure} /> : null}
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
        syncError || syncing ? null : (
          <StateBanner state="empty" message={t('notificationInboxEmpty')} />
        )
      ) : (
        notifications.map((notification) => {
          const date = new Date(notification.createdAt).toLocaleString(
            preferences.language === 'es' ? 'es-ES' : 'en-GB',
          );
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${notification.readAt ? '' : t('notificationUnread') + '. '}${getTitle(notification)}. ${getText(notification)} ${date}`}
              key={notification.id}
              onPress={() => void openNotification(notification)}
              style={[styles.item, !notification.readAt && styles.unreadItem]}
            >
              {!notification.readAt && (
                <Text style={styles.unreadLabel}>{t('notificationUnread')}</Text>
              )}
              <Text style={styles.itemTitle}>{getTitle(notification)}</Text>
              <Text style={styles.copy}>{getText(notification)}</Text>
              <Text style={styles.date}>{date}</Text>
            </Pressable>
          );
        })
      )}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    borderColor: colors.divider,
    borderWidth: 1,
    gap: 12,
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
    minHeight: 44,
    justifyContent: 'center',
    borderColor: colors.controlBorder,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  clearButtonText: { color: colors.dangerText, fontSize: 13, fontWeight: '700' },
  item: { borderRadius: 10, gap: 5, padding: 11 },
  unreadLabel: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  unreadItem: {
    backgroundColor: colors.primarySoft,
    borderLeftColor: colors.primary,
    borderLeftWidth: 3,
  },
  itemTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  date: { color: colors.muted, fontSize: 12 },
});
