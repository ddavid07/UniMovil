import * as Notifications from 'expo-notifications';
import type { NotificationDataHandler } from './notification-navigation';

export function registerNotificationNavigation(
  handleData: NotificationDataHandler,
): () => void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => handleData(response.notification.request.content.data),
  );
  void Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      if (response) {
        handleData(response.notification.request.content.data);
        return Notifications.clearLastNotificationResponseAsync();
      }
      return undefined;
    })
    .catch(() => undefined);

  return () => subscription.remove();
}
