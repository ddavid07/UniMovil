import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  assertSanitizedEvidence,
  hashDirectoryTree,
  verifyAndroidManifestPermissions,
  verifyEnvExample,
  verifyExpoConfig,
  verifyIosInfoPlist,
  verifyRepositoryBuild,
  verifyWorkflowGovernance,
} from '../lib/reproducible-build.mjs';

const repositoryRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

test('verifyRepositoryBuild passes on the current repository state', () => {
  const result = verifyRepositoryBuild({ repositoryRoot });
  assert.equal(result.ok, true, result.issues.join('\n'));
  assert.equal(result.evidence.toolchain.node, '26.13.1');
  assert.equal(result.evidence.toolchain.packageManager, 'npm@11.20.0');
  assert.equal(result.evidence.mobileConfig.scheme, 'unimovil');
  assert.ok(result.evidence.workflowsChecked.includes('ci.yml'));
});

test('verifyEnvExample rejects missing keys or non-empty secret values', () => {
  const badEnv = [
    'API_HOST=127.0.0.1',
    'API_PORT=3001',
    'SUPABASE_SERVICE_ROLE_KEY=should-never-be-set',
  ].join('\n');
  const result = verifyEnvExample(badEnv);
  assert.ok(
    result.issues.some((issue) =>
      issue.includes('must keep "SUPABASE_SERVICE_ROLE_KEY" empty'),
    ),
  );
  assert.ok(
    result.issues.some((issue) =>
      issue.includes('missing required variable "DATABASE_URL"'),
    ),
  );
});

test('verifyWorkflowGovernance rejects unpinned actions and missing timeouts', () => {
  const unsafeWorkflow = `name: Unsafe
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
`;
  const issues = verifyWorkflowGovernance('unsafe.yml', unsafeWorkflow);
  assert.ok(issues.some((issue) => issue.includes('concurrency')));
  assert.ok(issues.some((issue) => issue.includes('timeout-minutes')));
  assert.ok(issues.some((issue) => issue.includes('40-char commit SHA')));
});

test('verifyExpoConfig detects forbidden background or camera permissions', () => {
  const issues = verifyExpoConfig({
    expo: {
      scheme: 'unimovil',
      ios: { bundleIdentifier: 'es.unimovil.app' },
      android: { package: 'es.unimovil.app' },
      web: { output: 'static' },
      plugins: [
        [
          'expo-location',
          {
            locationAlwaysAndWhenInUsePermission: true,
            locationAlwaysPermission: false,
            locationFullAccuracyPermission: false,
            motionUsagePermission: false,
            isIosBackgroundLocationEnabled: false,
            isAndroidBackgroundLocationEnabled: false,
            isAndroidForegroundServiceEnabled: false,
          },
        ],
        [
          'expo-image-picker',
          {
            cameraPermission: true,
            microphonePermission: false,
          },
        ],
      ],
    },
  });
  assert.equal(issues.length, 2);
});

test('verifyAndroidManifestPermissions and verifyIosInfoPlist guard native permissions', () => {
  const safeManifestWithRemovals = `
<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
  <uses-permission android:name="android.permission.CAMERA" tools:node="remove" />
  <uses-permission android:name="android.permission.RECORD_AUDIO" tools:node="remove" />
  <application><activity><intent-filter><data android:scheme="unimovil" /></intent-filter></activity></application>
</manifest>`;
  const safeAndroidResult = verifyAndroidManifestPermissions(safeManifestWithRemovals);
  assert.equal(safeAndroidResult.issues.length, 0);
  assert.deepEqual(safeAndroidResult.declaredPermissions, [
    'android.permission.ACCESS_COARSE_LOCATION',
  ]);

  const badManifest = `
<manifest>
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
  <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
  <application><activity><intent-filter><data android:scheme="unimovil" /></intent-filter></activity></application>
</manifest>`;
  const androidResult = verifyAndroidManifestPermissions(badManifest);
  assert.equal(androidResult.issues.length, 1);
  assert.match(androidResult.issues[0], /ACCESS_BACKGROUND_LOCATION/);

  const badPlist = `<plist><dict><key>NSLocationAlwaysUsageDescription</key><string>x</string><array><string>unimovil</string></array></dict></plist>`;
  const iosResult = verifyIosInfoPlist(badPlist);
  assert.equal(iosResult.issues.length, 1);
  assert.match(iosResult.issues[0], /NSLocationAlwaysUsageDescription/);
});

test('hashDirectoryTree computes identical SHA-256 across separate copies', () => {
  const dirA = mkdtempSync(join(tmpdir(), 'unimovil-dist-a-'));
  const dirB = mkdtempSync(join(tmpdir(), 'unimovil-dist-b-'));
  try {
    mkdirSync(join(dirA, 'assets'));
    mkdirSync(join(dirB, 'assets'));
    writeFileSync(join(dirA, 'index.html'), '<html>ok</html>');
    writeFileSync(join(dirA, 'assets', 'app.js'), 'console.log(1);');
    writeFileSync(join(dirB, 'assets', 'app.js'), 'console.log(1);');
    writeFileSync(join(dirB, 'index.html'), '<html>ok</html>');

    const digestA = hashDirectoryTree(dirA);
    const digestB = hashDirectoryTree(dirB);
    assert.deepEqual(digestA, digestB);
    assert.equal(digestA.fileCount, 2);
  } finally {
    rmSync(dirA, { recursive: true, force: true });
    rmSync(dirB, { recursive: true, force: true });
  }
});

test('assertSanitizedEvidence rejects local filesystem paths and tokens', () => {
  assert.throws(() => assertSanitizedEvidence({ path: 'C:\\Users\\secret\\file' }));
  assert.throws(() =>
    assertSanitizedEvidence({
      token:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig12345678',
    }),
  );
});

test('environment template rejects duplicate and unknown keys without echoing values', () => {
  const result = verifyEnvExample('API_PORT=3001\nAPI_PORT=3002\nOTHER=private-value');
  assert.ok(result.issues.some((issue) => issue.includes('Duplicate')));
  assert.ok(result.issues.some((issue) => issue.includes('Unexpected')));
  assert.ok(!JSON.stringify(result).includes('private-value'));
});
