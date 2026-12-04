import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { BadRequestException } from '@nestjs/common';
import { GTFS_MAX_UPLOAD_BYTES } from '@unimovil/contracts';
import type { AuthenticatedUser } from '../src/auth/auth.service';
import type { DatabaseService } from '../src/database/database.service';
import type { IncidentAuditService } from '../src/incidents/incident-audit.service';
import {
  extractGtfsTextEntries,
  GTFS_MAX_ENTRY_UNCOMPRESSED_BYTES,
  GTFS_MAX_ZIP_ENTRIES,
  GtfsArchiveError,
  parseGtfsCsv,
} from '../src/transit/gtfs-zip';
import { validateAndStageGtfsArchive } from '../src/transit/gtfs-validator';
import { TransitImportService } from '../src/transit/transit-import.service';

interface SyntheticZipEntry {
  name: string;
  content: Buffer;
  method?: number;
  flags?: number;
  declaredUncompressedSize?: number;
  declaredCompressedSize?: number;
}

function buildCustomZip(
  entries: SyntheticZipEntry[],
  options: {
    diskNumber?: number;
    centralDirDisk?: number;
    eocdEntryCountOverride?: number;
    eocdCdOffsetOverride?: number;
  } = {},
): Buffer {
  const localChunks: Buffer[] = [];
  const cdChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const method = entry.method ?? 0;
    const flags = entry.flags ?? 0;
    const payload =
      method === 8 ? deflateRawSync(entry.content) : Buffer.from(entry.content);
    const compressedSize = entry.declaredCompressedSize ?? payload.length;
    const uncompressedSize = entry.declaredUncompressedSize ?? entry.content.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(flags, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt32LE(0, 14);
    localHeader.writeUInt32LE(compressedSize, 18);
    localHeader.writeUInt32LE(uncompressedSize, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, payload);

    const cdEntry = Buffer.alloc(46);
    cdEntry.writeUInt32LE(0x02014b50, 0);
    cdEntry.writeUInt16LE(20, 4);
    cdEntry.writeUInt16LE(20, 6);
    cdEntry.writeUInt16LE(flags, 8);
    cdEntry.writeUInt16LE(method, 10);
    cdEntry.writeUInt32LE(0, 16);
    cdEntry.writeUInt32LE(compressedSize, 20);
    cdEntry.writeUInt32LE(uncompressedSize, 24);
    cdEntry.writeUInt16LE(nameBuf.length, 28);
    cdEntry.writeUInt16LE(0, 30);
    cdEntry.writeUInt16LE(0, 32);
    cdEntry.writeUInt32LE(offset, 42);

    cdChunks.push(cdEntry, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const cdBuffer = Buffer.concat(cdChunks);
  const eocd = Buffer.alloc(22);
  const entryCount = options.eocdEntryCountOverride ?? entries.length;
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(options.diskNumber ?? 0, 4);
  eocd.writeUInt16LE(options.centralDirDisk ?? 0, 6);
  eocd.writeUInt16LE(entryCount, 8);
  eocd.writeUInt16LE(entryCount, 10);
  eocd.writeUInt32LE(cdBuffer.length, 12);
  eocd.writeUInt32LE(options.eocdCdOffsetOverride ?? offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, cdBuffer, eocd]);
}

function assertArchiveErrorCode(fn: () => unknown, expectedCode: string): void {
  assert.throws(
    fn,
    (error: unknown) =>
      error instanceof GtfsArchiveError && error.code === expectedCode,
    `Expected GtfsArchiveError with code ${expectedCode}`,
  );
}

describe('GTFS ZIP archive hardening and CSV parser (HU-074, HU-080)', () => {
  it('rejects empty/corrupt archives, multi-disk headers, ZIP64 sentinels, and excessive entry counts', () => {
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(Buffer.alloc(0)),
      'CORRUPT_ZIP',
    );
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(Buffer.from('plain-text', 'utf8')),
      'CORRUPT_ZIP',
    );

    const multiDiskZip = buildCustomZip(
      [{ name: 'stops.txt', content: Buffer.from('stop_id\n1\n') }],
      { diskNumber: 1 },
    );
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(multiDiskZip),
      'UNSUPPORTED_MULTI_DISK_ZIP',
    );

    const zip64Eocd = buildCustomZip(
      [{ name: 'stops.txt', content: Buffer.from('stop_id\n1\n') }],
      { eocdEntryCountOverride: 0xffff },
    );
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(zip64Eocd),
      'UNSUPPORTED_ZIP64',
    );

    const tooManyEntries: SyntheticZipEntry[] = Array.from(
      { length: GTFS_MAX_ZIP_ENTRIES + 1 },
      (_, index) => ({
        name: `extra_${index}.txt`,
        content: Buffer.from('ok\n'),
      }),
    );
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(buildCustomZip(tooManyEntries)),
      'TOO_MANY_ENTRIES',
    );
  });

  it('rejects encrypted entries, oversized entries, zip bombs, corrupt deflate streams, size mismatches, unsupported methods, duplicates, and traversal paths', () => {
    const encrypted = buildCustomZip([
      { name: 'stops.txt', content: Buffer.from('stop_id\n1\n'), flags: 0x0001 },
    ]);
    assertArchiveErrorCode(() => extractGtfsTextEntries(encrypted), 'ENCRYPTED_ZIP');

    const entryTooLarge = buildCustomZip([
      {
        name: 'stops.txt',
        content: Buffer.from('x'),
        declaredUncompressedSize: GTFS_MAX_ENTRY_UNCOMPRESSED_BYTES + 1,
      },
    ]);
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(entryTooLarge),
      'ENTRY_TOO_LARGE',
    );

    // 2 MiB of zeros compresses down to a few KiB -> compression ratio > 120x
    const zipBombBuffer = Buffer.alloc(2 * 1024 * 1024, 0);
    const zipBomb = buildCustomZip([
      { name: 'stops.txt', content: zipBombBuffer, method: 8 },
    ]);
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(zipBomb),
      'SUSPICIOUS_COMPRESSION_RATIO',
    );

    const corruptDeflate = buildCustomZip([
      { name: 'stops.txt', content: Buffer.from('not-deflated-data'), method: 0 },
    ]);
    // Patch central directory and local header compression method from 0 to 8 without valid deflate payload
    corruptDeflate.writeUInt16LE(8, 8);
    const cdOffset = corruptDeflate.readUInt32LE(corruptDeflate.length - 6);
    corruptDeflate.writeUInt16LE(8, cdOffset + 10);
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(corruptDeflate),
      'CORRUPT_DEFLATE_STREAM',
    );

    const unsupportedMethod = buildCustomZip([
      { name: 'stops.txt', content: Buffer.from('stop_id\n1\n'), method: 99 },
    ]);
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(unsupportedMethod),
      'UNSUPPORTED_COMPRESSION_METHOD',
    );

    const sizeMismatch = buildCustomZip([
      {
        name: 'stops.txt',
        content: Buffer.from('stop_id\n1\n'),
        declaredUncompressedSize: 999,
      },
    ]);
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(sizeMismatch),
      'UNCOMPRESSED_SIZE_MISMATCH',
    );

    const duplicateTxt = buildCustomZip([
      { name: 'stops.txt', content: Buffer.from('stop_id\n1\n') },
      { name: 'nested/stops.txt', content: Buffer.from('stop_id\n2\n') },
    ]);
    assertArchiveErrorCode(
      () => extractGtfsTextEntries(duplicateTxt),
      'DUPLICATE_ARCHIVE_FILE',
    );

    for (const unsafePath of ['../stops.txt', '/etc/passwd', 'dir\\..\\stops.txt']) {
      const unsafeZip = buildCustomZip([
        { name: unsafePath, content: Buffer.from('x') },
      ]);
      assertArchiveErrorCode(
        () => extractGtfsTextEntries(unsafeZip),
        'UNSAFE_ARCHIVE_PATH',
      );
      const outcome = validateAndStageGtfsArchive(unsafeZip);
      assert.equal(outcome.staged, null);
      assert.equal(outcome.issues[0]?.code, 'UNSAFE_ARCHIVE_PATH');
    }
  });

  it('parses UTF-8 BOM, CRLF endings and RFC-4180 quotes, while reporting CSV column mismatches cleanly', () => {
    const bomCsv =
      '\uFEFFstop_id,stop_name,stop_lat,stop_lon\r\n' +
      '4514,"Parada ""Facultad, Norte""",40.4435,-3.7247\r\n' +
      '\r\n' +
      '1688,Ciudad Universitaria,40.4445\r\n';

    const parsed = parseGtfsCsv(bomCsv);
    assert.deepEqual(parsed.headers, ['stop_id', 'stop_name', 'stop_lat', 'stop_lon']);
    assert.equal(parsed.rows.length, 1);
    assert.equal(parsed.rows[0]?.rowNumber, 2);
    assert.equal(parsed.rows[0]?.values['stop_name'], 'Parada "Facultad, Norte"');
    assert.deepEqual(parsed.columnMismatchRows, [4]);

    const outcome = validateAndStageGtfsArchive(
      buildCustomZip([
        { name: 'stops.txt', content: Buffer.from(bomCsv, 'utf8') },
        {
          name: 'routes.txt',
          content: Buffer.from('route_id,route_short_name\n044,44\n'),
        },
        {
          name: 'calendar.txt',
          content: Buffer.from(
            'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nLA,1,1,1,1,1,0,0,20261101,20271231\n',
          ),
        },
        {
          name: 'trips.txt',
          content: Buffer.from('route_id,service_id,trip_id\n044,LA,t1\n'),
        },
        {
          name: 'stop_times.txt',
          content: Buffer.from(
            'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nt1,08:00:00,08:00:00,4514,1\n',
          ),
        },
      ]),
    );
    assert.ok(outcome.blockingCount >= 1);
    assert.ok(
      outcome.issues.some(
        (issue) =>
          issue.file === 'stops.txt' &&
          issue.row === 4 &&
          issue.code === 'COLUMN_COUNT_MISMATCH',
      ),
    );
  });

  it('rejects missing, empty and oversized upload payloads before querying the database', async () => {
    let queryCount = 0;
    const importService = new TransitImportService(
      {
        runtimeQuery: async () => {
          queryCount += 1;
          return { rows: [] };
        },
      } as unknown as DatabaseService,
      {} as unknown as IncidentAuditService,
    );
    const admin: AuthenticatedUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: null,
      source: 'cookie',
      role: 'admin',
      accountStatus: 'active',
    };

    await assert.rejects(
      importService.previewGtfsImport(admin, undefined),
      BadRequestException,
    );
    await assert.rejects(
      importService.previewGtfsImport(admin, {
        buffer: Buffer.alloc(0),
        originalname: 'empty.zip',
      }),
      BadRequestException,
    );
    await assert.rejects(
      importService.previewGtfsImport(admin, {
        buffer: Buffer.alloc(GTFS_MAX_UPLOAD_BYTES + 1),
        originalname: 'huge.zip',
      }),
      BadRequestException,
    );
    assert.equal(queryCount, 0);
  });
});
