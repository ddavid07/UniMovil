import assert from 'node:assert/strict';
import { IncomingMessage, ServerResponse, type RequestListener } from 'node:http';
import { Socket } from 'node:net';
import { after, before, it } from 'node:test';
import { Module, type INestApplication } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { NestFactory } from '@nestjs/core';
import { NotificationsService } from '../src/account/notifications.service';
import { PersonalizationController } from '../src/account/personalization.controller';
import { PersonalizationService } from '../src/account/personalization.service';
import { AuthGuard } from '../src/auth/auth.guard';
import { AuthService, type AuthenticatedUser } from '../src/auth/auth.service';

const actor: AuthenticatedUser = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: null,
  role: 'user',
  source: 'cookie',
};
export const resourceId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const origin = 'https://campus.invalid';
interface Endpoint {
  method: 'GET' | 'PATCH' | 'POST' | 'DELETE';
  path: string;
  service: keyof PersonalizationService | keyof NotificationsService;
  status: number;
  body?: Record<string, unknown>;
  id?: string;
  fullActor?: boolean;
  invalidBody?: Record<string, unknown>;
}

export function verifyPrivateEndpoints(endpoints: Endpoint[]) {
  let app: INestApplication;

  const calls: { name: string; args: unknown[] }[] = [];
  before(async () => {
    const handlersFor = (
      service: typeof PersonalizationService | typeof NotificationsService,
    ) =>
      Object.fromEntries(
        endpoints
          .filter(({ service: name }) => name in service.prototype)
          .map(({ service: name }) => [
            name,
            (...args: unknown[]) => {
              calls.push({ name, args });
              return {};
            },
          ]),
      );
    @Module({
      controllers: [PersonalizationController],
      providers: [
        AuthGuard,
        {
          provide: PersonalizationService,
          useValue: handlersFor(PersonalizationService),
        },
        { provide: NotificationsService, useValue: handlersFor(NotificationsService) },
        {
          provide: AuthService,
          useValue: {
            getWebSession: (cookie?: string) =>
              cookie === 'test=session' ? actor : null,
            isAllowedOrigin: (value: string) => value === origin,
          },
        },
      ],
    })
    class ControllerTestModule {}
    app = await NestFactory.create(ControllerTestModule, {
      logger: false,
      abortOnError: false,
    });
    app.setGlobalPrefix('api');
    await app.init();
  });
  after(async () => {
    await app?.close();
  });

  it('uses the account authentication guard', () => {
    assert.ok(
      Reflect.getMetadata(GUARDS_METADATA, PersonalizationController)?.includes(
        AuthGuard,
      ),
    );
  });
  for (const endpoint of endpoints) {
    it(`${endpoint.method} /api/me/${endpoint.path} enforces session ownership, origin and private caching`, async () => {
      const request = async (headers: Record<string, string>, body = endpoint.body) => {
        const input = new IncomingMessage(new Socket());
        input.method = endpoint.method;
        input.url = '/api/me/' + endpoint.path + '?userId=' + resourceId;
        input.headers = { ...headers };
        if (body !== undefined) {
          const content = Buffer.from(JSON.stringify(body));
          input.headers['content-type'] = 'application/json';
          input.headers['content-length'] = String(content.length);
          input.push(content);
        }
        input.push(null);
        const response = new ServerResponse(input);
        // Dispatch through Express and Nest without opening a listening port.
        const output = new Socket();
        output._write = (_chunk, _encoding, done) => done();
        output._writev = (_chunks, done) => done();
        response.assignSocket(output);
        const finished = new Promise<void>((resolve) =>
          response.once('finish', resolve),
        );
        const dispatch: RequestListener = app.getHttpAdapter().getInstance();
        dispatch(input, response);
        await finished;
        output.destroy();
        return response;
      };
      calls.length = 0;
      assert.equal((await request({})).statusCode, 401);
      const authenticated = { cookie: 'test=session', origin };
      if (endpoint.method !== 'GET') {
        assert.equal(
          (await request({ ...authenticated, origin: 'https://other.invalid' }))
            .statusCode,
          403,
        );
      }
      if (endpoint.body) {
        assert.equal(
          (await request(authenticated, { ...endpoint.body, userId: resourceId }))
            .statusCode,
          400,
        );
      }
      if (endpoint.invalidBody) {
        assert.equal(
          (await request(authenticated, endpoint.invalidBody)).statusCode,
          400,
        );
      }
      assert.equal(calls.length, 0);
      const result = await request(authenticated);
      assert.equal(result.statusCode, endpoint.status);
      assert.equal(result.getHeader('cache-control'), 'no-store');
      assert.deepEqual(calls, [
        {
          name: endpoint.service,
          args: [
            endpoint.fullActor ? actor : actor.id,
            ...(endpoint.id ? [endpoint.id] : []),
            ...(endpoint.body ? [endpoint.body] : []),
          ],
        },
      ]);
    });
  }
}
