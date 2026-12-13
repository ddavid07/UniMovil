import { render } from '@testing-library/react-native';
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
