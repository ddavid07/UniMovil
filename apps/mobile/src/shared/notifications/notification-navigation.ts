export type NotificationDataHandler = (data: unknown) => void;

export function registerNotificationNavigation(
  _handleData: NotificationDataHandler,
): () => void {
  return () => undefined;
}
