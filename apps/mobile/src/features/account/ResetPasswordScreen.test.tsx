import { Alert } from 'react-native';
import { router } from 'expo-router';
import { act, fireEvent, render } from '@testing-library/react-native';
import { PreferencesProvider } from '../../shared/preferences/PreferencesProvider';
import { ResetPasswordScreen } from './ResetPasswordScreen';

const mockUpdatePassword = jest.fn<Promise<void>, [string | null, string]>();
const mockRequest = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
    push: jest.fn(),
  },
}));

jest.mock('./AuthProvider', () => ({
  useAuth: () => ({
    user: null,
    request: mockRequest,
    updatePassword: mockUpdatePassword,
  }),
}));

describe('ResetPasswordScreen (HU-004, HU-094, HU-095, HU-100)', () => {
  beforeEach(() => {
    mockUpdatePassword.mockReset();
    jest.mocked(router.replace).mockReset();
  });

  it('validates minimum length and confirmation match with >= 12px AA tokens', async () => {
    const view = await render(
      <PreferencesProvider>
        <ResetPasswordScreen />
      </PreferencesProvider>,
    );

    const serialized = JSON.stringify(view.toJSON());
    const fontSizes = Array.from(
      serialized.matchAll(/"fontSize":(\d+(?:\.\d+)?)/g),
      (match) => Number(match[1]),
    );
    expect(Math.min(...fontSizes)).toBeGreaterThanOrEqual(12);

    await fireEvent.changeText(view.getByLabelText('Nueva contraseña'), 'short');
    await fireEvent.changeText(
      view.getByLabelText('Confirmar nueva contraseña'),
      'short',
    );
    await fireEvent.press(view.getByTestId('reset-password-submit'));
    expect(
      view.getByText('La contraseña debe tener al menos 12 caracteres.'),
    ).toBeTruthy();

    await fireEvent.changeText(
      view.getByLabelText('Nueva contraseña'),
      'ValidPassword-123!',
    );
    await fireEvent.changeText(
      view.getByLabelText('Confirmar nueva contraseña'),
      'DifferentPassword-123!',
    );
    await fireEvent.press(view.getByTestId('reset-password-submit'));
    expect(view.getByText('Las contraseñas no coinciden.')).toBeTruthy();
    expect(mockUpdatePassword).not.toHaveBeenCalled();
  });

  it('protects unsaved draft on back navigation and submits recoverable retry on network error', async () => {
    mockUpdatePassword
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(undefined);

    const view = await render(
      <PreferencesProvider>
        <ResetPasswordScreen />
      </PreferencesProvider>,
    );

    await fireEvent.changeText(
      view.getByLabelText('Nueva contraseña'),
      'ValidPassword-123!',
    );
    await fireEvent.changeText(
      view.getByLabelText('Confirmar nueva contraseña'),
      'ValidPassword-123!',
    );

    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await fireEvent.press(view.getByTestId('reset-password-back-account'));
    expect(alertSpy).toHaveBeenCalledWith(
      '¿Descartar los cambios sin guardar?',
      undefined,
      expect.any(Array),
    );
    expect(router.replace).not.toHaveBeenCalled();

    await fireEvent.press(view.getByTestId('reset-password-submit'));
    expect(await view.findByTestId('state-network')).toBeTruthy();
    expect(view.getAllByDisplayValue('ValidPassword-123!')).toHaveLength(2);

    await act(async () => {
      fireEvent.press(view.getByRole('button', { name: 'Reintentar' }));
    });
    expect(mockUpdatePassword).toHaveBeenCalledTimes(2);
    expect(
      await view.findByText(
        'La contraseña se ha actualizado. Ya puedes iniciar sesión.',
      ),
    ).toBeTruthy();
  });
});
