import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildNativeEvidenceRecord } from '../collect-native-evidence.mjs';

test('buildNativeEvidenceRecord collects sanitized Android and iOS build digests', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'unimovil-native-evidence-'));
  try {
    const apkPath = join(tempRoot, 'app-debug.apk');
    const manifestPath = join(tempRoot, 'AndroidManifest.xml');
    writeFileSync(apkPath, 'synthetic-apk-binary');
    writeFileSync(
      manifestPath,
      '<manifest><uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/><application><activity><intent-filter><data android:scheme="unimovil"/></intent-filter></activity></application></manifest>',
    );

    const androidEvidence = buildNativeEvidenceRecord({
      platform: 'android',
      appVersion: '0.1.0',
      artifactPath: apkPath,
      manifestPath,
      sdkDetails: { sdkLabel: 'android-compile' },
    });
    writeFileSync(apkPath, '');
    assert.throws(
      () =>
        buildNativeEvidenceRecord({
          platform: 'android',
          artifactPath: apkPath,
          manifestPath,
        }),
      /Empty Android APK/,
    );
    assert.equal(androidEvidence.platform, 'android');
    assert.equal(androidEvidence.artifact.fileName, 'app-debug.apk');
    assert.match(androidEvidence.artifact.sha256, /^[0-9a-f]{64}$/);

    const iosAppDir = join(tempRoot, 'UniMovil.app');
    const plistPath = join(tempRoot, 'Info.plist');
    mkdirSync(iosAppDir);
    writeFileSync(join(iosAppDir, 'UniMovil'), 'mach-o-placeholder');
    writeFileSync(
      plistPath,
      '<plist><dict><key>CFBundleURLTypes</key><array><dict><key>CFBundleURLSchemes</key><array><string>unimovil</string></array></dict></array></dict></plist>',
    );

    const iosEvidence = buildNativeEvidenceRecord({
      platform: 'ios',
      appVersion: '0.1.0',
      artifactPath: iosAppDir,
      manifestPath: plistPath,
      sdkDetails: { sdkLabel: 'iphonesimulator' },
    });
    assert.equal(iosEvidence.platform, 'ios');
    assert.equal(iosEvidence.artifact.bundleName, 'UniMovil.app');
    assert.match(iosEvidence.artifact.treeSha256, /^[0-9a-f]{64}$/);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('buildNativeEvidenceRecord fails when manifest declares forbidden permissions', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'unimovil-native-bad-'));
  try {
    const apkPath = join(tempRoot, 'app-debug.apk');
    const manifestPath = join(tempRoot, 'AndroidManifest.xml');
    writeFileSync(apkPath, 'apk');
    writeFileSync(
      manifestPath,
      '<manifest><uses-permission android:name="android.permission.CAMERA"/><application><activity><intent-filter><data android:scheme="unimovil"/></intent-filter></activity></application></manifest>',
    );
    assert.throws(() =>
      buildNativeEvidenceRecord({
        platform: 'android',
        appVersion: '0.1.0',
        artifactPath: apkPath,
        manifestPath,
      }),
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
