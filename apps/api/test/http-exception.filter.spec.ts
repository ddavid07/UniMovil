import { HttpException, type ArgumentsHost } from '@nestjs/common';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiErrorResponseSchema } from '@unimovil/contracts';
import { HttpExceptionFilter } from '../src/common/http-exception.filter';

function handle(error: unknown, method = 'GET') {
  let status = 0;
  let payload: unknown;
  const http = {
    getRequest: () => ({ method }),
    getResponse: () => ({
      status(value: number) {
        status = value;
        return this;
      },
      json(value: unknown) {
        payload = value;
      },
    }),
  };
  new HttpExceptionFilter().catch(error, { switchToHttp: () => http } as ArgumentsHost);
  return { status, body: apiErrorResponseSchema.parse(payload) };
}

test('unexpected errors never expose SQL, paths or stack traces', () => {
  const { status, body } = handle(
    new Error('SELECT secret FROM accounts C:/private /srv/app'),
  );
  assert.equal(status, 500);
  assert.equal(body.category, 'server');
  assert.doesNotMatch(JSON.stringify(body), /stack|SELECT|private|srv|secret/);
  assert.ok(body.requestId);
});
test('retains the HTTP status, safe category and operation-specific retry policy', () => {
  for (const [status, category] of [
    [401, 'permission'],
    [403, 'permission'],
    [400, 'validation'],
    [404, 'not_found'],
    [429, 'rate_limit'],
  ] as const) {
    const error = new HttpException('private@example.org', status);
    const result = handle(error);
    assert.equal(result.status, status);
    assert.equal(result.body.category, category);
    assert.equal(result.body.retryable, status === 429);
    assert.equal(handle(error, 'POST').body.retryable, false);
    assert.doesNotMatch(result.body.message, /private/);
  }
});
test('retains both audited and explicit conflict codes', () => {
  for (const code of ['CATEGORY_IN_USE', 'LAST_ADMIN_PROTECTED', 'CONFLICT_REVISION']) {
    for (const error of [
      new HttpException({ code }, 409),
      Object.assign(new HttpException('private', 409), { businessCode: code }),
    ]) {
      const { status, body } = handle(error);
      assert.equal(status, 409);
      assert.equal(body.category, 'conflict');
      assert.equal(body.code, code);
    }
  }
});
