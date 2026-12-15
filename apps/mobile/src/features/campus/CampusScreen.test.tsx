import { Alert, AppState } from 'react-native';
import type { ReactNode } from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import catalog from './data/campus-places.json';
import { parsePlaces, PLACE_CATEGORIES, type Place } from './domain/places';
import type { PlacesRepository } from './data/repository';
import type { LocationGateway } from './domain/location';
import {
  CAMPUS_TRANSIT,
  parseTransitDataset,
  type TransitLine,
  type TransitStop,
} from './domain/transit';

const mockSearchParams: Record<string, string | string[] | undefined> = {};

jest.mock('expo-router', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    Link: ({ children }: { children: ReactNode }) =>
      createElement(Text, null, children),
    router: { push: jest.fn(), replace: jest.fn() },
    useLocalSearchParams: () => mockSearchParams,
  };
});

jest.mock('../account/api-config', () => ({
  API_BASE_URL: 'http://localhost:3001/api',
}));

jest.mock('./data/expo-location-gateway', () => ({
  expoLocationGateway: {
    getForegroundPermission: jest.fn(),
    requestForegroundPermission: jest.fn(),
    areLocationServicesEnabled: jest.fn(),
    getCurrentPosition: jest.fn(),
    openSettings: jest.fn(),
  },
}));

jest.mock('./map/CampusMap', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');

  return {
    CampusMap: ({
      onSelect,
      places,
      selectedId,
      currentLocation,
      selectedTransitLine,
      transitRoute,
      transitStops,
      route,
      onSelectTransitStop,
      notices,
      selectedNoticeId,
      onSelectNotice,
    }: {
      onSelect: (placeId: string) => void;
      places: readonly Place[];
      selectedId: string | null;
      currentLocation?: { latitude: number; longitude: number } | null;
      selectedTransitLine?: TransitLine | null;
      transitRoute?: { lineId: string } | null;
      transitStops?: readonly TransitStop[];
      route?: unknown;
      onSelectTransitStop?: (stop: TransitStop) => void;
      notices?: readonly {
        notice: { publicId: string; title: string };
        coordinates: { latitude: number; longitude: number };
      }[];
      selectedNoticeId?: string | null;
      onSelectNotice?: (publicId: string) => void;
    }) =>
      createElement(
        View,
        {
          testID: 'mock-campus-map',
        },
        createElement(Text, { testID: 'selected-map-marker' }, selectedId ?? ''),
        createElement(
          Text,
          { testID: 'selected-transit-line' },
          selectedTransitLine?.id ?? '',
        ),
        createElement(
          Text,
          { testID: 'active-transit-route' },
          transitRoute?.lineId ?? '',
        ),
        createElement(Text, { testID: 'active-walking-route' }, route ? 'present' : ''),
        createElement(
          Text,
          { testID: 'current-location-marker' },
          currentLocation
            ? `${currentLocation.latitude},${currentLocation.longitude}`
            : '',
        ),
        createElement(
          Text,
          { testID: 'selected-notice-marker' },
          selectedNoticeId ?? '',
        ),
        ...places.map((place) =>
          createElement(
            Pressable,
            {
              accessibilityRole: 'button',
              key: place.id,
              onPress: () => onSelect(place.id),
              testID: `mock-map-place-${place.id}`,
            },
            createElement(Text, null, place.name),
          ),
        ),
        ...(transitStops ?? []).map((stop) =>
          createElement(
            Pressable,
            {
              accessibilityRole: 'button',
              key: stop.id,
              onPress: () => onSelectTransitStop?.(stop),
              testID: `mock-transit-stop-${stop.id}`,
            },
            createElement(Text, null, stop.name),
          ),
        ),
        ...(notices ?? []).map(({ notice }) =>
          createElement(
            Pressable,
            {
              accessibilityRole: 'button',
              key: notice.publicId,
              onPress: () => onSelectNotice?.(notice.publicId),
              testID: `mock-map-notice-${notice.publicId}`,
            },
            createElement(Text, null, notice.title),
          ),
        ),
      ),
  };
});

import { CampusScreen } from './CampusScreen';

const places = parsePlaces(catalog);

