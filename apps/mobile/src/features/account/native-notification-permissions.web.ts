import type { DevicePermissionStatus } from './permissions';

export async function readNativeNotificationPermission(): Promise<DevicePermissionStatus> {
  return 'unsupported';
}

export async function requestNativeNotificationPermission(): Promise<DevicePermissionStatus> {
  return 'unsupported';
}
