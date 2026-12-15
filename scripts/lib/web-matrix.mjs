import { resolve } from 'node:path';
import { assertSanitizedEvidence } from './reproducible-build.mjs';

export const SUPPORTED_WEB_BROWSERS = Object.freeze(['chromium', 'firefox', 'webkit']);

export const DEFAULT_WEB_VIEWPORTS = Object.freeze([
  Object.freeze({ width: 1280, height: 800 }),
  Object.freeze({ width: 390, height: 844 }),
  Object.freeze({ width: 320, height: 640 }),
]);

/**
 * Parses CLI flags and environment variables for `scripts/test-web.mjs`.
 * Unknown flags or unsupported browser names fail explicitly.
 */
export function parseWebMatrixOptions(argv, env = {}, repositoryRoot = process.cwd()) {
  let rawBrowsers = env.PLAYWRIGHT_BROWSERS ?? 'chromium';
  let rawReportPath = env.PLAYWRIGHT_REPORT_PATH ?? '';

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--browsers') {
      const next = argv[index + 1];
      if (!next) {
        throw new Error('--browsers requires a comma-separated list of browsers.');
      }
      rawBrowsers = next;
      index += 1;
    } else if (arg === '--report') {
      const next = argv[index + 1];
      if (!next) {
        throw new Error('--report requires an output path.');
      }
      rawReportPath = next;
      index += 1;
    } else {
      throw new Error(`Unsupported argument for test-web: ${arg}`);
    }
  }

  const browsers = rawBrowsers
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  if (browsers.length === 0) {
    throw new Error('Specify at least one browser (chromium, firefox, webkit).');
  }

  const uniqueBrowsers = [];
  for (const browser of browsers) {
    if (!SUPPORTED_WEB_BROWSERS.includes(browser)) {
      throw new Error(
        `Unsupported browser "${browser}". Supported: ${SUPPORTED_WEB_BROWSERS.join(', ')}.`,
      );
    }
    if (!uniqueBrowsers.includes(browser)) {
      uniqueBrowsers.push(browser);
    }
  }

  return {
    browsers: uniqueBrowsers,
    reportPath: rawReportPath ? resolve(repositoryRoot, rawReportPath) : null,
  };
}

/**
 * Builds a sanitized JSON evidence summary for automated browser-matrix runs.
 */
export function buildWebMatrixReport({ appVersion, results }) {
  const report = {
    schemaVersion: 1,
    appVersion,
    routesUnderTest: ['/', '/incidents', '/notices', '/account', '/help'],
    viewports: DEFAULT_WEB_VIEWPORTS.map((vp) => `${vp.width}x${vp.height}`),
    browsers: results.map((entry) => ({
      name: entry.browser,
      version: entry.version,
      viewportsPassed: entry.viewportsPassed,
      status: entry.status,
    })),
  };

  assertSanitizedEvidence(report);
  return report;
}
