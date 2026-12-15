/**
 * Pure TypeScript ZIP File Generator
 * Generates valid standard PKZip (.zip) archives without external dependencies.
 * Compatible with Windows Explorer, macOS Finder, 7-Zip, WinRAR and Linux unzip.
 */

// CRC32 Lookup Table
function makeCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = makeCrcTable();

export function calculateCrc32(data: Uint8Array): number {
  let crc = 0 ^ (-1);
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ data[i]) & 0xff];
  }
  return (crc ^ (-1)) >>> 0;
}

export interface ZipInputFile {
  name: string;
  data: Uint8Array | string;
  lastModified?: Date;
}

export function buildZip(files: ZipInputFile[]): Uint8Array {
  const encoder = new TextEncoder();
  const fileRecords: Array<{
    nameBytes: Uint8Array;
    crc: number;
    size: number;
    offset: number;
    dosTime: number;
    dosDate: number;
  }> = [];

  const parts: Uint8Array[] = [];
  let currentOffset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name.replace(/\\/g, '/'));
    const dataBytes = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
    const crc = calculateCrc32(dataBytes);
    const size = dataBytes.length;

    // Convert Date to DOS time/date format
    const d = file.lastModified || new Date();
    const dosTime = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff;
    const dosDate = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;

    // 1. Local File Header (30 bytes + name length)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const view = new DataView(localHeader.buffer);

    view.setUint32(0, 0x04034b50, true);  // Local file header signature
    view.setUint16(4, 20, true);          // Version needed to extract (2.0)
    view.setUint16(6, 0x0800, true);      // General purpose bit flag (UTF-8 filename)
    view.setUint16(8, 0, true);           // Compression method (0 = store)
    view.setUint16(10, dosTime, true);    // Last mod file time
    view.setUint16(12, dosDate, true);    // Last mod file date
    view.setUint32(14, crc, true);        // CRC-32
    view.setUint32(18, size, true);       // Compressed size
    view.setUint32(22, size, true);       // Uncompressed size
    view.setUint16(26, nameBytes.length, true); // File name length
    view.setUint16(28, 0, true);          // Extra field length

    localHeader.set(nameBytes, 30);

    parts.push(localHeader);
    parts.push(dataBytes);

    fileRecords.push({
      nameBytes,
      crc,
      size,
      offset: currentOffset,
      dosTime,
      dosDate
    });

    currentOffset += localHeader.length + dataBytes.length;
  }

  // 2. Central Directory
  const centralDirectoryStart = currentOffset;
  let centralDirectorySize = 0;

  for (const rec of fileRecords) {
    const cdHeader = new Uint8Array(46 + rec.nameBytes.length);
    const view = new DataView(cdHeader.buffer);

    view.setUint32(0, 0x02014b50, true);  // Central directory file header signature
    view.setUint16(4, 20, true);          // Version made by (2.0)
    view.setUint16(6, 20, true);          // Version needed to extract (2.0)
    view.setUint16(8, 0x0800, true);      // General purpose bit flag (UTF-8 filename)
    view.setUint16(10, 0, true);          // Compression method (0 = store)
    view.setUint16(12, rec.dosTime, true); // Last mod file time
    view.setUint16(14, rec.dosDate, true); // Last mod file date
    view.setUint32(16, rec.crc, true);     // CRC-32
    view.setUint32(20, rec.size, true);    // Compressed size
    view.setUint32(24, rec.size, true);    // Uncompressed size
    view.setUint16(28, rec.nameBytes.length, true); // File name length
    view.setUint16(30, 0, true);          // Extra field length
    view.setUint16(32, 0, true);          // File comment length
    view.setUint16(34, 0, true);          // Disk number start
    view.setUint16(36, 0, true);          // Internal file attributes
    view.setUint32(38, 0, true);          // External file attributes
    view.setUint32(42, rec.offset, true);  // Relative offset of local header

    cdHeader.set(rec.nameBytes, 46);

    parts.push(cdHeader);
    centralDirectorySize += cdHeader.length;
  }

  // 3. End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);

  eocdView.setUint32(0, 0x06054b50, true);               // EOCD signature
  eocdView.setUint16(4, 0, true);                        // Number of this disk
  eocdView.setUint16(6, 0, true);                        // Disk where central directory starts
  eocdView.setUint16(8, fileRecords.length, true);       // Number of central directory records on this disk
  eocdView.setUint16(10, fileRecords.length, true);      // Total number of central directory records
  eocdView.setUint32(12, centralDirectorySize, true);    // Size of central directory
  eocdView.setUint32(16, centralDirectoryStart, true);   // Offset of start of central directory
  eocdView.setUint16(20, 0, true);                       // Comment length

  parts.push(eocd);

  const totalLength = parts.reduce((acc, p) => acc + p.length, 0);
  const merged = new Uint8Array(totalLength);
  let pos = 0;
  for (const p of parts) {
    merged.set(p, pos);
    pos += p.length;
  }
  return merged;
}

export function createZipBlob(files: ZipInputFile[]): Blob {
  const bytes = buildZip(files);
  return new Blob([bytes], { type: 'application/zip' });
}

export function downloadZipFile(filename: string, files: ZipInputFile[]): void {
  const blob = createZipBlob(files);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.zip') ? filename : `${filename}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
