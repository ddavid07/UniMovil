import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { DevicePermissionStatus } from './permissions';

function toPermissionStatus(permission: Notifications.NotificationPermissionsStatus) {
  if (
    permission.granted ||
    permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return 'granted' satisfies DevicePermissionStatus;
  }
  return permission.canAskAgain ? 'undetermined' : 'blocked';
}

export async function readNativeNotificationPermission(): Promise<DevicePermissionStatus> {
  return toPermissionStatus(await Notifications.getPermissionsAsync());
}

export async function requestNativeNotificationPermission(): Promise<DevicePermissionStatus> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Avisos de UniMovil',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 180, 90, 180],
      lightColor: '#b71234',
    });
  }
  const permission = await Notifications.requestPermissionsAsync();
  if (
    permission.granted ||
    permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return 'granted';
  }
  return permission.canAskAgain ? 'denied' : 'blocked';
}
