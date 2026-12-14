import { StyleSheet } from 'react-native';
import { colors } from '../theme';
import { fireEvent, render } from '@testing-library/react-native';
import { StateBanner, classifyFailure, HttpFailure } from './index';

it('separates HTTP failures from transport and timeout failures', () => {
  expect(classifyFailure(new TypeError('Failed to fetch'))).toBe('network');
  expect(classifyFailure(Object.assign(new Error(), { name: 'TimeoutError' }))).toBe(
    'network',
  );
  for (const [status, category] of [
    [401, 'permission'],
    [403, 'permission'],
    [400, 'validation'],
    [500, 'server'],
    [429, 'rate_limit'],
    [409, 'conflict'],
  ] as const) {
    expect(classifyFailure(new HttpFailure(status))).toBe(category);
  }
});
it.each(['empty', 'expired', 'undated'] as const)(
  'presents %s as information without an alert or retry',
  async (state) => {
    const view = await render(<StateBanner state={state} onRetry={jest.fn()} />);
    expect(view.queryByRole('alert')).toBeNull();
    expect(view.queryByRole('button')).toBeNull();
  },
);
it('offers a retry only for recoverable failures with an explicit safe action', async () => {
  const view = await render(<StateBanner state="server" />);
  expect(view.getByRole('alert')).toBeTruthy();
  expect(view.queryByRole('button')).toBeNull();
  await view.rerender(<StateBanner state="permission" onRetry={jest.fn()} />);
  expect(view.queryByRole('button')).toBeNull();
});

it.each([
  ['empty', colors.surfaceAlt, colors.ink],
  ['expired', colors.warningSoft, colors.warningText],
  ['undated', colors.warningSoft, colors.warningText],
  ['network', colors.dangerSoft, colors.dangerText],
] as const)('uses semantic styles for %s', async (state, backgroundColor, color) => {
  const view = await render(<StateBanner state={state} message="Detalle" />);
  expect(
    StyleSheet.flatten(view.getByTestId(`state-${state}`).props.style),
  ).toMatchObject({ backgroundColor, borderLeftWidth: 4, borderLeftColor: color });
  expect(StyleSheet.flatten(view.getByText('Detalle').props.style).color).toBe(color);
});
it.each(['network', 'server', 'rate_limit'] as const)(
  'provides an accessible retry for %s',
  async (state) => {
    const onRetry = jest.fn();
    const view = await render(<StateBanner state={state} onRetry={onRetry} />);
    const retry = view.getByRole('button', { name: 'Reintentar' });
    expect(StyleSheet.flatten(retry.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  },
);
