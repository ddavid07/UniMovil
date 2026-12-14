import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';

const REQUIRED_ENV_KEYS = [
  'API_HOST',
  'API_PORT',
  'WEB_APP_URL',
  'WEB_ORIGINS',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'MIGRATION_DATABASE_URL',
  'DATABASE_URL',
  'WEB_SESSION_ENCRYPTION_KEY',
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  'EXPO_PUBLIC_API_URL',
];

const SENSITIVE_EMPTY_ENV_KEYS = new Set([
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'MIGRATION_DATABASE_URL',
  'DATABASE_URL',
  'WEB_SESSION_ENCRYPTION_KEY',
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  'RUNTIME_DB_PASSWORD',
]);

const FORBIDDEN_ANDROID_PERMISSIONS = [
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
];

const FORBIDDEN_IOS_PLIST_KEYS = [
  'NSLocationAlwaysAndWhenInUseUsageDescription',
  'NSLocationAlwaysUsageDescription',
  'NSCameraUsageDescription',
  'NSMicrophoneUsageDescription',
];

const SECRET_LIKE_PATTERNS = [
  /\beyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /\bsk_(?:live|test)_[A-Za-z0-9]{12,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /postgresql:\/\/[^:\s]+:[^@\s]{6,}@/i,
];

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function toPosixRelative(rootDir, fullPath) {
  return relative(rootDir, fullPath).split(sep).join(posix.sep);
}

/**
 * Computes a deterministic SHA-256 tree summary for a build directory.
 * Sorted relative POSIX paths and content hashes keep the digest independent
 * of workspace absolute paths or filesystem traversal order.
 */
export function hashDirectoryTree(directoryPath) {
  if (!existsSync(directoryPath)) {
    return null;
  }

  const fileEntries = [];

  function walk(currentDir) {
    const entries = readdirSync(currentDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      const contents = readFileSync(fullPath);
      const fileSha256 = createHash('sha256').update(contents).digest('hex');
      fileEntries.push({
        path: toPosixRelative(directoryPath, fullPath),
        bytes: statSync(fullPath).size,
        sha256: fileSha256,
      });
    }
  }

  walk(directoryPath);
  fileEntries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const treeDigestInput = fileEntries
    .map((entry) => `${entry.path}:${entry.sha256}\n`)
    .join('');
  const treeSha256 = createHash('sha256').update(treeDigestInput).digest('hex');
  const totalBytes = fileEntries.reduce((sum, entry) => sum + entry.bytes, 0);

  return {
    fileCount: fileEntries.length,
    totalBytes,
    treeSha256,
  };
}

/**
 * Validates that an `.env.example` template declares required keys and keeps
 * sensitive/runtime secrets blank.
 */
export function verifyEnvExample(envText) {
  const issues = [];
  const entries = new Map();

  for (const rawLine of envText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const separator = line.indexOf('=');
    if (separator <= 0) {
      issues.push(`Invalid line in .env.example.`);
      continue;
    }
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (!REQUIRED_ENV_KEYS.includes(key) && key !== 'RUNTIME_DB_PASSWORD') {
      issues.push('Unexpected variable in .env.example.');
      continue;
    }
    if (entries.has(key)) issues.push('Duplicate variable in .env.example.');
    entries.set(key, value);
  }

  for (const requiredKey of REQUIRED_ENV_KEYS) {
    if (!entries.has(requiredKey)) {
      issues.push(`.env.example is missing required variable "${requiredKey}".`);
    }
  }

  for (const [key, value] of entries.entries()) {
    if (SENSITIVE_EMPTY_ENV_KEYS.has(key) && value !== '') {
      issues.push(`.env.example must keep "${key}" empty so no credentials leak.`);
    }
    if (SECRET_LIKE_PATTERNS.some((pattern) => pattern.test(value))) {
      issues.push(`.env.example contains a secret-like value for "${key}".`);
    }
  }

  return {
    issues,
    declaredKeys: Array.from(entries.keys()),
  };
}

/**
 * Verifies ADR-0006 security and determinism rules for a GitHub Actions workflow.
 */
export function verifyWorkflowGovernance(fileName, yamlContent) {
  const issues = [];

  if (!/^permissions:\s*(?:\r?\n|$)/m.test(yamlContent)) {
    issues.push(`${fileName}: missing top-level permissions block.`);
  }
  if (/^permissions:\s*write-all\s*$/m.test(yamlContent)) {
    issues.push(`${fileName}: overly broad "permissions: write-all" is forbidden.`);
  }
  if (
    /^\s*push:\s*(?:\r?\n|$)/m.test(yamlContent) &&
    !/^concurrency:/m.test(yamlContent)
  ) {
    issues.push(`${fileName}: push-triggered workflow must define concurrency.`);
  }

  const lines = yamlContent.split(/\r?\n/);
  let inJobs = false;
  let currentJob = null;
  let jobHasTimeout = false;

  for (const line of lines) {
    if (!inJobs) {
      if (/^jobs:\s*$/.test(line)) {
        inJobs = true;
      }
      continue;
    }
    if (/^[a-zA-Z0-9_-]+:/.test(line)) {
      break;
    }
    const jobMatch = /^ {2}([a-zA-Z0-9_-]+):\s*(?:#.*)?$/.exec(line);
    if (jobMatch) {
      if (currentJob && !jobHasTimeout) {
        issues.push(`${fileName}: job "${currentJob}" must specify timeout-minutes.`);
      }
      currentJob = jobMatch[1];
      jobHasTimeout = false;
      continue;
    }
    if (currentJob && /^ {4}timeout-minutes:\s*\d+/.test(line)) {
      jobHasTimeout = true;
    }
  }

  if (currentJob && !jobHasTimeout) {
    issues.push(`${fileName}: job "${currentJob}" must specify timeout-minutes.`);
  }

  for (const match of yamlContent.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)) {
    const rawRef = match[1].replace(/^['"]|['"]$/g, '');
    if (rawRef.startsWith('./')) {
      continue;
    }
    if (!/@[0-9a-f]{40}$/i.test(rawRef)) {
      issues.push(
        `${fileName}: action "${rawRef}" must be pinned to a full 40-char commit SHA.`,
      );
    }
  }

  if (SECRET_LIKE_PATTERNS.some((pattern) => pattern.test(yamlContent))) {
    issues.push(`${fileName}: detected secret-like token pattern in workflow.`);
  }

  return issues;
}

/**
 * Verifies Expo `app.json` native privacy/platform configuration (ADR-0009, ADR-0011).
 */
export function verifyExpoConfig(appConfig) {
  const issues = [];
  const expo = appConfig?.expo;
  if (!expo || typeof expo !== 'object') {
    return ['apps/mobile/app.json: missing top-level "expo" object.'];
  }

  if (expo.scheme !== 'unimovil') {
    issues.push(
      `apps/mobile/app.json: expected scheme "unimovil", got "${expo.scheme}".`,
    );
  }
  if (expo.ios?.bundleIdentifier !== 'es.unimovil.app') {
    issues.push(
      'apps/mobile/app.json: ios.bundleIdentifier must remain "es.unimovil.app".',
    );
  }
  if (expo.android?.package !== 'es.unimovil.app') {
    issues.push('apps/mobile/app.json: android.package must remain "es.unimovil.app".');
  }
  if (expo.web?.output !== 'static') {
    issues.push('apps/mobile/app.json: web.output must remain "static".');
  }

  const plugins = Array.isArray(expo.plugins) ? expo.plugins : [];
  const locationPlugin = plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-location',
  );
  if (!locationPlugin || typeof locationPlugin[1] !== 'object') {
    issues.push('apps/mobile/app.json: missing configured expo-location plugin.');
  } else {
    const loc = locationPlugin[1];
    const falseFlags = [
      'locationAlwaysAndWhenInUsePermission',
      'locationAlwaysPermission',
      'locationFullAccuracyPermission',
      'motionUsagePermission',
      'isIosBackgroundLocationEnabled',
      'isAndroidBackgroundLocationEnabled',
      'isAndroidForegroundServiceEnabled',
    ];
    for (const flag of falseFlags) {
      if (loc[flag] !== false) {
        issues.push(
          `apps/mobile/app.json: expo-location "${flag}" must be explicitly false.`,
        );
      }
    }
  }

  const imagePickerPlugin = plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-image-picker',
  );
  if (imagePickerPlugin && typeof imagePickerPlugin[1] === 'object') {
    if (imagePickerPlugin[1].cameraPermission !== false) {
      issues.push(
        'apps/mobile/app.json: expo-image-picker "cameraPermission" must be false.',
      );
    }
    if (imagePickerPlugin[1].microphonePermission !== false) {
      issues.push(
        'apps/mobile/app.json: expo-image-picker "microphonePermission" must be false.',
      );
    }
  }

  return issues;
}

/**
 * Checks a generated AndroidManifest.xml against ADR-0009 privacy constraints.
 * Expo emits `tools:node="remove"` entries when optional plugin permissions are
 * disabled; only active grants (without `tools:node="remove"`) are treated as declared.
 */
export function verifyAndroidManifestPermissions(manifestXml) {
  const issues = [];
  const declaredPermissions = [];
  for (const match of manifestXml.matchAll(/<uses-permission\b([^>]*)\/?>/g)) {
    const attrs = match[1] ?? '';
    if (/tools:node="remove"/.test(attrs)) {
      continue;
    }
    const nameMatch = /android:name="([^"]+)"/.exec(attrs);
    if (nameMatch) {
      declaredPermissions.push(nameMatch[1]);
    }
  }

  for (const forbidden of FORBIDDEN_ANDROID_PERMISSIONS) {
    if (declaredPermissions.includes(forbidden)) {
      issues.push(`AndroidManifest.xml declares forbidden permission "${forbidden}".`);
    }
  }

  if (!manifestXml.includes('android:scheme="unimovil"')) {
    issues.push('AndroidManifest.xml does not declare deep-link scheme "unimovil".');
  }

  return { issues, declaredPermissions };
}

