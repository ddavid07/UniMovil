import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { AuthGuard } from '../src/auth/auth.guard';
import type { AuthService, AuthenticatedUser } from '../src/auth/auth.service';
import { RolesGuard } from '../src/auth/roles.guard';
import type { IncidentAuditService } from '../src/incidents/incident-audit.service';
import {
  AdminTransitController,
  TransitPublicController,
} from '../src/transit/transit.controller';
import type { TransitImportService } from '../src/transit/transit-import.service';
import type { TransitManagementService } from '../src/transit/transit-management.service';

const STOP_ID = '11111111-1111-4111-8111-111111111111';
const LINE_ID = '22222222-2222-4222-8222-222222222222';
const IMPORT_RUN_ID = '33333333-3333-4333-8333-333333333333';

function makeActor(
  role: AuthenticatedUser['role'],
  accountStatus: AuthenticatedUser['accountStatus'] = 'active',
): AuthenticatedUser {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    email: null,
    source: 'cookie',
    role,
    accountStatus,
  };
}

function makeResponseSpy() {
  const headers = new Map<string, string>();
  const response = {
    setHeader: (name: string, value: string) => {
      headers.set(name, value);
    },
  } as unknown as Response;
  return { response, headers };
}

function makeControllerContext(
  methodName: keyof AdminTransitController,
  user?: AuthenticatedUser,
  params: Record<string, string> = {},
): ExecutionContext {
  return {
    getHandler: () => AdminTransitController.prototype[methodName],
    getClass: () => AdminTransitController,
    switchToHttp: () => ({
      getRequest: () => ({ user, params }),
    }),
  } as unknown as ExecutionContext;
}

