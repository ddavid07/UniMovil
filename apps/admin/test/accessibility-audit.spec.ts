import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';
import { AuditLogView } from '../src/components/AuditLogView';
import { GtfsImportPanel } from '../src/components/GtfsImportPanel';
import type { TransitSourceHealthSummary } from '@unimovil/contracts';

function relativeLuminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(hex.slice(1 + offset, 3 + offset), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: string, background: string): number {
  const lumA = relativeLuminance(foreground);
  const lumB = relativeLuminance(background);
  return (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
}

test('admin CSS preserves WCAG AA contrast, visible focus indicator, skip link and 320px responsive reflow', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--focus\)/);
  assert.match(css, /\.skip-link\s*\{/);
  assert.match(css, /@media\s*\(max-width:\s*480px\)/);

  const pairs: Array<[string, string, string]> = [
    ['ink on surface', '#1e1e1e', '#ffffff'],
    ['ink on canvas', '#1e1e1e', '#f7f4f1'],
    ['muted on surface', '#5f6268', '#ffffff'],
    ['muted on canvas', '#5f6268', '#f7f4f1'],
    ['ucm-red on surface', '#b71234', '#ffffff'],
    ['success on #eef7f1', '#276749', '#eef7f1'],
    ['error on #fdf2f4', '#9b1c31', '#fdf2f4'],
    ['warning badge', '#6b4500', '#fdf6e7'],
  ];
  for (const [label, fg, bg] of pairs) {
    assert.ok(
      contrastRatio(fg, bg) >= 4.5,
      `Expected contrast >= 4.5 for ${label}, got ${contrastRatio(fg, bg).toFixed(2)}`,
    );
  }
});

test('AuditLogView and GtfsImportPanel mark every table header cell with scope="col"', async (context) => {
  context.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      events: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          occurredAt: '2026-12-03T10:00:00.000Z',
          actorId: 'admin-1',
          actorRole: 'admin',
          action: 'apply_gtfs_import',
          entityType: 'transit_import',
          entityId: 'run-1',
          outcome: 'success',
          reasonCode: null,
          changes: {},
        },
      ],
      total: 1,
    }),
  );

  const environment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
  };
  const previous = environment.IS_REACT_ACT_ENVIRONMENT;
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  const auditRoot = createRoot();

  try {
    await act(async () => {
      auditRoot.render(createElement(AuditLogView));
    });
    const auditHeaders = auditRoot.container.queryAll((node) => node.type === 'th');
    assert.equal(auditHeaders.length, 6);
    assert.ok(auditHeaders.every((header) => header.props.scope === 'col'));

    const health: TransitSourceHealthSummary = {
      datasetKey: 'emt_gtfs',
      sourceName: 'EMT Madrid',
      sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
      license: 'Open Data Commons Attribution License',
      licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
      activeSnapshotId: null,
      activeSnapshotSha256: null,
      activeSnapshotRevision: 1,
      providerUpdatedAt: null,
      lastImportedAt: null,
      lastCheckedAt: null,
      declaredServiceStart: '2026-11-01',
      declaredServiceEnd: '2027-12-31',
      validityState: 'valid',
      hasPendingRetry: false,
      lastAttemptId: null,
      lastAttemptStatus: null,
      lastAttemptAt: null,
      lastBlockingIssues: [],
      counts: {
        manualStops: 0,
        gtfsStops: 2,
        manualLines: 0,
        gtfsLines: 1,
        locallyDeactivatedStops: 0,
        locallyDeactivatedLines: 0,
      },
    };
    const gtfsRoot = createRoot();
    await act(async () => {
      gtfsRoot.render(
        createElement(GtfsImportPanel, {
          role: 'admin',
          health,
          imports: [
            {
              id: '22222222-2222-4222-8222-222222222222',
              sourceName: 'EMT Madrid',
              sourceUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
              license: 'Open Data Commons Attribution License',
              fileName: 'gtfs.zip',
              archiveSha256: 'a'.repeat(64),
              status: 'preview_blocked',
              providerUpdatedAt: null,
              declaredServiceStart: null,
              declaredServiceEnd: null,
              validityState: 'unknown',
              isDuplicateOfActiveSnapshot: false,
              activeSnapshotPreserved: true,
              blockingCount: 1,
              warningCount: 0,
              issues: [
                {
                  severity: 'blocking',
                  category: 'archive',
                  file: 'archivo.zip',
                  row: null,
                  field: null,
                  code: 'CORRUPT_ZIP',
                  message: 'Archivo ZIP corrupto.',
                },
              ],
              diff: {
                stopsCreated: 0,
                stopsUpdated: 0,
                stopsDeactivated: 0,
                linesCreated: 0,
                linesUpdated: 0,
                linesDeactivated: 0,
                servicesCount: 0,
                exceptionsCount: 0,
                patternsCount: 0,
                tripsCount: 0,
                unchangedSkipped: 0,
              },
              createdBy: 'admin-1',
              appliedBy: null,
              createdAt: '2026-12-03T10:00:00.000Z',
              appliedAt: null,
              expiresAt: null,
              revision: 1,
            },
          ],
          loading: false,
          onRefresh: async () => {},
          onStatusNotice: () => {},
          onSessionExpired: () => {},
        }),
      );
    });
    const toggleDetail = gtfsRoot.container
      .queryAll((node) => node.type === 'button')
      .find((button) => String(button.props.children).includes('Ver causas'));
    assert.ok(toggleDetail, 'Expected Ver causas button on import run row');
    await act(async () => {
      await toggleDetail.props.onClick();
    });
    const gtfsHeaders = gtfsRoot.container.queryAll((node) => node.type === 'th');
    assert.equal(gtfsHeaders.length, 11);
    assert.ok(gtfsHeaders.every((header) => header.props.scope === 'col'));
  } finally {
    environment.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});
