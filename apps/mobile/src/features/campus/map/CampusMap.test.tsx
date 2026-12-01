import type { ReactElement, ReactNode } from 'react';
import type { HeaderOptions, MapProps } from '@maplibre/maplibre-react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { CampusMap } from './CampusMap';
import type { Place } from '../domain/places';
import type { PublicNotice } from '@unimovil/contracts';
import {
  CAMPUS_MAP_STYLE,
  OSM_TILE_HEADER_ID,
  OSM_TILE_URL_MATCH,
  OSM_TILE_USER_AGENT,
} from './map-style';

jest.mock('@maplibre/maplibre-react-native', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, View } =
    jest.requireActual<typeof import('react-native')>('react-native');

  return {
    Camera: () => null,
    GeoJSONSource: ({ id, children }: { id?: string; children?: ReactNode }) =>
      React.createElement(View, { testID: id ? `geojson-${id}` : undefined }, children),
    Layer: () => null,
    Map: jest.fn(({ children, testID }: { children?: ReactNode; testID?: string }) =>
      React.createElement(View, { testID }, children),
    ),
    Marker: ({
      children,
      onPress,
      testID,
    }: {
      children?: ReactNode;
      onPress?: () => void;
      testID?: string;
    }) => React.createElement(Pressable, { onPress, testID }, children),
    TransformRequestManager: {
      addHeader: jest.fn(),
      removeHeader: jest.fn(),
    },
  };
});

