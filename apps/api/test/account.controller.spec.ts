import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Response } from 'express';
import { AccountController } from '../src/account/account.controller';
import type { AuthService, AuthenticatedUser } from '../src/auth/auth.service';
import type { DatabaseService } from '../src/database/database.service';
import type { IncidentsService } from '../src/incidents/incidents.service';

const USER: AuthenticatedUser = {
  id: '2d72bf36-8a74-4ef2-9eaf-2f389b33f9ba',
  email: 'usuario@example.test',
  source: 'bearer',
  role: 'user',
};

describe('AccountController.deleteAccount (RTF finding 02)', () => {
  it('preserves active storage attachments when auth.deleteUser fails, and cleans up after retry succeeds', async () => {
    const cleanedPaths: string[] = [];
    let shouldFailAuthDelete = true;
    let authDeleteCalls = 0;

    const database = {} as DatabaseService;
    const auth = {
      deleteUser: async () => {
        authDeleteCalls += 1;
        if (shouldFailAuthDelete) {
          throw new Error('Auth identity provider unavailable');
        }
      },
      logout: async () => 'unimovil_session=; Max-Age=0',
    } as unknown as AuthService;

    const incidents = {
      listEvidencePathsForUser: async () => ['user/inc-1/photo.webp'],
      cleanupEvidencePaths: async (paths: readonly string[]) => {
        cleanedPaths.push(...paths);
      },
    } as unknown as IncidentsService;

    const controller = new AccountController(database, auth, incidents);
    const headers = new Map<string, string>();
    const response = {
      setHeader: (name: string, value: string) => {
        headers.set(name, value);
      },
    } as unknown as Response;

    await assert.rejects(controller.deleteAccount(USER, response), /unavailable/);
    assert.equal(authDeleteCalls, 1);
    assert.deepEqual(
      cleanedPaths,
      [],
      'storage objects must NOT be deleted while the account remains active',
    );

    shouldFailAuthDelete = false;
    await controller.deleteAccount(USER, response);
    assert.equal(authDeleteCalls, 2);
    assert.deepEqual(cleanedPaths, ['user/inc-1/photo.webp']);
    assert.equal(headers.get('Cache-Control'), 'no-store');
  });
});
