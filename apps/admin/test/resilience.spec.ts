import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';
import { adminApiClient, AdminApiError } from '../src/api/admin-client';
import { NoticesManagementView } from '../src/components/NoticesManagementView';

test('normalizes failed reads, never forwards private text and limits retries', async () => {
  const secret = 'SELECT email FROM accounts /srv/auth Bearer abc C:/private stack';
  for (const [status, category, retryable] of [
    [0, 'network', true],
    [401, 'permission', false],
    [403, 'permission', false],
    [409, 'conflict', false],
    [500, 'server', true],
  ] as const) {
    await assert.rejects(
      adminApiClient.getSession(async () => {
        if (!status) throw new TypeError(secret);
        return new Response(JSON.stringify({ message: secret, stack: secret }), {
          status,
        });
      }),
      (error: unknown) => {
        assert.ok(error instanceof AdminApiError);
        assert.equal(error.category, category);
        assert.equal(error.retryable, retryable);
        assert.doesNotMatch(error.message, /SELECT|Bearer|private|srv|stack/);
        return true;
      },
    );
  }
  await assert.rejects(
    adminApiClient.getSession(async () => new Response(secret)),
    { category: 'server' },
  );
  await assert.rejects(
    adminApiClient.signIn('', '', async () => new Response(secret, { status: 500 })),
    { retryable: false },
  );
});

test('keeps the active notice draft after an uncertain creation without automatic replay', async (context) => {
  let saves = 0;
  context.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    if (init.method === 'POST') {
      saves++;
      throw new TypeError('SELECT private');
    }
    return Response.json({ notices: [], total: 0 });
  });
  const environment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
  };
  const previous = environment.IS_REACT_ACT_ENVIRONMENT;
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot();
  const field = (id: string) =>
    root.container.queryAll((node) => node.props.id === id)[0]!;
  const form = () => root.container.queryAll((node) => node.type === 'form')[0]!;
  try {
    await act(async () =>
      root.render(
        createElement(NoticesManagementView, {
          onStatusNotice: () => {},
          onSessionExpired: () => {},
        }),
      ),
    );
    const start = root.container.queryAll(
      (node) => node.type === 'button' && node.children.includes('Nuevo aviso'),
    )[0]!;
    await act(async () => start.props.onClick());
    for (const id of [
      'notice-title',
      'notice-body',
      'notice-summary',
      'notice-zone',
      'notice-source-name',
    ]) {
      await act(async () => {
        form().props.onChangeCapture();
        field(id).props.onChange({ target: { value: 'Obras en el acceso norte' } });
      });
    }
    await act(async () => {
      form().props.onSubmit({ preventDefault: () => {} });
    });
    assert.equal(saves, 1);
    assert.equal(field('notice-title').props.value, 'Obras en el acceso norte');
    assert.equal(form().props['data-dirty'], true);
    const alert = root.container.queryAll((node) => node.props.role === 'alert')[0]!;
    assert.match(JSON.stringify(alert.toJSON()), /conexión/);
    assert.doesNotMatch(JSON.stringify(alert.toJSON()), /SELECT/);
  } finally {
    await act(async () => root.unmount());
    environment.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});
