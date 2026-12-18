import { router } from 'expo-router';
import { Linking, Platform, Pressable } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import appConfig from '../../../app.json';
import {
  PreferencesProvider,
  usePreferences,
} from '../../shared/preferences/PreferencesProvider';
import {
  loadLocalPresentationPreferences,
  saveLocalPresentationPreferences,
} from '../../shared/preferences/storage';
import type { ArtifactReleaseMetadata } from '../../shared/version-info';
import { HelpScreen } from './HelpScreen';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
  },
}));

const mockRequest = jest.fn();

jest.mock('../account/AuthProvider', () => ({
  useAuth: () => ({
    user: null,
    request: mockRequest,
  }),
}));

function LanguageSwitchTrigger() {
  const { updatePreferences } = usePreferences();
  return (
    <Pressable
      testID="test-switch-en"
      onPress={() => void updatePreferences({ language: 'en' })}
    />
  );
}

describe('HelpScreen and upgrade data preservation (HU-096, HU-098)', () => {
  afterEach(async () => {
    await saveLocalPresentationPreferences({
      language: 'es',
      distanceUnit: 'metric',
      timeFormat: '24h',
    });
  });

  it('renders artifact version, FAQ disclosures, unconfigured support notice and bundled release notes', async () => {
    const screen = await render(
      <PreferencesProvider>
        <HelpScreen />
      </PreferencesProvider>,
    );

    expect(screen.getByTestId('installed-app-version').props.children.join('')).toBe(
      `UniMovil v${appConfig.expo.version}`,
    );
    expect(screen.getByTestId('release-stage-notice').props.children).toBe(
      'Compilación candidata de desarrollo (no publicada en tiendas)',
    );

    expect(screen.getByText(/El mapa base no funciona offline/)).toBeTruthy();
    expect(
      screen.getByText(/Las llegadas de autobús no son en tiempo real/),
    ).toBeTruthy();
    expect(
      screen.getByText(/No se certifican rutas accesibles sin datos confirmados/),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /Las notificaciones no se entregan remotamente ni en segundo plano/,
      ),
    ).toBeTruthy();

    expect(screen.getByTestId('support-unconfigured-notice')).toBeTruthy();
    expect(screen.queryByTestId('open-support-channel')).toBeNull();
    expect(
      screen.getByText(/nunca incluyas contraseñas, tokens de sesión ni credenciales/i),
    ).toBeTruthy();

    expect(
      screen.getByText(`Versión ${appConfig.expo.version} · 2026-12-13`),
    ).toBeTruthy();
    expect(screen.getByTestId('release-data-preservation').props.children).toMatch(
      /conservan el perfil, los favoritos, las preferencias/i,
    );
  });

  it('toggles FAQ item expansion with accessible expanded state and hides decorative icons', async () => {
    const screen = await render(
      <PreferencesProvider>
        <HelpScreen />
      </PreferencesProvider>,
    );

    const firstQuestionButton = screen.getByRole('button', {
      name: '¿Cómo consulto el mapa, la búsqueda y qué funciona sin conexión?',
    });
    expect(firstQuestionButton.props.accessibilityState).toEqual({ expanded: true });
    expect(screen.queryByText('+')).toBeNull();

    await act(async () => {
      fireEvent.press(firstQuestionButton);
    });

    expect(
      screen.getByRole('button', {
        name: '¿Cómo consulto el mapa, la búsqueda y qué funciona sin conexión?',
      }).props.accessibilityState,
    ).toEqual({ expanded: false });
    expect(screen.queryByText(/El mapa base no funciona offline/)).toBeNull();
    expect(
      screen.getByText('+', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true);
  });

  it('renders approved support channel and credential-safe diagnostic summary only when configured', async () => {
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);
    const approvedMetadata: ArtifactReleaseMetadata = {
      appName: 'UniMovil',
      version: appConfig.expo.version,
      scheme: 'unimovil',
      releaseStage: 'development_candidate',
      supportChannel: {
        label: 'CAU Movilidad',
        responsibleTeam: 'Servicio de Movilidad UCM',
        contactUri: 'https://soporte.ucm.example/unimovil',
        allowsTechnicalReport: true,
      },
    };

    const screen = await render(
      <PreferencesProvider>
        <HelpScreen metadata={approvedMetadata} />
      </PreferencesProvider>,
    );

    expect(screen.queryByTestId('support-unconfigured-notice')).toBeNull();
    expect(screen.getByText(/Servicio de Movilidad UCM/)).toBeTruthy();
    expect(screen.getByTestId('diagnostic-summary').props.children).toContain(
      `UniMovil ${appConfig.expo.version} (development_candidate)`,
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('open-support-channel'));
    });
    expect(openUrlSpy).toHaveBeenCalledWith('https://soporte.ucm.example/unimovil');
  });

  it('switches Help and Release Notes content cleanly when active language changes to English', async () => {
    const screen = await render(
      <PreferencesProvider>
        <LanguageSwitchTrigger />
        <HelpScreen />
      </PreferencesProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('test-switch-en'));
    });

    expect(screen.getByText('Help, support and release notes')).toBeTruthy();
    expect(screen.getByText(/The basemap does not work offline/)).toBeTruthy();
    expect(screen.getByTestId('release-stage-notice').props.children).toBe(
      'Development candidate build (not published to app stores)',
    );
  });

  it('preserves stored local presentation preferences across simulated app upgrade reload (HU-098.4)', async () => {
    await saveLocalPresentationPreferences({
      language: 'en',
      distanceUnit: 'imperial',
      timeFormat: '12h',
    });

    const reloaded = await loadLocalPresentationPreferences();
    expect(reloaded).toEqual({
      language: 'en',
      distanceUnit: 'imperial',
      timeFormat: '12h',
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        'unimovil.presentation_preferences.v1',
        JSON.stringify({ language: 'en', unknownFutureField: true }),
      );
      const migrated = await loadLocalPresentationPreferences();
      expect(migrated.language).toBe('en');
      expect(migrated.distanceUnit).toBe('metric');
      expect(migrated.timeFormat).toBe('24h');
    }
  });

  it('enforces >= 12px typographic floor, ScreenShell back navigation and semantic support error alert (HU-095, HU-100)', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('unavailable'));
    const approvedMetadata: ArtifactReleaseMetadata = {
      appName: 'UniMovil',
      version: appConfig.expo.version,
      scheme: 'unimovil',
      releaseStage: 'development_candidate',
      supportChannel: {
        label: 'CAU Movilidad',
        responsibleTeam: 'Servicio de Movilidad UCM',
        contactUri: 'https://soporte.ucm.example/unimovil',
        allowsTechnicalReport: true,
      },
    };

    const screen = await render(
      <PreferencesProvider>
        <HelpScreen metadata={approvedMetadata} />
      </PreferencesProvider>,
    );

    const serializedTree = JSON.stringify(screen.toJSON());
    const fontSizes = Array.from(
      serializedTree.matchAll(/"fontSize":(\d+(?:\.\d+)?)/g),
      (match) => Number(match[1]),
    );
    expect(fontSizes.length).toBeGreaterThan(0);
    expect(Math.min(...fontSizes)).toBeGreaterThanOrEqual(12);

    await act(async () => {
      fireEvent.press(screen.getByTestId('open-support-channel'));
    });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(
      screen.getByText('No se pudo abrir el canal de soporte en este dispositivo.'),
    ).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('link', { name: '‹ Volver al campus' }));
    });
    expect(router.replace).toHaveBeenCalledWith('/');
  });
});
