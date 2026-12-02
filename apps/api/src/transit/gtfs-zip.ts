import { inflateRawSync } from 'node:zlib';

export const GTFS_MAX_ZIP_ENTRIES = 64;
export const GTFS_MAX_ENTRY_UNCOMPRESSED_BYTES = 32 * 1024 * 1024;
export const GTFS_MAX_TOTAL_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 120;
const MIN_RATIO_GUARD_BYTES = 1024 * 1024;

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

export class GtfsArchiveError extends Error {
  constructor(
    readonly code: string,
    readonly file: string,
    message: string,
  ) {
    super(message);
  }
}

export interface CsvRowRecord {
  rowNumber: number;
  values: Record<string, string>;
}

export interface ParsedCsvFile {
  headers: string[];
  rows: CsvRowRecord[];
  columnMismatchRows: number[];
}

function validateZipEntryName(rawName: string): string {
  const normalized = rawName.replace(/^\.\//, '');
  if (
    !normalized ||
    normalized.includes('\0') ||
    normalized.startsWith('/') ||
    normalized.includes('\\') ||
    normalized.split('/').includes('..')
  ) {
    throw new GtfsArchiveError(
      'UNSAFE_ARCHIVE_PATH',
      rawName || 'archivo.zip',
      `El archivo ZIP contiene una ruta no permitida («${rawName}»).`,
    );
  }
  return normalized;
}

/**
 * Extracts text files from an EMT GTFS ZIP buffer using Node built-in zlib
 * while guarding against corrupt headers, path traversal, and zip bombs.
 */
export function extractGtfsTextEntries(buffer: Buffer): Map<string, string> {
  if (buffer.length < 22) {
    throw new GtfsArchiveError(
      'CORRUPT_ZIP',
      'archivo.zip',
      'El archivo ZIP está vacío o truncado.',
    );
  }

  let eocdOffset = -1;
  const searchStart = Math.max(0, buffer.length - 65_557);
  for (let offset = buffer.length - 22; offset >= searchStart; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) {
      const commentLen = buffer.readUInt16LE(offset + 20);
      if (offset + 22 + commentLen === buffer.length) {
        eocdOffset = offset;
        break;
      }
    }
  }

  if (eocdOffset === -1) {
    throw new GtfsArchiveError(
      'CORRUPT_ZIP',
      'archivo.zip',
      'No se encontró la cabecera del directorio central en el archivo ZIP.',
    );
  }

  const diskNumber = buffer.readUInt16LE(eocdOffset + 4);
  const startDisk = buffer.readUInt16LE(eocdOffset + 6);
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (diskNumber !== 0 || startDisk !== 0) {
    throw new GtfsArchiveError(
      'UNSUPPORTED_MULTI_DISK_ZIP',
      'archivo.zip',
      'No se admiten archivos ZIP divididos en varios volúmenes.',
    );
  }

  if (entryCount === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new GtfsArchiveError(
      'UNSUPPORTED_ZIP64',
      'archivo.zip',
      'El tamaño o estructura ZIP64 excede el límite admitido para este importador.',
    );
  }

  if (entryCount > GTFS_MAX_ZIP_ENTRIES) {
    throw new GtfsArchiveError(
      'TOO_MANY_ENTRIES',
      'archivo.zip',
      `El ZIP contiene demasiadas entradas (${entryCount}; máximo ${GTFS_MAX_ZIP_ENTRIES}).`,
    );
  }

  if (cdOffset + cdSize > eocdOffset) {
    throw new GtfsArchiveError(
      'CORRUPT_ZIP',
      'archivo.zip',
      'El directorio central del archivo ZIP apunta fuera de los límites del fichero.',
    );
  }

  const entries = new Map<string, string>();
  let totalUncompressed = 0;
  let pos = cdOffset;

  for (let index = 0; index < entryCount; index += 1) {
    if (pos + 46 > cdOffset + cdSize || buffer.readUInt32LE(pos) !== CD_SIGNATURE) {
      throw new GtfsArchiveError(
        'CORRUPT_ZIP',
        'archivo.zip',
        'La tabla de entradas del archivo ZIP está dañada.',
      );
    }

    const flags = buffer.readUInt16LE(pos + 8);
    const method = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const uncompressedSize = buffer.readUInt32LE(pos + 24);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localOffset = buffer.readUInt32LE(pos + 42);

    const recordEnd = pos + 46 + nameLen + extraLen + commentLen;
    if (recordEnd > cdOffset + cdSize) {
      throw new GtfsArchiveError(
        'CORRUPT_ZIP',
        'archivo.zip',
        'El registro de entrada del ZIP está truncado.',
      );
    }

    const rawName = buffer.toString('utf8', pos + 46, pos + 46 + nameLen);
    pos = recordEnd;

    const safePath = validateZipEntryName(rawName);
    if (safePath.endsWith('/')) continue;
    const basename = safePath.includes('/')
      ? safePath.slice(safePath.lastIndexOf('/') + 1)
      : safePath;
    if (safePath.startsWith('__MACOSX/') || basename.startsWith('._')) continue;
    if ((flags & 0x0001) !== 0) {
      throw new GtfsArchiveError(
        'ENCRYPTED_ZIP',
        safePath,
        `La entrada «${safePath}» está cifrada con contraseña y no puede validarse.`,
      );
    }

    if (uncompressedSize > GTFS_MAX_ENTRY_UNCOMPRESSED_BYTES) {
      throw new GtfsArchiveError(
        'ENTRY_TOO_LARGE',
        safePath,
        `La entrada «${safePath}» supera el límite máximo permitido (${GTFS_MAX_ENTRY_UNCOMPRESSED_BYTES} bytes).`,
      );
    }

    if (
      uncompressedSize > MIN_RATIO_GUARD_BYTES &&
      (compressedSize === 0 ||
        uncompressedSize / compressedSize > MAX_COMPRESSION_RATIO)
    ) {
      throw new GtfsArchiveError(
        'SUSPICIOUS_COMPRESSION_RATIO',
        safePath,
        `La entrada «${safePath}» presenta una relación de compresión anómala.`,
      );
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > GTFS_MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new GtfsArchiveError(
        'ARCHIVE_TOO_LARGE',
        'archivo.zip',
        'El contenido descomprimido del ZIP supera el límite máximo permitido (64 MiB).',
      );
    }

    if (
      localOffset + 30 > cdOffset ||
      buffer.readUInt32LE(localOffset) !== LOCAL_SIGNATURE
    ) {
      throw new GtfsArchiveError(
        'CORRUPT_ZIP',
        safePath,
        `La cabecera local de «${safePath}» es inválida.`,
      );
    }

    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > cdOffset) {
      throw new GtfsArchiveError(
        'CORRUPT_ZIP',
        safePath,
        `Los datos comprimidos de «${safePath}» están truncados.`,
      );
    }

    const payload = buffer.subarray(dataStart, dataEnd);
    let decoded: Buffer;
    if (method === 0) {
      decoded = payload;
    } else if (method === 8) {
      try {
        decoded = inflateRawSync(payload, {
          maxOutputLength: GTFS_MAX_ENTRY_UNCOMPRESSED_BYTES,
        });
      } catch {
        throw new GtfsArchiveError(
          'CORRUPT_DEFLATE_STREAM',
          safePath,
          `No se pudo descomprimir la entrada «${safePath}».`,
        );
      }
    } else {
      throw new GtfsArchiveError(
        'UNSUPPORTED_COMPRESSION_METHOD',
        safePath,
        `El método de compresión (${method}) de «${safePath}» no está soportado.`,
      );
    }

    if (decoded.length !== uncompressedSize) {
      throw new GtfsArchiveError(
        'UNCOMPRESSED_SIZE_MISMATCH',
        safePath,
        `El tamaño descomprimido de «${safePath}» no coincide con la cabecera del ZIP.`,
      );
    }

    if (basename.endsWith('.txt')) {
      if (entries.has(basename)) {
        throw new GtfsArchiveError(
          'DUPLICATE_ARCHIVE_FILE',
          basename,
          `El archivo ZIP contiene entradas duplicadas para «${basename}».`,
        );
      }
      entries.set(basename, decoded.toString('utf8'));
    }
  }

  return entries;
}

