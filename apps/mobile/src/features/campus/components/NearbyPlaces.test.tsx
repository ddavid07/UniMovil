import { fireEvent, render } from '@testing-library/react-native';
import {
  FALLBACK_PREFERENCES,
  PreferencesContext,
  type PreferencesContextValue,
} from '../../../shared/preferences/PreferencesContext';
import { translate } from '../../../shared/i18n';
import catalog from '../data/campus-places.json';
import { parsePlaces } from '../domain/places';
import { NearbyPlaces } from './NearbyPlaces';

const places = parsePlaces(catalog);

describe('NearbyPlaces', () => {
  it('lets a user choose a place reference and open a nearby result as a route destination', async () => {
    const onRouteToPlace = jest.fn();
    const view = await render(
      <NearbyPlaces
        currentLocation={null}
        onRequestLocation={jest.fn()}
        onRouteToPlace={onRouteToPlace}
        onViewPlace={jest.fn()}
        places={places}
      />,
    );

    await fireEvent.press(view.getByText('Servicios y lugares cercanos'));
    await fireEvent.changeText(
      view.getByLabelText('Lugar de referencia para buscar cercanos'),
      'Biblioteca de Medicina',
    );
    await fireEvent.press(view.getByText('Biblioteca de Medicina'));
    expect(view.getByText('aprox. 0 m')).toBeTruthy();

    await fireEvent.press(
      view.getByLabelText('Crear una ruta a Biblioteca de Medicina'),
    );
    expect(onRouteToPlace).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Biblioteca de Medicina' }),
    );
  });

  it('shows a polite empty-suggestions message when a reference query matches no campus place', async () => {
    const view = await render(
      <NearbyPlaces
        currentLocation={null}
        onRequestLocation={jest.fn()}
        onRouteToPlace={jest.fn()}
        onViewPlace={jest.fn()}
        places={places}
      />,
    );

    await fireEvent.press(view.getByText('Servicios y lugares cercanos'));
    await fireEvent.changeText(
      view.getByLabelText('Lugar de referencia para buscar cercanos'),
      'lugar-inexistente',
    );

    expect(view.getByText('No encontramos ese lugar en el campus.')).toBeTruthy();
  });

  it('formats nearby estimated distances using English "approx." when language is en', async () => {
    const englishPreferences: PreferencesContextValue = {
      signedIn: false,
      preferences: { ...FALLBACK_PREFERENCES, language: 'en', distanceUnit: 'metric' },
      savedRoutes: [],
      recentHistory: [],
      notifications: [],
      personalData: null,
      syncing: false,
      syncError: '',
      t: (key) => translate('en', key),
      updatePreferences: async () => undefined,
      resetPreferences: async () => undefined,
      createSavedRoute: async () => null,
      updateSavedRoute: async () => null,
      deleteSavedRoute: async () => undefined,
      recordHistory: async () => undefined,
      deleteHistoryEntry: async () => undefined,
      clearHistory: async () => undefined,
      markNotificationRead: async () => undefined,
      clearNotifications: async () => undefined,
      refreshAccountData: async () => undefined,
    };

    const view = await render(
      <PreferencesContext.Provider value={englishPreferences}>
        <NearbyPlaces
          currentLocation={{ latitude: 40.445, longitude: -3.726 }}
          onRequestLocation={jest.fn()}
          onRouteToPlace={jest.fn()}
          onViewPlace={jest.fn()}
          places={places}
        />
      </PreferencesContext.Provider>,
    );

    await fireEvent.press(view.getByText('Nearby services and places'));
    await fireEvent.press(view.getByRole('button', { name: 'Usar mi ubicación' }));

    expect(view.getAllByText(/approx\./).length).toBeGreaterThan(0);
    expect(view.queryByText(/aprox\./)).toBeNull();
  });
});
