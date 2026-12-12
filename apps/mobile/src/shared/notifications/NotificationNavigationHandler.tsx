import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { getNotificationHref, getNotificationTarget } from './notification-routing';
import { registerNotificationNavigation } from './notification-navigation';

let lastOpenedNotification: { key: string; timestamp: number } | null = null;

function routeFromNotificationData(data: unknown): void {
  const target = getNotificationTarget(data);
  if (!target) return;
  const key = `${target.resourceType}:${target.resourceId}`;
  const now = Date.now();
  if (
    lastOpenedNotification?.key === key &&
    now - lastOpenedNotification.timestamp < 1500
  ) {
    return;
  }
  lastOpenedNotification = { key, timestamp: now };
  router.push(getNotificationHref(target.resourceType, target.resourceId) as Href);
}

export function NotificationNavigationHandler() {
  useEffect(() => {
    return registerNotificationNavigation(routeFromNotificationData);
  }, []);

  return null;
}
