import type { PersonalNotificationResourceType } from '@unimovil/contracts';

export interface DeviceNotificationPayload {
  title: string;
  body: string;
  notificationId: string;
  resourceType: PersonalNotificationResourceType;
  resourceId: string;
}

export async function showDeviceNotification(
  _payload: DeviceNotificationPayload,
): Promise<boolean> {
  return false;
}
