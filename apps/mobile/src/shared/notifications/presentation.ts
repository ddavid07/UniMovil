import { Platform } from 'react-native';
import type { PersonalNotification, UserPreferences } from '@unimovil/contracts';
import type { TranslationKey } from '../i18n';
import { notificationCategoryEnabled, isWithinQuietHours } from './notification-policy';
import { showDeviceNotification } from './device-notification-platform';

const PRESENTED_IDS_KEY = 'unimovil.presented_notification_ids.v1';
const PRESENTATION_WINDOW_MS = 5 * 60 * 1000;
const MAX_STORED_IDS = 30;
let memoryPresentedIds: string[] = [];

export interface NotificationTextProvider {
  (key: TranslationKey): string;
}

async function readPresentedIds(): Promise<string[]> {
  try {
    if (Platform.OS === 'web') {
      const raw = window.localStorage.getItem(PRESENTED_IDS_KEY);
      return raw
        ? (JSON.parse(raw) as string[]).filter((id) => typeof id === 'string')
        : memoryPresentedIds;
    }
    const secureStore = await import('expo-secure-store');
    const raw = await secureStore.getItemAsync(PRESENTED_IDS_KEY);
    return raw
      ? (JSON.parse(raw) as string[]).filter((id) => typeof id === 'string')
      : memoryPresentedIds;
  } catch {
    return memoryPresentedIds;
  }
}

async function savePresentedIds(ids: string[]): Promise<void> {
  memoryPresentedIds = ids.slice(-MAX_STORED_IDS);
  const serialized = JSON.stringify(memoryPresentedIds);
  try {
    if (Platform.OS === 'web') {
      window.localStorage.setItem(PRESENTED_IDS_KEY, serialized);
      return;
    }
    const secureStore = await import('expo-secure-store');
    await secureStore.setItemAsync(PRESENTED_IDS_KEY, serialized);
  } catch {
    // Keep an in-memory duplicate guard if persistent device storage is unavailable.
  }
}

function getNotificationText(
  notification: PersonalNotification,
  translate: NotificationTextProvider,
): { title: string; body: string } {
  if (notification.eventType === 'incident_status_changed') {
    return {
      title: translate('notificationIncidentTitle'),
      body: translate('notificationIncidentBody'),
    };
  }
  return {
    title:
      notification.category === 'favorites'
        ? translate('notificationFavoriteTitle')
        : translate('notificationGeneralTitle'),
    body: translate('notificationNoticeBody'),
  };
}

export async function presentInboxNotification(
  notification: PersonalNotification,
  preferences: UserPreferences,
  translate: NotificationTextProvider,
  now: Date = new Date(),
): Promise<boolean> {
  if (
    notification.readAt ||
    !notificationCategoryEnabled(notification.category, preferences) ||
    isWithinQuietHours(preferences, now)
  ) {
    return false;
  }

  const createdAt = Date.parse(notification.createdAt);
  const age = now.getTime() - createdAt;
  if (!Number.isFinite(createdAt) || age < 0 || age > PRESENTATION_WINDOW_MS) {
    return false;
  }

  const presentedIds = await readPresentedIds();
  if (presentedIds.includes(notification.id)) return false;

  const text = getNotificationText(notification, translate);
  const presented = await showDeviceNotification({
    ...text,
    notificationId: notification.id,
    resourceType: notification.resourceType,
    resourceId: notification.resourceId,
  });
  if (!presented) return false;

  await savePresentedIds([...presentedIds, notification.id]);
  return true;
}