describe('campus map integration', () => {
  it('registers the OpenStreetMap User-Agent before mounting the native map', async () => {
    const screen = await render(
      <CampusMap onSelect={jest.fn()} places={[]} selectedId={null} />,
    );
    const mapLibre = jest.requireMock<typeof import('@maplibre/maplibre-react-native')>(
      '@maplibre/maplibre-react-native',
    );
    const map = mapLibre.Map as unknown as jest.MockedFunction<
      (props: MapProps) => ReactElement
    >;
    const addHeader = mapLibre.TransformRequestManager.addHeader as jest.MockedFunction<
      (options: HeaderOptions) => string
    >;

    await waitFor(() => expect(screen.getByTestId('campus-map')).toBeTruthy());

    expect(addHeader).toHaveBeenCalledWith({
      id: OSM_TILE_HEADER_ID,
      name: 'User-Agent',
      value: OSM_TILE_USER_AGENT,
      match: OSM_TILE_URL_MATCH,
    });
    const headerCallOrder = addHeader.mock.invocationCallOrder[0];
    const mapCallOrder = map.mock.invocationCallOrder[0];
    if (headerCallOrder === undefined || mapCallOrder === undefined) {
      throw new Error('Expected the OSM header and native map to be initialized.');
    }
    expect(headerCallOrder).toBeLessThan(mapCallOrder);
    expect(map.mock.calls[0]?.[0].mapStyle).toEqual(CAMPUS_MAP_STYLE);

    await screen.unmount();
    expect(mapLibre.TransformRequestManager.removeHeader).toHaveBeenCalledWith(
      OSM_TILE_HEADER_ID,
    );
  });

  it('shows the selected place name using a native map marker', async () => {
    const place: Place = {
      id: 'osm-way-1',
      name: 'Facultad de Medicina',
      category: 'building',
      coordinates: { longitude: -3.724, latitude: 40.444 },
      aliases: [],
      source: {
        url: 'https://www.openstreetmap.org/way/1',
        license: 'ODbL-1.0',
        checkedAt: '2026-11-23',
      },
    };
    const screen = await render(
      <CampusMap onSelect={jest.fn()} places={[place]} selectedId={place.id} />,
    );

    expect(screen.getByTestId('selected-place-marker')).toBeTruthy();
    expect(screen.getByText(place.name)).toBeTruthy();
  });

  it('shows category symbols and keeps the device position separate from place filters', async () => {
    const place: Place = {
      id: 'osm-way-2',
      name: 'Biblioteca de Medicina',
      category: 'service',
      coordinates: { longitude: -3.724, latitude: 40.444 },
      aliases: [],
      source: {
        url: 'https://www.openstreetmap.org/way/2',
        license: 'ODbL-1.0',
        checkedAt: '2026-11-23',
      },
    };
    const screen = await render(
      <CampusMap
        currentLocation={{ latitude: 40.445, longitude: -3.726 }}
        locationCenterRequest={1}
        onSelect={jest.fn()}
        places={[place]}
        selectedId={null}
      />,
    );

    expect(screen.getByTestId('map-place-osm-way-2')).toBeTruthy();
    expect(screen.getByTestId('current-location-marker')).toBeTruthy();
    expect(screen.getByText('S')).toBeTruthy();
    expect(screen.getByText('Tu ubicación')).toBeTruthy();
  });

  it('shows a distinct accessible notice marker and opens its public detail', async () => {
    const notice: PublicNotice = {
      publicId: 'notice-campus',
      title: 'Acceso cerrado',
      summary: 'Cierre temporal.',
      body: 'Usa el acceso alternativo.',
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
    const onSelectNotice = jest.fn();
    const screen = await render(
      <CampusMap
        notices={[{ notice, coordinates: { latitude: 40.445, longitude: -3.726 } }]}
        onSelect={jest.fn()}
        onSelectNotice={onSelectNotice}
        places={[]}
        selectedId={null}
        selectedNoticeId={notice.publicId}
      />,
    );

    expect(screen.getByTestId('notice-marker-notice-campus')).toBeTruthy();
    expect(screen.getByText(notice.title)).toBeTruthy();
    fireEvent.press(screen.getByTestId('notice-marker-notice-campus'));
    expect(onSelectNotice).toHaveBeenCalledWith(notice.publicId);
  });

  it('offers a reset action when category filters leave no places visible', async () => {
    const onResetFilters = jest.fn();
    const screen = await render(
      <CampusMap
        onResetFilters={onResetFilters}
        onSelect={jest.fn()}
        places={[]}
        selectedId={null}
        showEmptyState
      />,
    );

    expect(
      screen.getByText('No hay lugares visibles con estas categorías.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText('Restablecer categorías'));
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });

  it('renders transit walk legs and ride segment layers when transitRoute is provided', async () => {
    const sampleTransitRoute = {
      lineId: 'line-u',
      lineReference: 'U',
      lineColor: '#0178BC',
      headsign: 'Paraninfo',
      originStop: {
        id: '2415',
        name: 'Juan Herrera',
        reference: '2415',
        coordinates: { latitude: 40.4384, longitude: -3.7319 },
        url: 'https://www.emtmadrid.es',
      },
      destinationStop: {
        id: '1693',
        name: 'Paraninfo - Matemáticas',
        reference: '1693',
        coordinates: { latitude: 40.45, longitude: -3.7274 },
        url: 'https://www.emtmadrid.es',
      },
      walkingToStop: {
        coordinates: [
          { latitude: 40.4392, longitude: -3.7335 },
          { latitude: 40.4384, longitude: -3.7319 },
        ],
        steps: [],
        wayIds: [],
        distanceMeters: 200,
        durationMinutes: 3,
        originSnapDistanceMeters: 5,
        destinationSnapDistanceMeters: 5,
        sourceCheckedAt: '2026-11-25',
      },
      walkingFromStop: {
        coordinates: [
          { latitude: 40.45, longitude: -3.7274 },
          { latitude: 40.4504, longitude: -3.7254 },
        ],
        steps: [],
        wayIds: [],
        distanceMeters: 220,
        durationMinutes: 3,
        originSnapDistanceMeters: 5,
        destinationSnapDistanceMeters: 5,
        sourceCheckedAt: '2026-11-25',
      },
      rideSegments: [
        [
          { latitude: 40.4384, longitude: -3.7319 },
          { latitude: 40.45, longitude: -3.7274 },
        ],
      ],
      walkingToStopDistanceMeters: 200,
      walkingFromStopDistanceMeters: 220,
      walkingDistanceMeters: 420,
      transitDistanceMeters: 1500,
      totalDistanceMeters: 1920,
      waitMinutes: 5,
      rideMinutes: 8,
      durationMinutes: 19,
      departureTime: '11:00',
      arrivalTime: '11:08',
      transfers: 0 as const,
      sourceCheckedAt: '2026-11-25',
    };

    const withTransit = await render(
      <CampusMap
        onSelect={jest.fn()}
        places={[]}
        selectedId={null}
        transitRoute={sampleTransitRoute}
      />,
    );
    expect(withTransit.getByTestId('geojson-transit-walk-legs')).toBeTruthy();
    expect(withTransit.getByTestId('geojson-transit-ride-segment')).toBeTruthy();

    const withoutTransit = await render(
      <CampusMap
        onSelect={jest.fn()}
        places={[]}
        selectedId={null}
        transitRoute={null}
      />,
    );
    expect(withoutTransit.queryByTestId('geojson-transit-walk-legs')).toBeNull();
    expect(withoutTransit.queryByTestId('geojson-transit-ride-segment')).toBeNull();
  });
});
