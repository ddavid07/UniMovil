import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWebMatrixReport, parseWebMatrixOptions } from '../lib/web-matrix.mjs';

test('parseWebMatrixOptions defaults to chromium and accepts matrix browsers', () => {
  const defaults = parseWebMatrixOptions([], {}, 'C:\\repo');
  assert.deepEqual(defaults.browsers, ['chromium']);
  assert.equal(defaults.reportPath, null);

  const matrix = parseWebMatrixOptions(
    ['--browsers', 'chromium,firefox,webkit', '--report', 'tmp/report.json'],
    {},
    '/repo',
  );
  assert.deepEqual(matrix.browsers, ['chromium', 'firefox', 'webkit']);
  assert.ok(matrix.reportPath?.endsWith('report.json'));
});

test('parseWebMatrixOptions rejects unsupported browsers or flags', () => {
  assert.throws(() => parseWebMatrixOptions(['--browsers', 'opera'], {}, '/repo'));
  assert.throws(() => parseWebMatrixOptions(['--unknown'], {}, '/repo'));
});

test('buildWebMatrixReport emits sanitized browser matrix evidence', () => {
  const report = buildWebMatrixReport({
    appVersion: '0.1.0',
    results: [
      {
        browser: 'chromium',
        version: '136.0.0',
        viewportsPassed: ['1280x800', '390x844', '320x640'],
        status: 'passed',
      },
      {
        browser: 'firefox',
        version: '138.0',
        viewportsPassed: ['1280x800', '390x844', '320x640'],
        status: 'passed',
      },
    ],
  });
  assert.equal(report.appVersion, '0.1.0');
  assert.equal(report.browsers.length, 2);
});
