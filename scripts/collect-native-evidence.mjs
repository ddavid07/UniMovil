import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  assertSanitizedEvidence,
  hashDirectoryTree,
  verifyAndroidManifestPermissions,
  verifyIosInfoPlist,
} from './lib/reproducible-build.mjs';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

/**
 * Builds a sanitized JSON evidence record for a clean Android or iOS simulator build.
 */
export function buildNativeEvidenceRecord({
  platform,
  appVersion,
  artifactPath,
  manifestPath,
  sdkDetails = {},
}) {
  if (!existsSync(artifactPath)) {
    throw new Error(`Expected ${platform} build artifact was not found.`);
  }
  if (!existsSync(manifestPath)) {
    throw new Error(`Expected ${platform} native manifest was not found.`);
  }

  const manifestXml = readFileSync(manifestPath, 'utf8');
  let manifestCheck;
  let artifactSummary;

  if (platform === 'android') {
    manifestCheck = verifyAndroidManifestPermissions(manifestXml);
    const bytes = readFileSync(artifactPath);
    if (!bytes.length) throw new Error('Empty Android APK.');
    artifactSummary = {
      fileName: basename(artifactPath),
      bytes: statSync(artifactPath).size,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
  } else if (platform === 'ios') {
    manifestCheck = verifyIosInfoPlist(manifestXml);
    const tree = hashDirectoryTree(artifactPath);
    if (!tree?.totalBytes) throw new Error('Empty iOS application.');
    artifactSummary = {
      bundleName: basename(artifactPath),
      fileCount: tree?.fileCount ?? 0,
      totalBytes: tree?.totalBytes ?? 0,
      treeSha256: tree?.treeSha256 ?? null,
    };
  } else {
    throw new Error(`Unsupported native platform: ${platform}`);
  }

  if (manifestCheck.issues.length > 0) {
    throw new Error(manifestCheck.issues.join(' '));
  }

  const evidence = {
    schemaVersion: 1,
    platform,
    appVersion,
    buildMode:
      platform === 'android' ? 'gradle-debug' : 'xcode-iphonesimulator-unsigned',
    artifact: artifactSummary,
    manifestCheck,
    environment: sdkDetails,
    limitationNote:
      platform === 'android'
        ? 'Clean Gradle debug build and manifest verification in CI; interactive device/screen-reader testing remains separate.'
        : 'Clean Xcode iOS Simulator build and Info.plist verification on macOS runner; physical device distribution requires signing.',
  };

  assertSanitizedEvidence(evidence);
  return evidence;
}

function parseCliArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!flag.startsWith('--') || !value) {
      throw new Error(`Invalid CLI option near "${flag}".`);
    }
    options[flag.slice(2)] = value;
    index += 1;
  }
  return options;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseCliArgs(process.argv.slice(2));
  const platform = args.platform;
  const artifactPath = resolve(repositoryRoot, args.artifact ?? '');
  const manifestPath = resolve(repositoryRoot, args.manifest ?? '');
  const outputPath = resolve(repositoryRoot, args.write ?? '');
  const appConfig = JSON.parse(
    readFileSync(join(repositoryRoot, 'apps/mobile/app.json'), 'utf8'),
  );

  const evidence = buildNativeEvidenceRecord({
    platform,
    appVersion: appConfig.expo?.version ?? '0.1.0',
    artifactPath,
    manifestPath,
    sdkDetails: {
      sdkLabel: args.sdk ?? 'unspecified',
    },
  });

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');
  stdout.write(`Wrote sanitized ${platform} native build evidence.\n`);
}
