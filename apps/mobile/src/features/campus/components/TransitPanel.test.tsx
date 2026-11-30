import { fireEvent, render } from '@testing-library/react-native';
import { useState } from 'react';
import {
  CAMPUS_TRANSIT,
  getLineStops,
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

  it('shows upcoming departures for a selected line even when other lines depart earlier (RTF 03)', async () => {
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
});
