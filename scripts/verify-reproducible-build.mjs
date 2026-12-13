import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { stderr, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { verifyRepositoryBuild } from './lib/reproducible-build.mjs';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

function parseArgs(argv) {
  let requireDist = false;
  let checkNativeDir = false;
  let writePath = null;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--require-dist') {
      requireDist = true;
    } else if (arg === '--check-native') {
      checkNativeDir = ['android', 'ios'].includes(argv[index + 1])
        ? argv[++index]
        : true;
    } else if (arg === '--write') {
      const nextValue = argv[index + 1];
      if (!nextValue) {
        throw new Error('--write requires an output file path.');
      }
      writePath = resolve(repositoryRoot, nextValue);
      index += 1;
    } else {
      throw new Error(`Unsupported argument: ${arg}`);
    }
  }

  return { requireDist, checkNativeDir, writePath };
}

const { requireDist, checkNativeDir, writePath } = parseArgs(process.argv.slice(2));
const result = verifyRepositoryBuild({
  repositoryRoot,
  requireDist,
  checkNativeDir,
});

if (!result.ok) {
  for (const issue of result.issues) {
    stderr.write(`ERROR: ${issue}\n`);
  }
  process.exitCode = 1;
} else {
  if (writePath) {
    mkdirSync(dirname(writePath), { recursive: true });
    writeFileSync(writePath, `${JSON.stringify(result.evidence, null, 2)}\n`, 'utf8');
  }
  stdout.write(
    `Reproducible build verification passed (version ${result.evidence.appVersion}, workflows: ${result.evidence.workflowsChecked.join(', ')}).\n`,
  );
  if (result.evidence.artifacts.mobileWebDist) {
    stdout.write(
      `Mobile web export SHA-256: ${result.evidence.artifacts.mobileWebDist.treeSha256} (${result.evidence.artifacts.mobileWebDist.fileCount} files)\n`,
    );
  }
  if (result.evidence.artifacts.adminDist) {
    stdout.write(
      `Admin build SHA-256: ${result.evidence.artifacts.adminDist.treeSha256} (${result.evidence.artifacts.adminDist.fileCount} files)\n`,
    );
  }
}