/**
 * Checks a generated iOS Info.plist against URL scheme and permission constraints.
 */
export function verifyIosInfoPlist(plistXml) {
  const issues = [];
  for (const forbiddenKey of FORBIDDEN_IOS_PLIST_KEYS) {
    if (plistXml.includes(`<key>${forbiddenKey}</key>`)) {
      issues.push(`Info.plist declares forbidden permission key "${forbiddenKey}".`);
    }
  }
  if (!plistXml.includes('<string>unimovil</string>')) {
    issues.push('Info.plist does not declare URL scheme "unimovil".');
  }
  return { issues };
}

/**
 * Ensures serialized evidence objects contain no secret-like strings or local user paths.
 */
export function assertSanitizedEvidence(evidence) {
  const serialized = JSON.stringify(evidence);
  for (const pattern of SECRET_LIKE_PATTERNS) {
    if (pattern.test(serialized)) {
      throw new Error('Generated evidence matched a secret-like pattern.');
    }
  }
  if (/\/Users\/|\/home\/|[A-Za-z]:\\/.test(serialized)) {
    throw new Error('Generated evidence must not contain local absolute paths.');
  }
}

/**
 * Verifies workspace toolchain, env templates, workflow governance, Expo config,
 * optional prebuilt native manifests, and build distribution artifacts.
 */
