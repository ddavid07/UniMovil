import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const drizzleDir = join(repositoryRoot, 'apps/api/drizzle');

const PROTECTED_USER_TABLES = [
  'profiles',
  'favorites',
  'incidents',
  'incident_attachments',
  'incident_confirmations',
  'user_preferences',
  'saved_routes',
  'recent_history',
  'personal_notifications',
];

describe('Release artifact version parity and non-destructive upgrade migrations (HU-098)', () => {
  it('keeps identical artifact version across root, workspaces and Expo app.json', () => {
    const rootPkg = JSON.parse(
      readFileSync(join(repositoryRoot, 'package.json'), 'utf8'),
    ) as { version: string };
    const appJson = JSON.parse(
      readFileSync(join(repositoryRoot, 'apps/mobile/app.json'), 'utf8'),
    ) as { expo: { version: string } };
    const workspacePaths = [
      'apps/mobile/package.json',
      'apps/api/package.json',
      'apps/admin/package.json',
      'packages/contracts/package.json',
    ];

    assert.equal(appJson.expo.version, rootPkg.version);
    for (const relPath of workspacePaths) {
      const pkg = JSON.parse(readFileSync(join(repositoryRoot, relPath), 'utf8')) as {
        version: string;
      };
      assert.equal(pkg.version, rootPkg.version, `Version mismatch in ${relPath}`);
    }
  });

  it('ensures Drizzle SQL migrations preserve user favorites, preferences, routes and incidents on upgrade (HU-098.4)', () => {
    const journalPath = join(drizzleDir, 'meta/_journal.json');
    const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
      entries: Array<{ idx: number; when: number; tag: string }>;
    };

    assert.ok(
      journal.entries.length >= 10,
      'Expected baseline through 0009 migrations',
    );

    let previousWhen = -1;
    for (const [index, entry] of journal.entries.entries()) {
      assert.equal(entry.idx, index, `Migration idx out of sequence at ${entry.tag}`);
      assert.ok(
        entry.when > previousWhen,
        `Migration timestamp must increase monotonically at ${entry.tag}`,
      );
      previousWhen = entry.when;

      const sqlPath = join(drizzleDir, `${entry.tag}.sql`);
      assert.ok(existsSync(sqlPath), `Missing SQL migration file for ${entry.tag}`);
      const sql = readFileSync(sqlPath, 'utf8');

      for (const table of PROTECTED_USER_TABLES) {
        const dropTablePattern = new RegExp(
          `\\bDROP\\s+TABLE\\b[^;]*\\b${table}\\b`,
          'i',
        );
        const truncatePattern = new RegExp(`\\bTRUNCATE\\b[^;]*\\b${table}\\b`, 'i');
        const deletePattern = new RegExp(
          `\\bDELETE\\s+FROM\\s+(?:"?unimovil"?\\.)?"?${table}"?\\b`,
          'i',
        );

        assert.equal(
          dropTablePattern.test(sql),
          false,
          `Migration ${entry.tag} must not DROP protected user table "${table}"`,
        );
        assert.equal(
          truncatePattern.test(sql),
          false,
          `Migration ${entry.tag} must not TRUNCATE protected user table "${table}"`,
        );
        assert.equal(
          deletePattern.test(sql),
          false,
          `Migration ${entry.tag} must not DELETE rows from protected user table "${table}"`,
        );
      }
    }
  });
});
