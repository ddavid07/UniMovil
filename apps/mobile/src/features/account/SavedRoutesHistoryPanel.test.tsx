import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  parsePublicShareParams,
  type SavedRouteCreateInput,
} from '@unimovil/contracts';
import { PreferencesProvider } from '../../shared/preferences/PreferencesProvider';
import { FALLBACK_PREFERENCES } from '../../shared/preferences/PreferencesContext';
import { RoutePlanner } from '../campus/components/RoutePlanner';
import { resolveSharedEndpoint } from '../campus/domain/share';
import { CAMPUS_TRANSIT, transitStopAsPlace } from '../campus/domain/transit';
import { PreferencesPanel } from './PreferencesPanel';
import { devicePermissionsGateway } from './permissions';
import { SavedRoutesHistoryPanel } from './SavedRoutesHistoryPanel';

const mockRequest = jest.fn();
const mockUser = { id: 'qa-owner', email: null };
jest.mock('./AuthProvider', () => ({
  useAuth: () => ({ request: mockRequest, user: mockUser }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.setTimeout(20_000);
const onError = jest.fn();
const onNotice = jest.fn();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const now = new Date('2026-11-25T05:30:00Z');
const origin = transitStopAsPlace(CAMPUS_TRANSIT.stops[0]!);
const destination = transitStopAsPlace(CAMPUS_TRANSIT.stops[1]!);
const places = [origin, destination];
const noop = () => undefined;
function Planner() {
  return (
    <RoutePlanner
      currentLocation={null}
      destinationId={destination.id}
      expandRequest={1}
      mapSelectionTarget={null}
      now={now}
      onDestinationChange={noop}
      onOriginChange={noop}
      onPickOnMap={noop}
      onRouteChange={noop}
      onSelectStep={noop}
      onSelectTransitLine={noop}
      onUseCurrentLocation={noop}
      originId={origin.id}
      originUsesCurrentLocation={false}
      places={places}
      selectedStepIndex={null}
    />
  );
}
const panel = <SavedRoutesHistoryPanel onError={onError} onNotice={onNotice} />;

describe('SavedRoutesHistoryPanel', () => {
  it('creates through the planner, renames, repeats against the current catalog and deletes', async () => {
    let saved: SavedRouteCreateInput;
    mockRequest.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/me/saved-routes' && init?.method === 'POST') {
        saved = JSON.parse(String(init.body));
        return {
          json: async () => ({ route: { ...saved, id: 'route-1', revision: 1 } }),
        };
      }
      if (path === '/me/saved-routes/route-1' && init?.method === 'PATCH') {
        const patch = JSON.parse(String(init.body));
        expect(patch).toEqual({ label: 'Ruta nueva', expectedRevision: 1 });
        return {
          json: async () => ({
            route: { ...saved, label: patch.label, id: 'route-1', revision: 2 },
          }),
        };
      }
      return { json: async () => ({ routes: [], entries: [] }) };
    });
    await render(
      <PreferencesProvider>
        <Planner />
        {panel}
      </PreferencesProvider>,
    );
    expect(screen.getByText('Todavía no tienes rutas guardadas.')).toBeTruthy();
    await fireEvent.press(button('Guardar ruta'));
    await fireEvent.changeText(screen.getByLabelText('Guardar ruta'), 'Mi ruta');
    await fireEvent.press(button('Guardar'));
    expect(screen.getByText('Mi ruta')).toBeTruthy();
    expect(screen.getByLabelText('Rutas habituales guardadas').props.role).toBe('list');
    await fireEvent.press(button('Renombrar · Mi ruta'));
    await fireEvent.changeText(screen.getByLabelText('Renombrar'), ' Ruta nueva ');
    await fireEvent.press(button('Guardar · Mi ruta'));
    expect(screen.getByText('Ruta nueva')).toBeTruthy();
    await fireEvent.press(button(/^Repetir en el campus/));
    const [href] = jest.mocked(router.push).mock.lastCall!;
    const target = parsePublicShareParams(
      new URL(String(href), 'https://campus.invalid').searchParams,
    );
    expect(target.kind).toBe('route');
    if (target.kind !== 'route') throw new Error('Expected route');
    expect(resolveSharedEndpoint(target.destination, places, CAMPUS_TRANSIT)).toEqual({
      status: 'resolved',
      placeId: destination.id,
    });
    expect(
      resolveSharedEndpoint(target.destination, [], { ...CAMPUS_TRANSIT, stops: [] }),
    ).toEqual({ status: 'unavailable' });
    await fireEvent.press(button('Eliminar · Ruta nueva'));
    expect(mockRequest).toHaveBeenCalledWith('/me/saved-routes/route-1', {
      method: 'DELETE',
    });
    expect(screen.getByText('Todavía no tienes rutas guardadas.')).toBeTruthy();
  });

  it('supports history opt-out, opt-in and individual and total deletion', async () => {
    jest.spyOn(devicePermissionsGateway, 'readStatus').mockResolvedValue({
      location: 'granted',
      locationServicesEnabled: true,
      notifications: 'unsupported',
    });
    const entries = ['Biblioteca', 'Facultad'].map((queryText, i) => ({
      id: 'entry-' + i,
      entryType: 'search',
      queryText,
    }));
    mockRequest.mockImplementation(async (path: string, init?: RequestInit) => ({
      json: async () =>
        path === '/me/history'
          ? { entries }
          : {
              preferences: {
                ...FALLBACK_PREFERENCES,
                ...JSON.parse(String(init?.body ?? '{}')),
              },
            },
    }));
    const content = (showPlanner: boolean) => (
      <PreferencesProvider>
        <PreferencesPanel signedIn onError={onError} onNotice={onNotice} />
        {panel}
        {showPlanner && <Planner />}
      </PreferencesProvider>
    );
    const view = await render(content(false));
    const toggle = (checked: boolean) =>
      screen.getByRole('switch', { name: /Guardar búsquedas/, checked });
    await fireEvent.press(toggle(true));
    await view.rerender(content(true));
    expect(mockRequest).not.toHaveBeenCalledWith(
      '/me/history',
      expect.objectContaining({ method: 'POST' }),
    );
    await view.rerender(content(false));
    await fireEvent.press(toggle(false));
    await view.rerender(content(true));
    expect(mockRequest).toHaveBeenCalledWith(
      '/me/history',
      expect.objectContaining({ method: 'POST' }),
    );
    await view.rerender(content(false));
    await fireEvent.press(button('Eliminar · Biblioteca'));
    expect(mockRequest).toHaveBeenCalledWith('/me/history/entry-0', {
      method: 'DELETE',
    });
    expect(screen.queryByText('Búsqueda: Biblioteca')).toBeNull();
    expect(screen.getByText('Búsqueda: Facultad')).toBeTruthy();
    await fireEvent.press(button(/Vaciar historial/));
    expect(mockRequest).toHaveBeenCalledWith('/me/history', { method: 'DELETE' });
    expect(screen.getByText('No hay actividad reciente guardada.')).toBeTruthy();
  });

  it('shows history deletion failures inside the recent-history card instead of the saved-routes card', async () => {
    mockRequest.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/me/history' && init?.method === 'DELETE') {
        throw new TypeError('Failed to fetch');
      }
      if (path === '/me/history') {
        return {
          json: async () => ({
            entries: [{ id: 'entry-1', entryType: 'search', queryText: 'Medicina' }],
          }),
        };
      }
      return { json: async () => ({ routes: [], entries: [] }) };
    });

    await render(<PreferencesProvider>{panel}</PreferencesProvider>);

    const savedCard = screen.getByTestId('saved-routes-card');
    const historyCard = screen.getByTestId('recent-history-card');

    await fireEvent.press(
      within(historyCard).getByRole('button', { name: /Vaciar historial/ }),
    );

    expect(await within(historyCard).findByTestId('state-network')).toBeTruthy();
    expect(within(savedCard).queryByTestId('state-network')).toBeNull();
  });
});
