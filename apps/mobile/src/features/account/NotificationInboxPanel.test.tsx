import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { PersonalNotification } from '@unimovil/contracts';
import { translate } from '../../shared/i18n';
import {
  FALLBACK_PREFERENCES,
  PreferencesContext,
  type PreferencesContextValue,
} from '../../shared/preferences/PreferencesContext';
import { NotificationInboxPanel } from './NotificationInboxPanel';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const mockPush = jest.mocked(router.push);

const notification: PersonalNotification = {
  id: '11111111-1111-4111-8111-111111111111',
  category: 'general',
  eventType: 'notice_published',
  resourceType: 'notice',
  resourceId: 'notice-campus-1',
  createdAt: '2026-12-12T10:00:00.000Z',
  readAt: null,
};

async function renderInbox(overrides: Partial<PreferencesContextValue> = {}) {
  const markNotificationRead = jest.fn(async () => undefined);
  const clearNotifications = jest.fn(async () => undefined);
  const contextValue = {
    signedIn: true,
    preferences: FALLBACK_PREFERENCES,
    notifications: [notification],
    t: (key: Parameters<typeof translate>[1]) => translate('es', key),
    markNotificationRead,
    clearNotifications,
    ...overrides,
  } as unknown as PreferencesContextValue;
  const onError = jest.fn();
  const onNotice = jest.fn();

  const view = await render(
    <PreferencesContext.Provider value={contextValue}>
      <NotificationInboxPanel onError={onError} onNotice={onNotice} />
    </PreferencesContext.Provider>,
  );

  return { ...view, clearNotifications, markNotificationRead, onError, onNotice };
}

describe('NotificationInboxPanel (HU-064)', () => {
  beforeEach(() => mockPush.mockClear());

  it('marks an unread notification as read and opens only its public target', async () => {
    const { getByRole, getByText, markNotificationRead } = await renderInbox();

    const item = getByRole('button', { name: /Nuevo aviso del campus/ });
    expect(getByText('Sin leer')).toBeTruthy();
    expect(item.props.accessibilityLabel).toContain('Sin leer');
    expect(item.props.accessibilityLabel).toContain(
      new Date(notification.createdAt).toLocaleString('es-ES'),
    );
    await fireEvent.press(item);

    await waitFor(() =>
      expect(markNotificationRead).toHaveBeenCalledWith(notification.id),
    );
    expect(mockPush).toHaveBeenCalledWith('/notices?noticeId=notice-campus-1');
  });

  it('does not announce an already read item as unread', async () => {
    const view = await renderInbox({
      notifications: [{ ...notification, readAt: notification.createdAt }],
    });
    expect(view.queryByText('Sin leer')).toBeNull();
    expect(
      view.getByRole('button', { name: /Nuevo aviso del campus/ }).props
        .accessibilityLabel,
    ).not.toContain('Sin leer');
  });
  it('clears only through the explicit inbox action and reports the result', async () => {
    const { clearNotifications, getByRole, onNotice } = await renderInbox();

    await fireEvent.press(getByRole('button', { name: 'Vaciar avisos' }));

    await waitFor(() => expect(clearNotifications).toHaveBeenCalledTimes(1));
    expect(onNotice).toHaveBeenCalledWith('No tienes avisos nuevos.');
    expect(mockPush).not.toHaveBeenCalled();
  });
});
