import { fireEvent, render } from '@testing-library/react-native';
import { colors } from '../../../shared/theme';
import { StateBanner } from '../../../shared/errors';
import { type Place } from '../domain/places';
import { CAMPUS_TRANSIT, transitStopAsPlace } from '../domain/transit';
import { PlaceResults } from './PlaceResults';
import { RoutePlanner } from './RoutePlanner';
import { TransitPanel } from './TransitPanel';
import { NearbyPlaces } from './NearbyPlaces';
import { MobilityResourcesPanel } from './MobilityResourcesPanel';

const TEST_PLACES: Place[] = CAMPUS_TRANSIT.stops
  .slice(0, 2)
  .map((stop) => transitStopAsPlace(stop));

function relativeLuminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(hex.slice(1 + offset, 3 + offset), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: string, background: string): number {
  const lumA = relativeLuminance(foreground);
  const lumB = relativeLuminance(background);
  return (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
}

describe('Sprint 13 accessibility regressions (HU-095)', () => {
  it('meets WCAG 2.2 AA normal-text contrast (>= 4.5:1) across shared semantic tokens', () => {
    const pairs: Array<[string, string, string]> = [
      ['ink on surface', colors.ink, colors.surface],
      ['ink on canvas', colors.ink, colors.canvas],
      ['muted on surface', colors.muted, colors.surface],
      ['muted on canvas', colors.muted, colors.canvas],
      ['muted on surfaceAlt', colors.muted, colors.surfaceAlt],
      ['universityRed on surface', colors.universityRed, colors.surface],
      ['googleBlue on surface', colors.googleBlue, colors.surface],
      ['googleBlue on googleBlueSoft', colors.googleBlue, colors.googleBlueSoft],
      ['googleBlue on canvas', colors.googleBlue, colors.canvas],
      ['surface on googleBlue', colors.surface, colors.googleBlue],
      [
        'googleBlueDark on googleBlueSoft',
        colors.googleBlueDark,
        colors.googleBlueSoft,
      ],
      ['success on surface', colors.success, colors.surface],
      ['success on #E8F5EE', colors.success, '#E8F5EE'],
      ['error on surface', colors.error, colors.surface],
      ['error on #FCE8EC', colors.error, '#FCE8EC'],
    ];

    for (const [label, fg, bg] of pairs) {
      expect({
        pair: label,
        passesAA: contrastRatio(fg, bg) >= 4.5,
      }).toEqual({ pair: label, passesAA: true });
    }
  });

  it('announces StateBanner errors assertively and empty/expired states politely with labeled retry', async () => {
    const onRetry = jest.fn();
    const errorView = await render(
      <StateBanner state="network" onRetry={onRetry} offline />,
    );
    const alertRegion = errorView.getByRole('alert');
    expect(alertRegion.props.accessibilityLiveRegion).toBe('assertive');

    const retryButton = errorView.getByRole('button', { name: 'Reintentar' });
    await fireEvent.press(retryButton);
    expect(onRetry).toHaveBeenCalledTimes(1);

    const emptyView = await render(<StateBanner state="empty" />);
    expect(emptyView.getByText('Sin resultados')).toBeTruthy();
    expect(JSON.stringify(emptyView.toJSON())).toContain(
      '"accessibilityLiveRegion":"polite"',
    );
  });

  it('hides decorative +/- icons and preserves operable textual alternatives without the map', async () => {
    const [origin, destination] = TEST_PLACES;
    expect(origin).toBeDefined();
    expect(destination).toBeDefined();

    const transitView = await render(
      <TransitPanel
        dataset={CAMPUS_TRANSIT}
        selectedLineId={null}
        selectedStopId={null}
        onSelectLine={jest.fn()}
        onSelectStop={jest.fn()}
        onRouteToStop={jest.fn()}
      />,
    );
    expect(transitView.queryByText('+')).toBeNull();
    expect(
      transitView.getByText('+', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true);

    const nearbyView = await render(
      <NearbyPlaces
        places={TEST_PLACES}
        currentLocation={null}
        onRequestLocation={jest.fn()}
        onViewPlace={jest.fn()}
        onRouteToPlace={jest.fn()}
      />,
    );
    expect(nearbyView.queryByText('+')).toBeNull();
    expect(
      nearbyView.getByText('+', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true);

    const mobilityView = await render(
      <MobilityResourcesPanel
        places={TEST_PLACES}
        currentLocation={null}
        onRequestLocation={jest.fn()}
        onViewPlace={jest.fn()}
        onRouteToPlace={jest.fn()}
      />,
    );
    expect(mobilityView.queryByText('+')).toBeNull();
    expect(
      mobilityView.getByText('+', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true);

    const onSelectPlace = jest.fn();
    const listView = await render(
      <PlaceResults
        places={TEST_PLACES}
        query=""
        selectedId={origin!.id}
        onSelect={onSelectPlace}
        onClear={jest.fn()}
      />,
    );
    const firstPlaceButton = listView.getByRole('button', {
      name: new RegExp(`${origin!.name}.*seleccionado`, 'i'),
    });
    expect(firstPlaceButton.props.accessibilityState).toEqual({ selected: true });
    await fireEvent.press(firstPlaceButton);
    expect(onSelectPlace).toHaveBeenCalledWith(origin);

    const routeView = await render(
      <RoutePlanner
        currentLocation={null}
        destinationId={destination!.id}
        expandRequest={1}
        mapSelectionTarget={null}
        onDestinationChange={jest.fn()}
        onOriginChange={jest.fn()}
        onPickOnMap={jest.fn()}
        onRouteChange={jest.fn()}
        onSelectStep={jest.fn()}
        onSelectTransitLine={jest.fn()}
        onUseCurrentLocation={jest.fn()}
        places={TEST_PLACES}
        originId={origin!.id}
        originUsesCurrentLocation={false}
        selectedStepIndex={null}
      />,
    );
    expect(routeView.queryByText('−')).toBeNull();
    expect(
      routeView.getByText('−', { includeHiddenElements: true }).props
        .accessibilityElementsHidden,
    ).toBe(true);
    expect(routeView.getAllByRole('radio').length).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify(routeView.toJSON())).toContain(
      '"accessibilityRole":"radiogroup"',
    );
    expect(routeView.getByRole('checkbox')).toBeTruthy();
  });
});
