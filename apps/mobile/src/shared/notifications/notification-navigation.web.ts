import type { NotificationDataHandler } from './notification-navigation';

export function registerNotificationNavigation(
  handleData: NotificationDataHandler,
): () => void {
  const listener = (event: Event) => handleData((event as CustomEvent<unknown>).detail);
  window.addEventListener('unimovil:open-notification', listener);
  return () => window.removeEventListener('unimovil:open-notification', listener);
}
