import type { PublicAccessibilityResource } from '@unimovil/contracts';
import { fireEvent, render } from '@testing-library/react-native';
import type { Place } from '../domain/places';
import { MobilityResourcesPanel } from './MobilityResourcesPanel';

const samplePlace: Place = {
  id: 'osm-way-15431483',
  name: 'Facultad de Farmacia',
  category: 'building',
  coordinates: { latitude: 40.445, longitude: -3.726 },
  aliases: [],
  source: {
    url: 'https://www.openstreetmap.org/way/15431483',
    license: 'ODbL-1.0',
    checkedAt: '2026-11-23',
  },
};

function makeAccessibilityResource(
  overrides: Partial<PublicAccessibilityResource>,
): PublicAccessibilityResource {
  return {
    publicId: 'acc-default',
    placePublicId: samplePlace.id,
    placeName: samplePlace.name,
    resourceType: 'ramp',
    title: 'Rampa de acceso principal',
    affectedScope: 'Entrada sur',
    operationalNote: null,
    coordinates: samplePlace.coordinates,
    certaintyStatus: 'confirmed',
    isVerifiedAccessible: true,
    sourceName: 'Revisión autorizada UniMovil',
    sourceKind: 'internal_review',
    sourceReference: null,
    sourceLicense: 'Revisión interna UniMovil',
    checkedAt: '2026-11-29T10:00:00Z',
    reviewDueAt: '2027-02-27T10:00:00Z',
    isOutdated: false,
    restrictionSummary: null,
    restrictionStartsAt: null,
    restrictionExpiresAt: null,
    authorityNotice:
      'Revisión interna de UniMovil. No constituye certificación oficial de la UCM.',
    updatedAt: '2026-11-29T10:00:00Z',
    ...overrides,
  };
}

describe('MobilityResourcesPanel', () => {
  it('displays published certainty statuses, active restrictions, provenance and non-certification notice', async () => {
    const confirmedRamp = makeAccessibilityResource({
      publicId: 'acc-confirmed',
      title: 'Rampa verificada sur',
      affectedScope: 'Puerta sur',
      certaintyStatus: 'confirmed',
      isVerifiedAccessible: true,
      sourceName: 'Inspección UniMovil',
      checkedAt: '2026-11-28T09:30:00Z',
      isOutdated: false,
    });
    const affectedElevator = makeAccessibilityResource({
      publicId: 'acc-affected',
      resourceType: 'elevator',
      title: 'Ascensor del vestíbulo',
      affectedScope: 'Vestíbulo central',
      certaintyStatus: 'affected',
      isVerifiedAccessible: false,
      sourceName: 'Mantenimiento Campus',
      checkedAt: '2026-11-30T08:00:00Z',
      restrictionSummary: 'Fuera de servicio temporal por revisión técnica.',
      isOutdated: false,
    });

    const view = await render(
      <MobilityResourcesPanel
        accessibility={[confirmedRamp, affectedElevator]}
        currentLocation={null}
        onRequestLocation={jest.fn()}
        onRouteToPlace={jest.fn()}
        onViewPlace={jest.fn()}
        places={[samplePlace]}
      />,
    );

    await fireEvent.press(view.getByText('Accesibilidad y movilidad'));

    expect(
      view.getByText(
        'Revisión interna de UniMovil. No es una certificación oficial de la UCM.',
      ),
    ).toBeTruthy();
    expect(view.getByText('Rampa verificada sur')).toBeTruthy();
    expect(view.getByText('Puerta sur · Confirmado')).toBeTruthy();
    expect(
      view.getByText(
        'Fuente: Inspección UniMovil · Fecha de comprobación: 2026-11-28T09:30:00Z',
      ),
    ).toBeTruthy();

    expect(view.getByText('Ascensor del vestíbulo')).toBeTruthy();
    expect(view.getByText('Vestíbulo central · Afectado')).toBeTruthy();
    expect(
      view.getByText('Fuera de servicio temporal por revisión técnica.'),
    ).toBeTruthy();
    expect(view.queryByText('Información antigua · revisión pendiente.')).toBeNull();
  });

  it('shows the outdated warning and degrades expired accessibility records to unknown', async () => {
    const outdatedConfirmed = makeAccessibilityResource({
      publicId: 'acc-expired-confirmed',
      title: 'Rampa con revisión vencida',
      affectedScope: 'Acceso lateral',
      certaintyStatus: 'confirmed',
      isVerifiedAccessible: true,
      checkedAt: '2026-06-01T10:00:00Z',
      reviewDueAt: '2026-08-30T10:00:00Z',
      isOutdated: true,
    });
    const outdatedAffected = makeAccessibilityResource({
      publicId: 'acc-expired-affected',
      title: 'Elevador con restricción caducada',
      affectedScope: 'Planta baja',
      certaintyStatus: 'affected',
      isVerifiedAccessible: false,
      checkedAt: '2026-07-01T10:00:00Z',
      reviewDueAt: '2026-09-29T10:00:00Z',
      restrictionSummary: 'Restricción vencida pendiente de comprobar',
      isOutdated: true,
    });

    const view = await render(
      <MobilityResourcesPanel
        accessibility={[outdatedConfirmed, outdatedAffected]}
        currentLocation={null}
        onRequestLocation={jest.fn()}
        onRouteToPlace={jest.fn()}
        onViewPlace={jest.fn()}
        places={[samplePlace]}
      />,
    );

    await fireEvent.press(view.getByText('Accesibilidad y movilidad'));

    expect(view.getByText('Acceso lateral · Desconocido')).toBeTruthy();
    expect(view.getByText('Planta baja · Desconocido')).toBeTruthy();
    expect(view.queryByText('Acceso lateral · Confirmado')).toBeNull();
    expect(view.queryByText('Restricción vencida pendiente de comprobar')).toBeNull();
    expect(view.getAllByText('Información antigua · revisión pendiente.')).toHaveLength(
      2,
    );
  });
});
