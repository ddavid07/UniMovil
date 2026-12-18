import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

function collectSourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (
      entry.isFile() &&
      /\.(?:ts|tsx|css)$/.test(entry.name) &&
      !/\.(?:test|spec)\.(?:ts|tsx)$/.test(entry.name)
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

test('mobile/web and admin stylesheets enforce the >= 12px typographic floor (HU-095, HU-100.1)', () => {
  const mobileFiles = collectSourceFiles(join(repositoryRoot, 'apps/mobile/src'));
  const adminFiles = collectSourceFiles(join(repositoryRoot, 'apps/admin/src'));
  assert.ok(mobileFiles.length > 20);
  assert.ok(adminFiles.length > 10);

  const violations = [];
  for (const filePath of [...mobileFiles, ...adminFiles]) {
    const content = readFileSync(filePath, 'utf8');
    const rel = relative(repositoryRoot, filePath);

    for (const match of content.matchAll(/\bfontSize\s*:\s*(\d+(?:\.\d+)?)\b/g)) {
      const px = Number(match[1]);
      if (px < 12) {
        violations.push(`${rel}: fontSize ${px}px < 12px`);
      }
    }
    for (const match of content.matchAll(/\bfont-size\s*:\s*(\d+(?:\.\d+)?)px\b/gi)) {
      const px = Number(match[1]);
      if (px < 12) {
        violations.push(`${rel}: font-size ${px}px < 12px`);
      }
    }
    for (const match of content.matchAll(/\bfont-size\s*:\s*(\d+(?:\.\d+)?)rem\b/gi)) {
      const rem = Number(match[1]);
      if (rem * 16 < 12) {
        violations.push(`${rel}: font-size ${rem}rem (${rem * 16}px) < 12px`);
      }
    }
  }

  assert.deepEqual(violations, []);
});