function createLocationGateway(
  overrides: Partial<LocationGateway> = {},
): LocationGateway {
  return {
    getForegroundPermission: jest
      .fn<ReturnType<LocationGateway['getForegroundPermission']>, []>()
      .mockResolvedValue({ granted: true, canAskAgain: true }),
    requestForegroundPermission: jest
      .fn<ReturnType<LocationGateway['requestForegroundPermission']>, []>()
      .mockResolvedValue({ granted: true, canAskAgain: true }),
    areLocationServicesEnabled: jest.fn().mockResolvedValue(true),
    getCurrentPosition: jest
      .fn<ReturnType<LocationGateway['getCurrentPosition']>, []>()
      .mockResolvedValue({ latitude: 40.445, longitude: -3.726 }),
    openSettings: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function confirmLocationDisclosure(): jest.SpyInstance {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.text === 'Continuar')?.onPress?.();
  });
}

describe('campus screen', () => {
  beforeEach(() => {
    delete mockSearchParams.noticeId;
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => new Promise<Response>(() => undefined));
  });

  it('keeps the selected bus line when choosing one of its shared stops', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const screen = await render(<CampusScreen repository={repository} />);
    const line = CAMPUS_TRANSIT.lines.find(
      (candidate) => candidate.reference === '44',
    )!;
    const stop = CAMPUS_TRANSIT.stops.find((candidate) =>
      line.stopIds.includes(candidate.id),
    )!;

    await fireEvent.press(screen.getByText('Autobuses y paradas'));
    await fireEvent.press(screen.getByLabelText('44: Callao'));
    await fireEvent.press(screen.getByTestId(`mock-transit-stop-${stop.id}`));

    expect(screen.getByTestId('selected-transit-line').props.children).toBe(line.id);
    expect(screen.getByTestId('selected-map-marker').props.children).toBe(
      `emt-stop-${stop.id}`,
    );
  }, 15_000);

  it('shows a published category and warns when the selected place needs review', async () => {
    const place = {
      ...places[0]!,
      category: 'garden',
      categoryName: 'Jardines',
      isOutdated: true,
    };
    const repository = {
      list: async () => [place],
      categories: async () => [{ code: 'garden', name: 'Jardines', iconText: 'J' }],
    };
    const screen = await render(<CampusScreen repository={repository} />);
    expect(screen.getByRole('checkbox', { name: 'Jardines, activa' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`mock-map-place-${place.id}`));
    expect(screen.getByText('Información antigua · revisión pendiente.')).toBeTruthy();
  });

  it('renders multiple published dynamic categories in display order and filters each independently', async () => {
    const readingPlace = {
      ...places[0]!,
      id: 'pub-reading-1',
      name: 'Sala de lectura Norte',
      category: 'reading',
      categoryName: 'Salas de lectura',
    };
    const gardenPlace = {
      ...places[1]!,
      id: 'pub-garden-1',
      name: 'Jardín Botánico Campus',
      category: 'garden',
      categoryName: 'Jardines',
    };
    const buildingPlace = {
      ...places[2]!,
      id: 'pub-building-1',
      name: 'Pabellón Central',
      category: 'building',
      categoryName: 'Edificios',
    };
    const repository = {
      list: async () => [readingPlace, gardenPlace, buildingPlace],
      categories: async () => [
        { code: 'reading', name: 'Salas de lectura', iconText: 'L' },
        { code: 'garden', name: 'Jardines', iconText: 'J' },
        { code: 'building', name: 'Edificios', iconText: 'E' },
      ],
    };

    const screen = await render(<CampusScreen repository={repository} />);

    expect(
      screen.getAllByRole('checkbox').map((item) => item.props.accessibilityLabel),
    ).toEqual(['Salas de lectura, activa', 'Jardines, activa', 'Edificios, activa']);

    await fireEvent.press(screen.getByTestId('category-filter-garden'));
    expect(
      screen.getByTestId('category-filter-garden').props.accessibilityState,
    ).toEqual({ checked: false });
    expect(screen.queryByTestId(`mock-map-place-${gardenPlace.id}`)).toBeNull();
    expect(screen.getByTestId(`mock-map-place-${readingPlace.id}`)).toBeTruthy();
    expect(screen.getByTestId(`mock-map-place-${buildingPlace.id}`)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('reset-category-filters'));
    expect(screen.getByTestId(`mock-map-place-${gardenPlace.id}`)).toBeTruthy();
  });
  it('connects search selection to the result list and map marker', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const screen = await render(<CampusScreen repository={repository} />);

    await fireEvent.press(screen.getByTestId('toggle-map-list'));
    expect(
      screen.getByText('Consulta los lugares también en esta lista.'),
    ).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('place-search-input'), 'farm');
    await fireEvent.press(screen.getByTestId('suggestion-osm-way-15431483'));
    await fireEvent.press(screen.getByRole('button', { name: 'Cómo llegar' }));
    expect(screen.getByLabelText('Destino de la ruta').props.value).toBe(
      'Facultad de Farmacia',
    );

    expect(screen.getByTestId('selected-map-marker').props.children).toBe(
      'osm-way-15431483',
    );
    expect(screen.getByTestId('place-search-input').props.value).toBe(
      'Facultad de Farmacia',
    );

    await fireEvent.press(screen.getByTestId('toggle-map-list'));
    expect(
      screen.getByTestId('place-result-osm-way-15431483').props.accessibilityState,
    ).toEqual({ selected: true });
  });

  it('retries loading the local place catalog after an error', async () => {
    const repository: PlacesRepository = {
      list: jest
        .fn<
          ReturnType<PlacesRepository['list']>,
          Parameters<PlacesRepository['list']>
        >()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValue(places),
    };
    const screen = await render(<CampusScreen repository={repository} />);

    await waitFor(() => expect(screen.getByText('Sin respuesta')).toBeTruthy());
    await fireEvent.press(screen.getByText('Reintentar'));
    await waitFor(() => expect(screen.getByTestId('place-search-input')).toBeTruthy());

    expect(repository.list).toHaveBeenCalledTimes(2);
  });

  it('filters the map and list by category and restores all categories', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const screen = await render(<CampusScreen repository={repository} />);
    const transportPlace = places.find((place) => place.category === 'transport');

    expect(transportPlace).toBeDefined();
    if (!transportPlace) throw new Error('Expected at least one transport place.');
    expect(screen.getByTestId(`mock-map-place-${transportPlace.id}`)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('category-filter-transport'));
    expect(
      screen.getByTestId('category-filter-transport').props.accessibilityState,
    ).toEqual({ checked: false });
    expect(screen.queryByTestId(`mock-map-place-${transportPlace.id}`)).toBeNull();

    await fireEvent.press(screen.getByTestId('toggle-map-list'));
    expect(screen.queryByTestId(`place-result-${transportPlace.id}`)).toBeNull();

    await fireEvent.press(screen.getByTestId('reset-category-filters'));
    expect(
      screen.getByTestId('category-filter-transport').props.accessibilityState,
    ).toEqual({ checked: true });
    expect(screen.getByTestId(`place-result-${transportPlace.id}`)).toBeTruthy();
    expect(PLACE_CATEGORIES).toHaveLength(6);
  });

  it('reactivates a hidden category when selecting one of its search results', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const screen = await render(<CampusScreen repository={repository} />);
    const hiddenPlace = places.find((place) => place.category === 'service');

    expect(hiddenPlace).toBeDefined();
    if (!hiddenPlace) throw new Error('Expected at least one service place.');

    await fireEvent.press(screen.getByTestId('category-filter-service'));
    expect(screen.queryByTestId(`mock-map-place-${hiddenPlace.id}`)).toBeNull();

    await fireEvent.changeText(
      screen.getByTestId('place-search-input'),
      hiddenPlace.name,
    );
    await fireEvent.press(screen.getByTestId(`suggestion-${hiddenPlace.id}`));

    expect(
      screen.getByTestId('category-filter-service').props.accessibilityState,
    ).toEqual({ checked: true });
    expect(screen.getByTestId('selected-map-marker').props.children).toBe(
      hiddenPlace.id,
    );
    expect(screen.getByTestId('category-announcement').props.children).toContain(
      'Se ha activado la categoría Servicios',
    );
  });

  it('shows an empty list state and restores the catalog when every category is off', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const screen = await render(<CampusScreen repository={repository} />);

    for (const category of PLACE_CATEGORIES) {
      await fireEvent.press(screen.getByTestId(`category-filter-${category}`));
    }

    await fireEvent.press(screen.getByTestId('toggle-map-list'));
    expect(screen.getByText('No hay lugares en las categorías activas.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Restablecer categorías'));
    expect(screen.getByTestId('place-result-osm-node-1212072743')).toBeTruthy();
  });

  it('explains location use before requesting a one-time position', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const locationGateway = createLocationGateway();
    const alert = confirmLocationDisclosure();
    const screen = await render(
      <CampusScreen locationGateway={locationGateway} repository={repository} />,
    );

    expect(locationGateway.getForegroundPermission).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('show-current-location'));

    expect(alert).toHaveBeenCalledWith(
      'Usar tu ubicación',
      expect.stringContaining(
        'el proveedor cartográfico recibe las teselas del área visible',
      ),
      expect.any(Array),
      { cancelable: true },
    );
    await waitFor(() =>
      expect(screen.getByTestId('current-location-marker').props.children).toBe(
        '40.445,-3.726',
      ),
    );
    expect(locationGateway.requestForegroundPermission).not.toHaveBeenCalled();
    expect(locationGateway.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText('Se muestra tu ubicación aproximada en el mapa.'),
    ).toBeTruthy();
  });

  it('does not request a system permission when the location explanation is dismissed', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const locationGateway = createLocationGateway();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const screen = await render(
      <CampusScreen locationGateway={locationGateway} repository={repository} />,
    );

    await fireEvent.press(screen.getByTestId('show-current-location'));

    expect(locationGateway.getForegroundPermission).not.toHaveBeenCalled();
    expect(locationGateway.requestForegroundPermission).not.toHaveBeenCalled();
  });

  it('keeps the map usable after a permission denial and offers a retry', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const locationGateway = createLocationGateway({
      getForegroundPermission: jest
        .fn<ReturnType<LocationGateway['getForegroundPermission']>, []>()
        .mockResolvedValue({ granted: false, canAskAgain: true }),
      requestForegroundPermission: jest
        .fn<ReturnType<LocationGateway['requestForegroundPermission']>, []>()
        .mockResolvedValue({ granted: false, canAskAgain: true }),
    });
    confirmLocationDisclosure();
    const screen = await render(
      <CampusScreen locationGateway={locationGateway} repository={repository} />,
    );

    await fireEvent.press(screen.getByTestId('show-current-location'));
    await waitFor(() =>
      expect(
        screen.getByText(
          'No se concedió el permiso. Puedes seguir usando el mapa manualmente.',
        ),
      ).toBeTruthy(),
    );
    expect(screen.getByTestId('mock-campus-map')).toBeTruthy();
    expect(screen.getByTestId('retry-location')).toBeTruthy();
  });

  it('offers system settings when foreground permission cannot be requested again', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const locationGateway = createLocationGateway({
      getForegroundPermission: jest
        .fn<ReturnType<LocationGateway['getForegroundPermission']>, []>()
        .mockResolvedValue({ granted: false, canAskAgain: false }),
    });
    confirmLocationDisclosure();
    const screen = await render(
      <CampusScreen locationGateway={locationGateway} repository={repository} />,
    );

    await fireEvent.press(screen.getByTestId('show-current-location'));
    await waitFor(() =>
      expect(screen.getByTestId('retry-location').props.children).toBeTruthy(),
    );
    expect(screen.getByText('Abrir Ajustes')).toBeTruthy();
    expect(locationGateway.requestForegroundPermission).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('retry-location'));
    await waitFor(() => expect(locationGateway.openSettings).toHaveBeenCalledTimes(1));
  });

  it('renders header actions with links to account, incidents, and notices', async () => {
    const repository: PlacesRepository = { list: async () => places };
    const screen = await render(<CampusScreen repository={repository} />);

    expect(screen.getByText('Cuenta')).toBeTruthy();
    expect(screen.getByText('Incidencias')).toBeTruthy();
    expect(screen.getByText('Avisos')).toBeTruthy();
  });

  it('resolves a notice deep link to a selected map marker', async () => {
    mockSearchParams.noticeId = 'notice-campus';
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      return {
        ok: true,
        json: async () =>
          url.endsWith('/notices')
            ? {
                items: [
                  {
                    publicId: 'notice-campus',
                    title: 'Acceso cerrado',
                    summary: 'Cierre temporal.',
                    body: 'Usa el acceso alternativo.',
                    category: 'closure',
                    priority: 'high',
                    affectedZone: 'Campus',
                    coordinates: { latitude: 40.445, longitude: -3.726 },
                    startsAt: '2026-11-30T08:00:00.000Z',
                    expiresAt: null,
                    updatedAt: '2026-11-30T09:00:00.000Z',
                    sourceName: 'UCM',
                    isRestriction: true,
                    affectsRouting: true,
                  },
                ],
              }
            : { incidents: [] },
      } as Response;
    });
    const repository: PlacesRepository = { list: async () => places };
    const screen = await render(<CampusScreen repository={repository} />);

    await waitFor(() =>
      expect(screen.getByTestId('selected-notice-marker').props.children).toBe(
        'notice-campus',
      ),
    );
    expect(screen.getByTestId('mock-map-notice-notice-campus')).toBeTruthy();
  });

  it('removes an expiring notice marker from the open map when reaching expiresAt or returning to foreground', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    const appStateListeners: Array<(state: string) => void> = [];
    const addListenerSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, handler) => {
        appStateListeners.push(handler as (state: string) => void);
        return { remove: jest.fn() };
      });
    try {
      jest.setSystemTime(new Date('2026-11-30T09:59:58.000Z'));
      mockSearchParams.noticeId = 'notice-expiring-map';
      jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        return {
          ok: true,
          json: async () =>
            url.endsWith('/notices')
              ? {
                  items: [
                    {
                      publicId: 'notice-expiring-map',
                      title: 'Cierre hasta las 10:00',
                      summary: 'Cierre temporal.',
                      body: 'Detalle.',
                      category: 'closure',
                      priority: 'high',
                      affectedZone: 'Campus',
                      coordinates: { latitude: 40.445, longitude: -3.726 },
                      startsAt: '2026-11-30T09:00:00.000Z',
                      expiresAt: '2026-11-30T10:00:00.000Z',
                      updatedAt: '2026-11-30T09:05:00.000Z',
                      sourceName: 'UCM',
                      isRestriction: true,
                      affectsRouting: true,
                    },
                  ],
                }
              : { incidents: [] },
        } as Response;
      });
      const repository: PlacesRepository = { list: async () => places };
      const screen = await render(<CampusScreen repository={repository} />);

      await waitFor(() =>
        expect(screen.getByTestId('mock-map-notice-notice-expiring-map')).toBeTruthy(),
      );
      expect(screen.getByTestId('selected-notice-marker').props.children).toBe(
        'notice-expiring-map',
      );

      await act(async () => {
        jest.advanceTimersByTime(2500);
      });

      expect(screen.queryByTestId('mock-map-notice-notice-expiring-map')).toBeNull();
      expect(screen.getByTestId('selected-notice-marker').props.children).toBe('');

      jest.setSystemTime(new Date('2026-11-30T10:05:00.000Z'));
      await act(async () => {
        for (const listener of appStateListeners) listener('active');
      });
      expect(screen.queryByTestId('mock-map-notice-notice-expiring-map')).toBeNull();
    } finally {
      addListenerSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it('isolates bus route stops without leaking walking or full-line state and unmounts cleanly', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    try {
      jest.setSystemTime(new Date('2026-12-01T09:52:00.000Z'));
      const repository: PlacesRepository = { list: async () => places };
      const screen = await render(<CampusScreen repository={repository} />);

      await fireEvent.press(screen.getByText('Planificar ruta'));
      await fireEvent.changeText(
        screen.getByLabelText('Origen de la ruta'),
        'Parking de la Facultad de Bellas Artes',
      );
      const originMatches = screen.getAllByText(
        'Parking de la Facultad de Bellas Artes',
      );
      await fireEvent.press(originMatches[originMatches.length - 1]!);
      await fireEvent.changeText(
        screen.getByLabelText('Destino de la ruta'),
        'bicicum',
      );
      const destinationMatches = screen.getAllByText('bicicum');
      await fireEvent.press(destinationMatches[destinationMatches.length - 1]!);

      expect(screen.getByTestId('active-walking-route').props.children).toBe('present');
      expect(screen.getByTestId('active-transit-route').props.children).toBe('');

      await fireEvent.press(screen.getByText('Autobús'));
      expect(screen.getByTestId('active-transit-route').props.children).toBeTruthy();
      expect(screen.getByTestId('active-walking-route').props.children).toBe('');
      expect(screen.getByTestId('selected-transit-line').props.children).toBe('');
      expect(screen.getAllByTestId(/^mock-transit-stop-/).length).toBe(2);

      await fireEvent.press(screen.getByText('A pie'));
      expect(screen.getByTestId('active-transit-route').props.children).toBe('');
      expect(screen.getByTestId('active-walking-route').props.children).toBe('present');
      expect(screen.queryAllByTestId(/^mock-transit-stop-/)).toHaveLength(0);

      await screen.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('reflects dynamic transit datasets on the map and stop card and excludes deactivated stops and lines', async () => {
    const customTransit = parseTransitDataset({
      source: {
        name: 'EMT Madrid',
        datasetUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
        license: 'Open Data Commons Attribution License',
        licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
        checkedAt: '2026-12-02T12:00:00.000Z',
        updatedAt: '2026-11-25T04:01:25.000Z',
        lastImportedAt: '2026-12-01T10:00:00.000Z',
        declaredServiceStart: '2026-11-01',
        declaredServiceEnd: '2026-11-20',
        validityState: 'outdated',
        timeZone: 'Europe/Madrid',
        archiveSha256: 'd'.repeat(64),
        schedulesAreRealtime: false,
      },
      services: [],
      serviceExceptions: [],
      stops: [
        {
          id: 'active-gtfs-stop',
          sourceKind: 'gtfs_emt',
          name: 'Parada Activa Campus',
          reference: '9001',
          coordinates: { latitude: 40.445, longitude: -3.726 },
          url: '',
          manualQualityStatus: null,
        },
        {
          id: 'manual-provisional-stop',
          sourceKind: 'manual',
          name: 'Parada Manual Provisional',
          reference: 'M-90',
          coordinates: { latitude: 40.446, longitude: -3.727 },
          url: '',
          manualQualityStatus: 'provisional',
        },
      ],
      lines: [
        {
          id: 'line-active-1',
          sourceKind: 'gtfs_emt',
          reference: 'U1',
          name: 'Campus Circular Activa',
          url: '',
          color: '#0178BC',
          textColor: '#FFFFFF',
          manualQualityStatus: null,
          stopIds: ['active-gtfs-stop', 'manual-provisional-stop'],
          patterns: [
            {
              id: 'u1-p1',
              directionId: '0',
              headsign: 'Paraninfo',
              stopIds: ['active-gtfs-stop', 'manual-provisional-stop'],
              shapeDistances: [null, null],
              shapes: [],
              trips: [],
            },
          ],
        },
      ],
    });

    const repository: PlacesRepository = {
      list: async () => places,
      transit: async () => customTransit,
    };

    const screen = await render(<CampusScreen repository={repository} />);

    await fireEvent.press(screen.getByText('Autobuses y paradas'));
    expect(screen.queryByLabelText('44: Callao')).toBeNull();
    expect(screen.getByLabelText('U1: Paraninfo')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('U1: Paraninfo'));
    expect(screen.getByTestId('mock-transit-stop-active-gtfs-stop')).toBeTruthy();
    expect(screen.queryByTestId('mock-transit-stop-4514')).toBeNull();

    await fireEvent.press(screen.getByTestId('mock-transit-stop-active-gtfs-stop'));
    expect(screen.getByTestId('selected-transit-stop-card')).toBeTruthy();
    expect(
      screen.getByText('Horario GTFS desactualizado · periodo de servicio vencido.'),
    ).toBeTruthy();

    await fireEvent.press(
      screen.getByTestId('mock-transit-stop-manual-provisional-stop'),
    );
    expect(
      screen.getByText('Dato manual provisional · pendiente de confirmación.'),
    ).toBeTruthy();
  });

  it('opens a shared campus place link and warns when a shared destination is unavailable (HU-017, HU-066)', async () => {
    const targetPlace = places[0]!;
    mockSearchParams.v = '1';
    mockSearchParams.share = 'place';
    mockSearchParams.placeId = targetPlace.id;

    try {
      const repository: PlacesRepository = { list: async () => places };
      const screen = await render(<CampusScreen repository={repository} />);
      expect(await screen.findByTestId('share-place-button')).toBeTruthy();
      expect(screen.getByTestId('selected-map-marker').props.children).toBe(
        targetPlace.id,
      );
    } finally {
      delete mockSearchParams.v;
      delete mockSearchParams.share;
      delete mockSearchParams.placeId;
    }

    mockSearchParams.v = '1';
    mockSearchParams.share = 'route';
    mockSearchParams.mode = 'walking';
    mockSearchParams.ok = 'place';
    mockSearchParams.or = targetPlace.id;
    mockSearchParams.ol = targetPlace.name;
    mockSearchParams.dk = 'place';
    mockSearchParams.dr = 'missing-destination';
    mockSearchParams.dl = 'Edificio retirado';

    try {
      const repository: PlacesRepository = { list: async () => places };
      const screen = await render(<CampusScreen repository={repository} />);
      expect(await screen.findByTestId('shared-link-error')).toBeTruthy();
    } finally {
      delete mockSearchParams.v;
      delete mockSearchParams.share;
      delete mockSearchParams.mode;
      delete mockSearchParams.ok;
      delete mockSearchParams.or;
      delete mockSearchParams.ol;
      delete mockSearchParams.dk;
      delete mockSearchParams.dr;
      delete mockSearchParams.dl;
    }
  });
});