/**
 * Parses a GTFS CSV text payload keeping 1-based line numbers for actionable errors.
 */
export function parseGtfsCsv(rawText: string): ParsedCsvFile {
  const text = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText;
  const parsedRows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[index + 1] === '"') {
          currentCell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r') {
      if (text[index + 1] === '\n') index += 1;
      currentRow.push(currentCell);
      parsedRows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell);
      parsedRows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    parsedRows.push(currentRow);
  }

  const nonEmptyRows = parsedRows
    .map((cells, zeroIndex) => ({ rowNumber: zeroIndex + 1, cells }))
    .filter((entry) => entry.cells.some((cell) => cell.trim().length > 0));

  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [], columnMismatchRows: [] };
  }

  const headers = nonEmptyRows[0]!.cells.map((header) => header.trim());
  const rows: CsvRowRecord[] = [];
  const columnMismatchRows: number[] = [];

  for (let index = 1; index < nonEmptyRows.length; index += 1) {
    const entry = nonEmptyRows[index]!;
    if (entry.cells.length !== headers.length) {
      columnMismatchRows.push(entry.rowNumber);
      continue;
    }
    const values: Record<string, string> = {};
    for (let col = 0; col < headers.length; col += 1) {
      values[headers[col]!] = (entry.cells[col] ?? '').trim();
    }
    rows.push({ rowNumber: entry.rowNumber, values });
  }

  return { headers, rows, columnMismatchRows };
}
