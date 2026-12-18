import { fireEvent, render } from '@testing-library/react-native';
import { ConfirmationForm, OwnIncidentDetail } from './IncidentFollowUp';

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('IncidentFollowUp (HU-055, HU-056, HU-094, HU-100)', () => {
  it('renders status history with >= 12px AA tokens and recovers from detail failure', async () => {
    const onStatus = jest.fn();
    const request = jest
      .fn<Promise<Response>, [string, RequestInit?]>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(
        jsonResponse({
          incident: {
            status: 'in_progress',
            statusHistory: [
              {
                id: 'h1',
                fromStatus: 'received',
                toStatus: 'in_progress',
                createdAt: '2026-12-10T10:00:00Z',
                informantResponse: 'Equipo de mantenimiento avisado.',
              },
            ],
          },
        }),
      );

    const view = await render(
      <OwnIncidentDetail incidentId="inc-1" onStatus={onStatus} request={request} />,
    );

    expect(await view.findByRole('alert')).toBeTruthy();
    await fireEvent.press(view.getByRole('button', { name: 'Reintentar el detalle' }));

    expect(await view.findByText('Estado actual: En proceso')).toBeTruthy();
    expect(
      view.getByText('Respuesta para ti: Equipo de mantenimiento avisado.'),
    ).toBeTruthy();
    expect(onStatus).toHaveBeenCalledWith('inc-1', 'in_progress');

    const serialized = JSON.stringify(view.toJSON());
    const fontSizes = Array.from(
      serialized.matchAll(/"fontSize":(\d+(?:\.\d+)?)/g),
      (match) => Number(match[1]),
    );
    expect(Math.min(...fontSizes)).toBeGreaterThanOrEqual(12);
  });

  it('disables confirmation buttons on closed incidents and surfaces semantic alerts on failure', async () => {
    const request = jest
      .fn<Promise<Response>, [string, RequestInit?]>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const closedView = await render(
      <ConfirmationForm path="/incidents/pub-1" request={request} status="closed" />,
    );
    expect(
      closedView.getByText(
        'Esta incidencia está cerrada y ya no admite confirmaciones.',
      ),
    ).toBeTruthy();
    expect(closedView.queryByRole('button', { name: 'Sigue activo' })).toBeNull();

    const activeView = await render(
      <ConfirmationForm
        path="/incidents/pub-1"
        request={request}
        status="under_review"
      />,
    );
    await fireEvent.press(activeView.getByRole('button', { name: 'Está solucionado' }));
    expect(await activeView.findByRole('alert')).toBeTruthy();

    await fireEvent.press(activeView.getByRole('button', { name: 'Sigue activo' }));
    expect(
      await activeView.findByText('Has indicado que el problema sigue activo.'),
    ).toBeTruthy();
  });
});