export function verifyRepositoryBuild({
  repositoryRoot,
  requireDist = false,
  checkNativeDir = false,
}) {
  const issues = [];

  const nodeVersion = readFileSync(
    join(repositoryRoot, '.node-version'),
    'utf8',
  ).trim();
  const rootPkg = readJson(join(repositoryRoot, 'package.json'));
  const mobilePkg = readJson(join(repositoryRoot, 'apps/mobile/package.json'));
  const apiPkg = readJson(join(repositoryRoot, 'apps/api/package.json'));
  const adminPkg = readJson(join(repositoryRoot, 'apps/admin/package.json'));
  const contractsPkg = readJson(
    join(repositoryRoot, 'packages/contracts/package.json'),
  );
  const appConfig = readJson(join(repositoryRoot, 'apps/mobile/app.json'));

  if (!rootPkg.engines?.node || !rootPkg.engines.node.includes(nodeVersion)) {
    issues.push(
      `package.json engines.node ("${rootPkg.engines?.node ?? ''}") must align with .node-version ("${nodeVersion}").`,
    );
  }
  if (rootPkg.packageManager !== 'npm@11.20.0') {
    issues.push(
      `package.json packageManager must be pinned to "npm@11.20.0", got "${rootPkg.packageManager}".`,
    );
  }

  if (process.versions.node !== nodeVersion)
    issues.push('Node runtime differs from .node-version.');
  const npmVersion = process.env.npm_config_user_agent?.match(/^npm\/([^\s]+)/)?.[1];
  if (npmVersion && rootPkg.packageManager !== 'npm@' + npmVersion)
    issues.push('npm runtime differs from packageManager.');

  const versions = new Map([
    ['root', rootPkg.version],
    ['@unimovil/mobile', mobilePkg.version],
    ['@unimovil/api', apiPkg.version],
    ['@unimovil/admin', adminPkg.version],
    ['@unimovil/contracts', contractsPkg.version],
    ['expo.version', appConfig.expo?.version],
  ]);
  for (const [label, version] of versions.entries()) {
    if (version !== rootPkg.version) {
      issues.push(
        `Version mismatch for ${label}: expected "${rootPkg.version}", got "${version}".`,
      );
    }
  }

  issues.push(...verifyExpoConfig(appConfig));

  const envExampleResult = verifyEnvExample(
    readFileSync(join(repositoryRoot, '.env.example'), 'utf8'),
  );
  issues.push(...envExampleResult.issues);

  const workflowsDir = join(repositoryRoot, '.github/workflows');
  const workflowFiles = readdirSync(workflowsDir)
    .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
    .sort();
  for (const fileName of workflowFiles) {
    const content = readFileSync(join(workflowsDir, fileName), 'utf8');
    issues.push(...verifyWorkflowGovernance(fileName, content));
  }

  const mobileDist = hashDirectoryTree(join(repositoryRoot, 'apps/mobile/dist'));
  const adminDist = hashDirectoryTree(join(repositoryRoot, 'apps/admin/dist'));
  if (requireDist) {
    if (
      !mobileDist ||
      !existsSync(join(repositoryRoot, 'apps/mobile/dist/index.html'))
    ) {
      issues.push('Missing apps/mobile/dist output (run npm run export:web).');
    }
    if (!adminDist || !existsSync(join(repositoryRoot, 'apps/admin/dist/index.html'))) {
      issues.push('Missing apps/admin/dist output (run npm run admin:build).');
    }
  }

  const nativeChecks = {};
  if (checkNativeDir) {
    const androidManifestPath = join(
      repositoryRoot,
      'apps/mobile/android/app/src/main/AndroidManifest.xml',
    );
    if (checkNativeDir === 'android' && !existsSync(androidManifestPath))
      issues.push('Missing generated AndroidManifest.xml.');
    if (existsSync(androidManifestPath)) {
      const result = verifyAndroidManifestPermissions(
        readFileSync(androidManifestPath, 'utf8'),
      );
      issues.push(...result.issues);
      nativeChecks.androidManifest = {
        checked: true,
        declaredPermissions: result.declaredPermissions,
      };
    }

    const iosInfoPlistPath = join(
      repositoryRoot,
      'apps/mobile/ios/UniMovil/Info.plist',
    );
    if (checkNativeDir === 'ios' && !existsSync(iosInfoPlistPath))
      issues.push('Missing generated Info.plist.');
    if (existsSync(iosInfoPlistPath)) {
      const result = verifyIosInfoPlist(readFileSync(iosInfoPlistPath, 'utf8'));
      issues.push(...result.issues);
      nativeChecks.iosInfoPlist = { checked: true };
    }
  }

  if (checkNativeDir === true && !Object.keys(nativeChecks).length)
    issues.push('No native manifests found.');
  const evidence = {
    schemaVersion: 1,
    appVersion: appConfig.expo?.version ?? rootPkg.version,
    lockfileSha256: createHash('sha256')
      .update(readFileSync(join(repositoryRoot, 'package-lock.json')))
      .digest('hex'),
    toolchain: {
      node: nodeVersion,
      packageManager: rootPkg.packageManager,
    },
    mobileConfig: {
      scheme: appConfig.expo?.scheme,
      androidPackage: appConfig.expo?.android?.package,
      iosBundleIdentifier: appConfig.expo?.ios?.bundleIdentifier,
      webOutput: appConfig.expo?.web?.output,
    },
    envTemplateKeys: envExampleResult.declaredKeys,
    workflowsChecked: workflowFiles,
    artifacts: {
      mobileWebDist: mobileDist,
      adminDist,
    },
    nativeChecks,
  };

  assertSanitizedEvidence(evidence);

  return {
    ok: issues.length === 0,
    issues,
    evidence,
  };
}
