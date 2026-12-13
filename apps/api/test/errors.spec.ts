import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiErrorResponseSchema, normalizeApiError } from '@unimovil/contracts';

test('accepts supported categories and rejects malformed envelopes', () => {
  const base = normalizeApiError(400);
  for (const category of [
    'network',
    'server',
    'permission',
    'validation',
    'not_found',
    'conflict',
    'expired',
    'rate_limit',
    'unknown',
  ]) {
    assert.ok(apiErrorResponseSchema.safeParse({ ...base, category }).success);
  }
  for (const patch of [
    { category: 'empty' },
    { code: '' },
    { message: ' ' },
    { retryable: 1 },
    { stack: 'trace' },
    { requestId: 42 },
  ]) {
    assert.equal(
      apiErrorResponseSchema.safeParse({ ...base, ...patch }).success,
      false,
    );
  }
});

test('discards all untrusted fields including personal data and technical details', () => {
  for (const secret of [
    'SELECT * FROM accounts',
    '/srv/private',
    'C:/Users/private',
    'Bearer abc',
    'a@example.org',
    'password=123',
    'Ana López',
  ]) {
    assert.deepEqual(
      normalizeApiError(500, {
        stack: secret,
        code: secret,
        message: secret,
        requestId: secret,
      }),
      normalizeApiError(500),
    );
  }
});
