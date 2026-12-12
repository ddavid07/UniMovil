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
  const Notifications = await import('expo-notifications');
  const permission = await Notifications.getPermissionsAsync();
  if (
    !permission.granted &&
    permission.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return false;
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: payload.title,
      body: payload.body,
      sound: false,
      data: {
        notificationId: payload.notificationId,
        resourceType: payload.resourceType,
        resourceId: payload.resourceId,
      },
    },
    trigger: null,
  });
  return true;
}
