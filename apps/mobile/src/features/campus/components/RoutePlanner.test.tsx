import { fireEvent, render } from '@testing-library/react-native';
import type { PublicNotice } from '@unimovil/contracts';
import {
  CAMPUS_TRANSIT,
  calculateTransitRoute,
  transitStopAsPlace,
} from '../domain/transit';
import { RoutePlanner } from './RoutePlanner';

describe('RoutePlanner', () => {
  it('shows a scheduled direct bus alternative with both walking legs', async () => {
    const line = CAMPUS_TRANSIT.lines.find((candidate) =>
      candidate.patterns.some((pattern) => pattern.stopIds.length > 1),
    )!;
    const pattern = line.patterns.find((candidate) => candidate.stopIds.length > 1)!;
    const originStop = CAMPUS_TRANSIT.stops.find(
      (stop) => stop.id === pattern.stopIds[0],
    )!;
    const destinationStop = CAMPUS_TRANSIT.stops.find(
      (stop) => stop.id === pattern.stopIds[pattern.stopIds.length - 1],
    )!;
    const origin = transitStopAsPlace(originStop);
    const destination = transitStopAsPlace(destinationStop);
    const now = new Date('2026-11-25T05:30:00.000Z');
    const expectedRoute = calculateTransitRoute(
      origin.coordinates,
      destination.coordinates,
      now,
    );
    const onSelectTransitLine = jest.fn();

    const view = await render(
      <RoutePlanner
        currentLocation={null}
        destinationId={destination.id}
        expandRequest={1}
        mapSelectionTarget={null}
        now={now}
        onDestinationChange={jest.fn()}
        onOriginChange={jest.fn()}
        onPickOnMap={jest.fn()}
        onRouteChange={jest.fn()}
        onSelectStep={jest.fn()}
        onSelectTransitLine={onSelectTransitLine}
        onUseCurrentLocation={jest.fn()}
        originId={origin.id}
        originUsesCurrentLocation={false}
        places={[origin, destination]}
        selectedStepIndex={null}
      />,
    );

    expect(expectedRoute).not.toBeNull();
    await fireEvent.press(view.getByText('Autobús'));

    expect(onSelectTransitLine).toHaveBeenCalledWith(expectedRoute!.lineId);
    expect(
      view.getByText(
        `Autobús ${expectedRoute!.lineReference} · ${expectedRoute!.headsign}`,
      ),
    ).toBeTruthy();
    expect(
      view.getByText(new RegExp(`Camina .* hasta ${expectedRoute!.originStop.name}`)),
    ).toBeTruthy();
    expect(
      view.getByText(new RegExp(`Baja en ${expectedRoute!.destinationStop.name}`)),
    ).toBeTruthy();
    expect(view.getByText(/horario estático comprobado/i)).toBeTruthy();
  });

  it('displays an advisory banner when active notices affect routing', async () => {
    const origin = transitStopAsPlace(CAMPUS_TRANSIT.stops[0]!);
    const destination = transitStopAsPlace(CAMPUS_TRANSIT.stops[1]!);
    const routingNotice: PublicNotice = {
      publicId: 'notice-route-impact',
      title: 'Corte peatonal por obras en acceso norte',
      summary: 'Acceso cerrado temporalmente.',
      body: 'Utiliza el acceso sur para acceder al edificio.',
      category: 'closure',
      priority: 'high',
      affectedZone: 'Facultad de Informática',
      placeId: destination.id,
      startsAt: '2026-11-29T08:00:00.000Z',
      expiresAt: '2026-11-29T20:00:00.000Z',
      updatedAt: '2026-11-29T09:00:00.000Z',
      sourceName: 'Obras Campus',
      isRestriction: true,
      affectsRouting: true,
      routeImpactNote: 'Paso cortado: desvío señalizado por la puerta sur.',
    };

    const view = await render(
      <RoutePlanner
        currentLocation={null}
        destinationId={destination.id}
        expandRequest={1}
        mapSelectionTarget={null}
        notices={[routingNotice]}
        now={new Date('2026-11-29T12:00:00.000Z')}
        onDestinationChange={jest.fn()}
        onOriginChange={jest.fn()}
        onPickOnMap={jest.fn()}
        onRouteChange={jest.fn()}
        onSelectStep={jest.fn()}
        onSelectTransitLine={jest.fn()}
        onUseCurrentLocation={jest.fn()}
        originId={origin.id}
        originUsesCurrentLocation={false}
        places={[origin, destination]}
        selectedStepIndex={null}
      />,
    );

    expect(view.getByText('Avisos del campus que pueden afectar a rutas')).toBeTruthy();
    expect(
      view.getByText(
        'No se ha comprobado si la ruta atraviesa estas zonas; el trazado no se modifica automáticamente.',
      ),
    ).toBeTruthy();
    expect(view.getByText('Corte peatonal por obras en acceso norte')).toBeTruthy();
    expect(
      view.getByText('Paso cortado: desvío señalizado por la puerta sur.'),
    ).toBeTruthy();
    expect(view.getByText('Fuente oficial: Obras Campus')).toBeTruthy();
  });

  it('does not display an advisory banner when notices do not affect routing', async () => {
    const origin = transitStopAsPlace(CAMPUS_TRANSIT.stops[0]!);
    const destination = transitStopAsPlace(CAMPUS_TRANSIT.stops[1]!);
    const nonRoutingNotice: PublicNotice = {
      publicId: 'notice-info',
      title: 'Aviso meramente informativo',
      summary: 'No afecta al tránsito.',
      body: 'Todo transcurre con normalidad.',
      category: 'general',
      priority: 'low',
      affectedZone: 'Campus Central',
      startsAt: '2026-11-29T08:00:00.000Z',
      expiresAt: '2026-11-29T20:00:00.000Z',
      updatedAt: '2026-11-29T09:00:00.000Z',
      sourceName: 'Conserjería UCM',
      isRestriction: false,
      affectsRouting: false,
    };

    const view = await render(
      <RoutePlanner
        currentLocation={null}
        destinationId={destination.id}
        expandRequest={1}
        mapSelectionTarget={null}
        notices={[nonRoutingNotice]}
        now={new Date('2026-11-29T12:00:00.000Z')}
        onDestinationChange={jest.fn()}
        onOriginChange={jest.fn()}
        onPickOnMap={jest.fn()}
        onRouteChange={jest.fn()}
        onSelectStep={jest.fn()}
        onSelectTransitLine={jest.fn()}
        onUseCurrentLocation={jest.fn()}
        originId={origin.id}
        originUsesCurrentLocation={false}
        places={[origin, destination]}
        selectedStepIndex={null}
      />,
    );

    expect(view.queryByText('Avisos del campus que pueden afectar a rutas')).toBeNull();
  });

  it('emits transit route updates, disables spellcheck, and clears interval on unmount', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    try {
      jest.setSystemTime(new Date('2026-11-25T05:30:00.000Z'));
      const line = CAMPUS_TRANSIT.lines.find((candidate) =>
        candidate.patterns.some((item) => item.stopIds.length > 1),
      )!;
      const pattern = line.patterns.find((item) => item.stopIds.length > 1)!;
      const origin = transitStopAsPlace(
        CAMPUS_TRANSIT.stops.find((stop) => stop.id === pattern.stopIds[0])!,
      );
      const destination = transitStopAsPlace(
        CAMPUS_TRANSIT.stops.find(
          (stop) => stop.id === pattern.stopIds[pattern.stopIds.length - 1],
        )!,
      );
      const onTransitRouteChange = jest.fn();
      const clearIntervalSpy = jest.spyOn(globalThis, 'clearInterval');

      const view = await render(
        <RoutePlanner
          currentLocation={null}
          destinationId={destination.id}
          expandRequest={1}
          mapSelectionTarget={null}
          onDestinationChange={jest.fn()}
          onOriginChange={jest.fn()}
          onPickOnMap={jest.fn()}
          onRouteChange={jest.fn()}
          onSelectStep={jest.fn()}
          onSelectTransitLine={jest.fn()}
          onTransitRouteChange={onTransitRouteChange}
          onUseCurrentLocation={jest.fn()}
          originId={origin.id}
          originUsesCurrentLocation={false}
          places={[origin, destination]}
          selectedStepIndex={null}
        />,
      );

      expect(view.getByLabelText('Origen de la ruta').props.spellCheck).toBe(false);
      expect(view.getByLabelText('Destino de la ruta').props.spellCheck).toBe(false);

      await fireEvent.press(view.getByText('Autobús'));
      const lastTransitCall =
        onTransitRouteChange.mock.calls[
          onTransitRouteChange.mock.calls.length - 1
        ]?.[0];
      expect(lastTransitCall).not.toBeNull();
      expect(lastTransitCall.rideSegments.length).toBeGreaterThan(0);

      await fireEvent.press(view.getByText('A pie'));
      expect(onTransitRouteChange).toHaveBeenLastCalledWith(null);

      await view.unmount();
      expect(clearIntervalSpy).toHaveBeenCalled();
      clearIntervalSpy.mockRestore();
    } finally {
      jest.useRealTimers();
    }
  });
});
