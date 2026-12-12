import type { PersonalNotificationResourceType } from '@unimovil/contracts';

export interface DeviceNotificationPayload {
  title: string;
  body: string;
  notificationId: string;
  resourceType: PersonalNotificationResourceType;
  resourceId: string;
}

export async function showDeviceNotification(
  payload: DeviceNotificationPayload,
): Promise<boolean> {
  if (
    typeof globalThis.Notification === 'undefined' ||
    globalThis.Notification.permission !== 'granted'
  ) {
    return false;
  }

  const notification = new globalThis.Notification(payload.title, {
    body: payload.body,
    tag: `${payload.resourceType}:${payload.resourceId}`,
    data: {
      notificationId: payload.notificationId,
      resourceType: payload.resourceType,
      resourceId: payload.resourceId,
    },
  });
  notification.onclick = () => {
    window.focus();
    window.dispatchEvent(
      new CustomEvent('unimovil:open-notification', { detail: notification.data }),
    );
    notification.close();
  };
  return true;
}
