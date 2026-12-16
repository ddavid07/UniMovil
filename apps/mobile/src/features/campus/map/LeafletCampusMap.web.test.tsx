import type { ReactNode } from 'react';
import type { PublicIncident, PublicNotice } from '@unimovil/contracts';
import { fireEvent, render } from '@testing-library/react-native';
import type { Place } from '../domain/places';
import type { TransitRoute, TransitStop } from '../domain/transit';
import { LeafletCampusMap } from './LeafletCampusMap.web';

jest.mock('../../../shared/preferences/PreferencesContext', () => ({
  usePreferences: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock('leaflet', () => ({
  divIcon: jest.fn((options: unknown) => options),
  latLngBounds: jest.fn(() => ({
    contains: () => true,
  })),
}));

const mockCloseTooltip = jest.fn();
const mockMap = {
  getContainer: () => ({ addEventListener: jest.fn(), removeEventListener: jest.fn() }),
  fitBounds: jest.fn(),
  flyTo: jest.fn(),
  invalidateSize: jest.fn(),
};

jest.mock('react-leaflet', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');

  return {
    MapContainer: ({ children }: { children?: ReactNode }) =>
      React.createElement(View, { testID: 'leaflet-map-container' }, children),
    TileLayer: () => null,
    ZoomControl: () => null,
    GeoJSON: () => null,
    Polyline: () => null,
    CircleMarker: ({ children }: { children?: ReactNode }) =>
      React.createElement(View, { testID: 'leaflet-current-location' }, children),
    Marker: ({
      alt,
      children,
      eventHandlers,
    }: {
      alt?: string;
      children?: ReactNode;
      eventHandlers?: { click?: (event: unknown) => void };
    }) =>
      React.createElement(
        Pressable,
        {
          accessibilityLabel: alt,
          onPress: () =>
            eventHandlers?.click?.({ target: { closeTooltip: mockCloseTooltip } }),
        },
        children,
      ),
    Tooltip: ({
      children,
      direction,
      permanent,
    }: {
      children?: ReactNode;
      direction?: string;
      permanent?: boolean;
    }) =>
      React.createElement(
        Text,
        {
          accessibilityHint: direction,
          accessibilityState: { expanded: Boolean(permanent) },
          testID: 'leaflet-tooltip',
        },
        children,
      ),
    useMap: () => mockMap,
  };
});

function buildPlace(id: string, name: string): Place {
  return {
    id,
    name,
    category: 'parking',
    coordinates: { latitude: 40.4393, longitude: -3.7308 },
    aliases: [],
    source: {
      url: `https://www.openstreetmap.org/${id}`,
      license: 'ODbL-1.0',
      checkedAt: '2026-11-23',
    },
  };
}

function buildStop(id: string, name: string): TransitStop {
  return {
    id,
    name,
    reference: id,
    coordinates: { latitude: 40.4405, longitude: -3.7268 },
    url: 'https://www.emtmadrid.es',
  };
}

describe('LeafletCampusMap web tooltips and marker interactions', () => {
  const originalDocument = globalThis.document;

  beforeAll(() => {
    if (typeof globalThis.document === 'undefined') {
      (globalThis as unknown as { document: unknown }).document = {
        createElement: () => ({
          className: '',
          textContent: '',
          setAttribute: jest.fn(),
        }),
      };
    }
  });

  afterAll(() => {
    (globalThis as unknown as { document: typeof originalDocument }).document =
      originalDocument;
  });

  it('keeps the selected camera position across parent renders', async () => {
    mockMap.fitBounds.mockClear();
    const place = buildPlace('etsam', 'Aparcamiento de profesores ETSAM');
    const props = { places: [place], selectedId: place.id, onSelect: jest.fn() };
    const view = await render(<LeafletCampusMap {...props} />);
    await view.rerender(<LeafletCampusMap {...props} onSelect={jest.fn()} />);
    expect(mockMap.fitBounds).toHaveBeenCalledTimes(1);
    expect(mockMap.flyTo).toHaveBeenCalled();
  });

  it('keeps tooltips hover-only instead of permanently stuck over nearby features', async () => {
    const selectedPlace = buildPlace('etsam', 'Aparcamiento de profesores ETSAM');
    const neighborPlace = buildPlace(
      'bellas',
      'Parking de la Facultad de Bellas Artes',
    );
    const originStop = buildStop('1694', 'Paraninfo - Filosofía');
    const destinationStop = buildStop('1685', 'Cardenal Cisneros');
    const transitRoute: TransitRoute = {
      lineId: 'gtfs-route-082',
      lineReference: '82',
      lineColor: '#0178BC',
      headsign: 'Moncloa',
      originStop,
      destinationStop,
      walkingToStop: {
        coordinates: [selectedPlace.coordinates, originStop.coordinates],
        steps: [],
        wayIds: [],
        distanceMeters: 250,
        durationMinutes: 4,
        originSnapDistanceMeters: 5,
        destinationSnapDistanceMeters: 5,
        sourceCheckedAt: '2026-11-25',
      },
      walkingFromStop: {
        coordinates: [destinationStop.coordinates, neighborPlace.coordinates],
        steps: [],
        wayIds: [],
        distanceMeters: 600,
        durationMinutes: 8,
        originSnapDistanceMeters: 5,
        destinationSnapDistanceMeters: 5,
        sourceCheckedAt: '2026-11-25',
      },
      rideSegments: [[originStop.coordinates, destinationStop.coordinates]],
      walkingToStopDistanceMeters: 250,
      walkingFromStopDistanceMeters: 600,
      walkingDistanceMeters: 850,
      transitDistanceMeters: 1100,
      totalDistanceMeters: 1950,
      waitMinutes: 3,
      rideMinutes: 5,
      durationMinutes: 17,
      departureTime: '15:55',
      arrivalTime: '16:00',
      transfers: 0,
      sourceCheckedAt: '2026-11-25',
    };
    const notice: PublicNotice = {
      publicId: 'notice-1',
      title: 'Corte temporal',
      summary: 'Acceso restringido.',
      body: 'Detalle.',
      category: 'closure',
      priority: 'high',
      affectedZone: 'Campus',
      startsAt: '2026-11-30T08:00:00.000Z',
      expiresAt: null,
      updatedAt: '2026-11-30T09:00:00.000Z',
      sourceName: 'UCM',
      isRestriction: true,
      affectsRouting: true,
    };
    const incident: PublicIncident = {
      publicId: 'inc-1',
      category: 'access_obstruction',
      status: 'resolved',
      description: 'Rampa cortada',
      approximateZone: 'Campus',
      latitude: 40.442,
      longitude: -3.729,
      updatedAt: '2026-11-30T09:00:00.000Z',
    };

    const screen = await render(
      <LeafletCampusMap
        currentLocation={{ latitude: 40.445, longitude: -3.726 }}
        incidents={[incident]}
        notices={[{ notice, coordinates: { latitude: 40.443, longitude: -3.728 } }]}
        onSelect={jest.fn()}
        places={[selectedPlace, neighborPlace]}
        selectedId={selectedPlace.id}
        selectedNoticeId={notice.publicId}
        transitRoute={transitRoute}
        transitStops={[originStop, destinationStop]}
      />,
    );

    const tooltips = screen.getAllByTestId('leaflet-tooltip');
    expect(tooltips.length).toBe(7);
    expect(
      tooltips.every((node) => node.props.accessibilityState?.expanded === false),
    ).toBe(true);

    expect(screen.getByText('Aparcamiento de profesores ETSAM')).toBeTruthy();
    expect(screen.getByText('Parking de la Facultad de Bellas Artes')).toBeTruthy();
    expect(screen.getByText('Subida · Paraninfo - Filosofía')).toBeTruthy();
    expect(screen.getByText('Bajada · Cardenal Cisneros')).toBeTruthy();
    expect(screen.getByText('Corte temporal')).toBeTruthy();

    // Also verify selecting a transit stop directly via `emt-stop-*` stays hover-only.
    await screen.rerender(
      <LeafletCampusMap
        onSelect={jest.fn()}
        places={[selectedPlace]}
        selectedId={`emt-stop-${originStop.id}`}
        transitStops={[originStop, destinationStop]}
      />,
    );
    expect(
      screen
        .getAllByTestId('leaflet-tooltip')
        .every((node) => node.props.accessibilityState?.expanded === false),
    ).toBe(true);
  });

  it('triggers marker selection handlers on click', async () => {
    const place = buildPlace('bellas', 'Parking de la Facultad de Bellas Artes');
    const stop = buildStop('1685', 'Cardenal Cisneros');
    const onSelect = jest.fn();
    const onSelectTransitStop = jest.fn();

    const screen = await render(
      <LeafletCampusMap
        onSelect={onSelect}
        onSelectTransitStop={onSelectTransitStop}
        places={[place]}
        selectedId={null}
        transitStops={[stop]}
      />,
    );

    await fireEvent.press(
      screen.getByLabelText('Parking de la Facultad de Bellas Artes, Aparcamientos'),
    );
    await fireEvent.press(
      screen.getByLabelText('Cardenal Cisneros, parada de autobús'),
    );

    expect(onSelect).toHaveBeenCalledWith(place.id);
    expect(onSelectTransitStop).toHaveBeenCalledWith(stop);
    expect(mockCloseTooltip).toHaveBeenCalledTimes(2);
  });
});