describe('AdminTransitController & TransitPublicController security and validation (HU-072, HU-074, HU-075, HU-080)', () => {
  it('protects AdminTransitController with AuthGuard + RolesGuard and leaves public dataset open', () => {
    const adminGuards = Reflect.getMetadata('__guards__', AdminTransitController) as
      unknown[] | undefined;
    assert.deepEqual(adminGuards, [AuthGuard, RolesGuard]);

    const publicGuards = Reflect.getMetadata('__guards__', TransitPublicController);
    assert.equal(publicGuards, undefined);
  });

  it('enforces real decorator RBAC across user, manager, admin, and blocked staff', async () => {
    const auditEntries: Array<Record<string, unknown>> = [];
    const rolesGuard = new RolesGuard(new Reflector(), {
      recordRejectedAttempt: async (entry: Record<string, unknown>) => {
        auditEntries.push(entry);
      },
    } as unknown as IncidentAuditService);

    const managerAndAdminMethods: Array<{
      method: keyof AdminTransitController;
      params?: Record<string, string>;
      expectedEntityType: string;
      expectedEntityId: string;
    }> = [
      {
        method: 'listStops',
        expectedEntityType: 'transit_stop',
        expectedEntityId: 'transit-stops-list',
      },
      {
        method: 'createStop',
        expectedEntityType: 'transit_stop',
        expectedEntityId: 'create-transit-stop',
      },
      {
        method: 'updateStop',
        params: { stopId: STOP_ID },
        expectedEntityType: 'transit_stop',
        expectedEntityId: STOP_ID,
      },
      {
        method: 'setStopLocalStatus',
        params: { stopId: STOP_ID },
        expectedEntityType: 'transit_stop',
        expectedEntityId: STOP_ID,
      },
      {
        method: 'listLines',
        expectedEntityType: 'transit_line',
        expectedEntityId: 'transit-lines-list',
      },
      {
        method: 'createLine',
        expectedEntityType: 'transit_line',
        expectedEntityId: 'create-transit-line',
      },
      {
        method: 'updateLine',
        params: { lineId: LINE_ID },
        expectedEntityType: 'transit_line',
        expectedEntityId: LINE_ID,
      },
      {
        method: 'setLineLocalStatus',
        params: { lineId: LINE_ID },
        expectedEntityType: 'transit_line',
        expectedEntityId: LINE_ID,
      },
      {
        method: 'getHealth',
        expectedEntityType: 'transit_import',
        expectedEntityId: 'transit-health',
      },
      {
        method: 'recordHealthCheck',
        expectedEntityType: 'transit_import',
        expectedEntityId: 'transit-health-check',
      },
    ];

    const adminOnlyMethods: Array<{
      method: keyof AdminTransitController;
      params?: Record<string, string>;
      expectedEntityId: string;
    }> = [
      { method: 'listImports', expectedEntityId: 'transit-imports-list' },
      { method: 'previewImport', expectedEntityId: 'gtfs-preview' },
      {
        method: 'applyImport',
        params: { importRunId: IMPORT_RUN_ID },
        expectedEntityId: IMPORT_RUN_ID,
      },
    ];

    const ordinaryUser = makeActor('user');
    const manager = makeActor('manager');
    const admin = makeActor('admin');
    const blockedAdmin = makeActor('admin', 'blocked');

    for (const item of managerAndAdminMethods) {
      await assert.rejects(
        rolesGuard.canActivate(
          makeControllerContext(item.method, ordinaryUser, item.params),
        ),
        ForbiddenException,
      );
      const lastAudit = auditEntries[auditEntries.length - 1];
      assert.equal(lastAudit?.reasonCode, 'FORBIDDEN_ROLE');
      assert.equal(lastAudit?.entityType, item.expectedEntityType);
      assert.equal(lastAudit?.entityId, item.expectedEntityId);

      assert.equal(
        await rolesGuard.canActivate(
          makeControllerContext(item.method, manager, item.params),
        ),
        true,
      );
      assert.equal(
        await rolesGuard.canActivate(
          makeControllerContext(item.method, admin, item.params),
        ),
        true,
      );
      await assert.rejects(
        rolesGuard.canActivate(
          makeControllerContext(item.method, blockedAdmin, item.params),
        ),
        ForbiddenException,
      );
      assert.equal(
        auditEntries[auditEntries.length - 1]?.reasonCode,
        'ACCOUNT_INACTIVE',
      );
    }

    for (const item of adminOnlyMethods) {
      await assert.rejects(
        rolesGuard.canActivate(
          makeControllerContext(item.method, ordinaryUser, item.params),
        ),
        ForbiddenException,
      );
      await assert.rejects(
        rolesGuard.canActivate(
          makeControllerContext(item.method, manager, item.params),
        ),
        ForbiddenException,
      );
      const deniedManagerAudit = auditEntries[auditEntries.length - 1];
      assert.equal(deniedManagerAudit?.reasonCode, 'FORBIDDEN_ROLE');
      assert.equal(deniedManagerAudit?.entityType, 'transit_import');
      assert.equal(deniedManagerAudit?.entityId, item.expectedEntityId);

      assert.equal(
        await rolesGuard.canActivate(
          makeControllerContext(item.method, admin, item.params),
        ),
        true,
      );
      await assert.rejects(
        rolesGuard.canActivate(
          makeControllerContext(item.method, blockedAdmin, item.params),
        ),
        ForbiddenException,
      );
    }
  });

  it('rejects anonymous requests and untrusted-origin cookie mutations in AuthGuard while permitting allowed origins and bearer tokens', async () => {
    const authGuard = new AuthGuard({
      authenticateBearer: async () => makeActor('admin'),
      getWebSession: async (cookie: string | undefined) =>
        cookie?.includes('unimovil_session=valid') ? makeActor('admin') : null,
      isAllowedOrigin: (origin: string | undefined) =>
        origin === 'http://localhost:5173',
    } as unknown as AuthService);

    const makeAuthContext = (
      method: string,
      headers: Record<string, string | undefined>,
    ): ExecutionContext => {
      const request = {
        method,
        headers,
        header: (name: string) => headers[name.toLowerCase()],
      } as unknown as Request;
      return {
        switchToHttp: () => ({ getRequest: () => request }),
      } as unknown as ExecutionContext;
    };

    await assert.rejects(
      authGuard.canActivate(makeAuthContext('POST', {})),
      UnauthorizedException,
    );

    await assert.rejects(
      authGuard.canActivate(
        makeAuthContext('POST', {
          cookie: 'unimovil_session=valid',
          origin: 'https://evil.example',
        }),
      ),
      ForbiddenException,
    );

    assert.equal(
      await authGuard.canActivate(
        makeAuthContext('POST', {
          cookie: 'unimovil_session=valid',
          origin: 'http://localhost:5173',
        }),
      ),
      true,
    );

    assert.equal(
      await authGuard.canActivate(
        makeAuthContext('POST', {
          authorization: 'Bearer valid-jwt',
        }),
      ),
      true,
    );
  });

  it('validates DTO/query inputs before invoking services and sets Cache-Control: no-store on every admin response', async () => {
    let managementCalls = 0;
    let importCalls = 0;
    const forwardedBodies: Array<{ method: string; body: unknown }> = [];

    const transitManagement = {
      listAdminStops: async (query: unknown) => {
        managementCalls += 1;
        forwardedBodies.push({ method: 'listAdminStops', body: query });
        return { items: [], total: 0, page: 1, limit: 50 };
      },
      createManualStop: async (_actor: AuthenticatedUser, body: unknown) => {
        managementCalls += 1;
        forwardedBodies.push({ method: 'createManualStop', body });
        return { id: STOP_ID };
      },
      updateManualStop: async () => {
        managementCalls += 1;
        return { id: STOP_ID };
      },
      setStopLocalStatus: async () => {
        managementCalls += 1;
        return { id: STOP_ID };
      },
      listAdminLines: async () => {
        managementCalls += 1;
        return { items: [], total: 0, page: 1, limit: 50 };
      },
      createManualLine: async () => {
        managementCalls += 1;
        return { id: LINE_ID };
      },
      updateManualLine: async () => {
        managementCalls += 1;
        return { id: LINE_ID };
      },
      setLineLocalStatus: async () => {
        managementCalls += 1;
        return { id: LINE_ID };
      },
      getSourceHealth: async () => {
        managementCalls += 1;
        return { datasetKey: 'emt_gtfs' };
      },
      recordSourceCheck: async (_actor: AuthenticatedUser, body: unknown) => {
        managementCalls += 1;
        forwardedBodies.push({ method: 'recordSourceCheck', body });
        return { datasetKey: 'emt_gtfs' };
      },
    } as unknown as TransitManagementService;

    const transitImport = {
      listImportRuns: async () => {
        importCalls += 1;
        return [];
      },
      previewGtfsImport: async (
        _actor: AuthenticatedUser,
        _file: unknown,
        providerUpdatedAt?: string | null,
      ) => {
        importCalls += 1;
        forwardedBodies.push({ method: 'previewGtfsImport', body: providerUpdatedAt });
        return { id: IMPORT_RUN_ID };
      },
      applyGtfsImport: async (
        _actor: AuthenticatedUser,
        _id: string,
        body: unknown,
      ) => {
        importCalls += 1;
        forwardedBodies.push({ method: 'applyGtfsImport', body });
        return { id: IMPORT_RUN_ID };
      },
    } as unknown as TransitImportService;

    const controller = new AdminTransitController(transitManagement, transitImport);
    const admin = makeActor('admin');

    const { response: badQueryRes } = makeResponseSpy();
    await assert.rejects(
      controller.listStops({ sourceKind: 'invalid-source' }, badQueryRes),
      BadRequestException,
    );

    const { response: badStopRes } = makeResponseSpy();
    await assert.rejects(
      controller.createStop(
        admin,
        {
          externalStopId: 'bad id with spaces',
          name: 'Parada inválida',
          reference: 'B1',
          coordinates: { latitude: 40.448, longitude: -3.726 },
        },
        badStopRes,
      ),
      BadRequestException,
    );

    const { response: badPatchRes } = makeResponseSpy();
    await assert.rejects(
      controller.updateStop(admin, STOP_ID, { expectedRevision: 0 }, badPatchRes),
      BadRequestException,
    );

    const { response: badStatusRes } = makeResponseSpy();
    await assert.rejects(
      controller.setStopLocalStatus(
        admin,
        STOP_ID,
        { expectedRevision: 1, deactivated: true, reason: 'ok' },
        badStatusRes,
      ),
      BadRequestException,
    );

    const { response: badPreviewMetaRes } = makeResponseSpy();
    await assert.rejects(
      controller.previewImport(
        admin,
        { buffer: Buffer.from('zip'), originalname: 'gtfs.zip' },
        { providerUpdatedAt: 'not-an-iso-datetime' },
        badPreviewMetaRes,
      ),
      BadRequestException,
    );

    const { response: badApplyRes } = makeResponseSpy();
    await assert.rejects(
      controller.applyImport(
        admin,
        IMPORT_RUN_ID,
        { expectedActiveSnapshotRevision: -1 },
        badApplyRes,
      ),
      BadRequestException,
    );

    assert.equal(managementCalls, 0);
    assert.equal(importCalls, 0);

    const endpoints: Array<() => Promise<unknown>> = [
      () => {
        const spy = makeResponseSpy();
        return controller.listStops({}, spy.response).then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .createStop(
            admin,
            {
              externalStopId: 'M-01',
              name: 'Parada Campus Sur',
              reference: 'M01',
              coordinates: { latitude: 40.4485, longitude: -3.7265 },
            },
            spy.response,
          )
          .then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .updateStop(
            admin,
            STOP_ID,
            { expectedRevision: 1, name: 'Nueva' },
            spy.response,
          )
          .then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .setStopLocalStatus(
            admin,
            STOP_ID,
            { expectedRevision: 1, deactivated: false },
            spy.response,
          )
          .then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller.listLines({}, spy.response).then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .createLine(
            admin,
            {
              externalLineId: 'M-LINE-1',
              reference: 'L1',
              name: 'Lanzadera Norte',
              patterns: [
                {
                  id: 'pat-1',
                  directionId: '0',
                  headsign: 'Facultades',
                  stopIds: ['M-01', 'M-02'],
                  departures: ['08:00:00'],
                  serviceId: 'LAB',
                  startDate: '2026-10-01',
                  endDate: '2027-06-30',
                  weekdays: [true, true, true, true, true, false, false],
                },
              ],
            },
            spy.response,
          )
          .then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .updateLine(
            admin,
            LINE_ID,
            { expectedRevision: 1, name: 'Lanzadera Actualizada' },
            spy.response,
          )
          .then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .setLineLocalStatus(
            admin,
            LINE_ID,
            { expectedRevision: 1, deactivated: false },
            spy.response,
          )
          .then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller.getHealth(spy.response).then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .recordHealthCheck(
            admin,
            { expectedRevision: 0, providerUpdatedAt: null },
            spy.response,
          )
          .then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller.listImports(spy.response).then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .previewImport(
            admin,
            { buffer: Buffer.from('PK'), originalname: 'emt.zip' },
            { providerUpdatedAt: '2026-12-01T08:00:00Z' },
            spy.response,
          )
          .then(() => spy.headers);
      },
      () => {
        const spy = makeResponseSpy();
        return controller
          .applyImport(
            admin,
            IMPORT_RUN_ID,
            { expectedActiveSnapshotRevision: 2 },
            spy.response,
          )
          .then(() => spy.headers);
      },
    ];

    for (const runEndpoint of endpoints) {
      const headers = (await runEndpoint()) as Map<string, string>;
      assert.equal(headers.get('Cache-Control'), 'no-store');
    }

    const publicController = new TransitPublicController({
      getPublicTransitDataset: async () => ({
        generatedAt: '2026-12-03T00:00:00.000Z',
        source: {
          name: 'EMT Madrid',
          datasetUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
          license: 'Open Data Commons Attribution License',
          licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
          checkedAt: null,
          updatedAt: null,
          lastImportedAt: null,
          declaredServiceStart: null,
          declaredServiceEnd: null,
          validityState: 'unknown',
          schedulesAreRealtime: false,
        },
        services: [],
        serviceExceptions: [],
        stops: [],
        lines: [],
      }),
    } as unknown as TransitManagementService);
    const dataset = await publicController.getDataset();
    assert.equal(dataset.source.name, 'EMT Madrid');
  });
});
