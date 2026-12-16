import { fireEvent, render } from '@testing-library/react-native';
import { useState } from 'react';
import {
  CAMPUS_TRANSIT,
  getLineStops,
  parseTransitDataset,
  upcomingDeparturesForStop,
} from '../domain/transit';
import { TransitPanel } from './TransitPanel';

describe('TransitPanel', () => {
  it('shows a selected direction, ordered stops, and static departures with their source', async () => {
    const now = new Date('2026-11-25T06:00:00.000Z');
    const selected = CAMPUS_TRANSIT.lines.flatMap((candidateLine) =>
      candidateLine.patterns.flatMap((candidatePattern) => {
        const candidateStops = getLineStops(
          candidateLine,
          CAMPUS_TRANSIT.stops,
          candidatePattern.id,
        );
        const stop = candidateStops.find((candidate) =>
          upcomingDeparturesForStop(candidate.id, now, CAMPUS_TRANSIT).some(
            (departure) => departure.lineId === candidateLine.id,
          ),
        );
        return stop ? [{ line: candidateLine, pattern: candidatePattern, stop }] : [];
      }),
    )[0]!;
    const { line, pattern, stop } = selected;
    const onSelectLine = jest.fn();

    function Harness() {
      const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
      const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
      return (
        <TransitPanel
          dataset={CAMPUS_TRANSIT}
          onRouteToStop={jest.fn()}
          onSelectLine={(selectedLine) => {
            onSelectLine(selectedLine);
            setSelectedLineId(selectedLine.id);
          }}
          onSelectStop={(stop) => setSelectedStopId(stop.id)}
          selectedLineId={selectedLineId}
          selectedStopId={selectedStopId}
          now={now}
        />
      );
    }

    const view = await render(<Harness />);

    await fireEvent.press(view.getByText('Autobuses y paradas'));
    await fireEvent.press(
      view.getByLabelText(`${line.reference}: ${pattern.headsign}`),
    );
    expect(onSelectLine).toHaveBeenCalledWith(line);
    expect(view.getByText(`Línea ${line.reference}: ${line.name}`)).toBeTruthy();
    expect(view.getAllByText(pattern.headsign, { exact: true }).length).toBeGreaterThan(
      0,
    );

    await fireEvent.press(view.getByText(stop.name));
    expect(view.getByText('Próximas salidas programadas')).toBeTruthy();
    expect(view.getByText(/Open Data Commons Attribution License/)).toBeTruthy();
    expect(view.getByText('Consultar avisos de EMT Madrid')).toBeTruthy();
  });

  it('shows upcoming departures for a selected line even when other lines depart earlier', async () => {
    const mondayMorning = new Date('2026-11-30T06:06:16.000Z'); // 07:06:16 Europe/Madrid
    const line44 = CAMPUS_TRANSIT.lines.find((item) => item.reference === '44')!;
    const stopCristoRey = CAMPUS_TRANSIT.stops.find((item) => item.id === '4514')!;
    const pattern = line44.patterns.find((p) => p.stopIds.includes(stopCristoRey.id))!;

    const view = await render(
      <TransitPanel
        dataset={CAMPUS_TRANSIT}
        onRouteToStop={jest.fn()}
        onSelectLine={jest.fn()}
        onSelectStop={jest.fn()}
        selectedLineId={line44.id}
        selectedStopId={stopCristoRey.id}
        now={mondayMorning}
      />,
    );

    await fireEvent.press(view.getByText('Autobuses y paradas'));
    expect(view.getByText(`Línea ${line44.reference}: ${line44.name}`)).toBeTruthy();
    expect(view.getByText(new RegExp(`44 · 07:10`))).toBeTruthy();
    expect(pattern.stopIds).toContain(stopCristoRey.id);
  });

  it('displays the 4 separated GTFS dates, outdated/undeclared alerts, manual provisional provenance and deactivated empty state', async () => {
    const refNow = new Date('2026-12-02T10:00:00.000Z');
    const outdatedDataset = parseTransitDataset({
      source: {
        name: 'EMT Madrid',
        datasetUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
        license: 'Open Data Commons Attribution License',
        licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
        checkedAt: '2026-12-02T12:00:00.000Z',
        updatedAt: '2026-11-20T04:00:00.000Z',
        lastImportedAt: '2026-12-01T08:30:00.000Z',
        declaredServiceStart: '2026-11-01',
        declaredServiceEnd: '2026-11-30',
        validityState: 'outdated',
        timeZone: 'Europe/Madrid',
        archiveSha256: 'b'.repeat(64),
        schedulesAreRealtime: false,
      },
      services: [],
      serviceExceptions: [],
      stops: [
        {
          id: 'manual-stop-p1',
          sourceKind: 'manual',
          name: 'Parada Provisional Obras',
          reference: 'P-01',
          coordinates: { latitude: 40.445, longitude: -3.726 },
          url: '',
          manualQualityStatus: 'provisional',
        },
      ],
      lines: [
        {
          id: 'manual-line-m1',
          sourceKind: 'manual',
          reference: 'M1',
          name: 'Lanzadera Provisional',
          url: '',
          color: '#D52B1E',
          textColor: '#FFFFFF',
          manualQualityStatus: 'provisional',
          stopIds: ['manual-stop-p1'],
          patterns: [
            {
              id: 'm1-dir0',
              directionId: '0',
              headsign: 'Circular Campus',
              stopIds: ['manual-stop-p1'],
              shapeDistances: [null],
              shapes: [],
              trips: [],
            },
          ],
        },
      ],
    });

    const view = await render(
      <TransitPanel
        dataset={outdatedDataset}
        now={refNow}
        onRouteToStop={jest.fn()}
        onSelectLine={jest.fn()}
        onSelectStop={jest.fn()}
        selectedLineId="manual-line-m1"
        selectedStopId="manual-stop-p1"
      />,
    );

    await fireEvent.press(view.getByText('Autobuses y paradas'));
    expect(view.getByText('2026-11-01 a 2026-11-30')).toBeTruthy();
    expect(
      view.getByText(
        'Periodo de servicio declarado: 2026-11-01 a 2026-11-30 · Estado: Desactualizado',
      ),
    ).toBeTruthy();
    expect(
      view.getByText(
        'Actualización del proveedor: 2026-11-20 · Importación: 2026-12-01 · Última comprobación: 2026-12-02',
      ),
    ).toBeTruthy();
    expect(view.getByText('Origen: Registro manual · Provisional.')).toBeTruthy();
    expect(
      view.getByText('Origen de la parada: Registro manual · Provisional.'),
    ).toBeTruthy();

    const undeclaredEmptyDataset = parseTransitDataset({
      source: {
        ...outdatedDataset.source,
        declaredServiceStart: null,
        declaredServiceEnd: null,
        validityState: 'unknown',
      },
      services: [],
      serviceExceptions: [],
      stops: [],
      lines: [],
    });

    await view.rerender(
      <TransitPanel
        dataset={undeclaredEmptyDataset}
        now={refNow}
        onRouteToStop={jest.fn()}
        onSelectLine={jest.fn()}
        onSelectStop={jest.fn()}
        selectedLineId={null}
        selectedStopId={null}
      />,
    );

    expect(view.getByText('Vigencia desconocida')).toBeTruthy();
    expect(
      view.getByText('No hay líneas de autobús activas en el conjunto publicado.'),
    ).toBeTruthy();
    expect(
      view.getByText(
        'Periodo de servicio declarado: No declarado · Estado: No declarado',
      ),
    ).toBeTruthy();
  });

  it('matches accented bus line names and headsigns when searching without accents', async () => {
    const accentedDataset = parseTransitDataset({
      source: CAMPUS_TRANSIT.source,
      services: [],
      serviceExceptions: [],
      stops: [
        {
          id: 'manual-stop-pp',
          sourceKind: 'manual',
          name: 'Parada Príncipe Pío',
          reference: 'PP-1',
          coordinates: { latitude: 40.4455, longitude: -3.7262 },
          url: '',
          manualQualityStatus: 'confirmed',
        },
      ],
      lines: [
        {
          id: 'manual-line-pp',
          sourceKind: 'manual',
          reference: 'U1',
          name: 'Lanzadera Estación Príncipe Pío',
          url: '',
          color: '#163C6B',
          textColor: '#FFFFFF',
          manualQualityStatus: 'confirmed',
          stopIds: ['manual-stop-pp'],
          patterns: [
            {
              id: 'u1-dir0',
              directionId: '0',
              headsign: 'Estación de Moncloa',
              stopIds: ['manual-stop-pp'],
              shapeDistances: [null],
              shapes: [],
              trips: [],
            },
          ],
        },
      ],
    });

    const view = await render(
      <TransitPanel
        dataset={accentedDataset}
        onRouteToStop={jest.fn()}
        onSelectLine={jest.fn()}
        onSelectStop={jest.fn()}
        selectedLineId={null}
        selectedStopId={null}
      />,
    );

    await fireEvent.press(view.getByText('Autobuses y paradas'));
    await fireEvent.changeText(
      view.getByLabelText('Buscar línea de autobús'),
      'principe pio',
    );

    expect(view.getByRole('button', { name: /U1:/ })).toBeTruthy();
  });
});
