/**
 * EPUB archive unpacking with decompression-bomb circuit breakers, Zip-Slip
 * protection, DRM detection and font de-obfuscation (docs/SECURITY.md §2).
 */
import { unzipSync } from 'fflate';
import { EpubImportError } from './errors';
import { normalizeArchivePath } from './paths';
import { childrenByLocalName, decodeUtf8, descendantsByLocalName, firstChildByLocalName, parseXml } from './xml';

export const ZIP_LIMITS = {
  maxCompressedBytes: 200 * 1024 * 1024,
  maxTotalUncompressedBytes: 250 * 1024 * 1024,
  maxEntryUncompressedBytes: 50 * 1024 * 1024,
  maxCompressionRatio: 100,
  ratioCheckMinBytes: 64 * 1024,
  maxEntries: 5000,
} as const;

export type ArchiveEntries = Map<string, Uint8Array>;

export function unzipEpub(input: Uint8Array, limits = ZIP_LIMITS): ArchiveEntries {
  if (input.byteLength > limits.maxCompressedBytes) {
    throw new EpubImportError('ZIP_BOMB_DETECTED', `Archive exceeds ${limits.maxCompressedBytes} bytes.`);
  }
  if (input.byteLength < 4 || input[0] !== 0x50 || input[1] !== 0x4b || input[2] !== 0x03 || input[3] !== 0x04) {
    throw new EpubImportError('INVALID_ZIP', 'Missing ZIP local file header signature.');
  }

  let entryCount = 0;
  let declaredTotal = 0;
  let bombReason: string | null = null;
  let traversalError: EpubImportError | null = null;

  let raw: Record<string, Uint8Array>;
  try {
    raw = unzipSync(input, {
      filter(file) {
        if (bombReason || traversalError) return false;
        if (file.name.endsWith('/')) return false;
        try {
          normalizeArchivePath(file.name);
        } catch (e) {
          traversalError = e as EpubImportError;
          return false;
        }
        entryCount++;
        declaredTotal += file.originalSize;
        if (entryCount > limits.maxEntries) bombReason = `more than ${limits.maxEntries} entries`;
        else if (file.originalSize > limits.maxEntryUncompressedBytes) bombReason = `entry ${file.name} too large`;
        else if (declaredTotal > limits.maxTotalUncompressedBytes) bombReason = 'total uncompressed size too large';
        else if (
          file.originalSize > limits.ratioCheckMinBytes &&
          file.originalSize / Math.max(file.size, 1) > limits.maxCompressionRatio
        )
          bombReason = `entry ${file.name} exceeds compression ratio limit`;
        // fflate inflates into a fixed buffer of the declared size, so lying headers cannot over-allocate.
        return bombReason === null;
      },
    });
  } catch (e) {
    if (e instanceof EpubImportError) throw e;
    throw new EpubImportError('INVALID_ZIP', `Corrupt ZIP archive: ${(e as Error).message}`);
  }
  if (traversalError) throw traversalError;
  if (bombReason) throw new EpubImportError('ZIP_BOMB_DETECTED', `Decompression limit exceeded: ${bombReason}.`);

  const entries: ArchiveEntries = new Map();
  for (const [name, data] of Object.entries(raw)) {
    const path = normalizeArchivePath(name);
    if (!entries.has(path)) entries.set(path, data);
  }
  return entries;
}

export const FONT_OBFUSCATION_IDPF = 'http://www.idpf.org/2008/embedding';
export const FONT_OBFUSCATION_ADOBE = 'http://ns.adobe.com/pdf/enc#RC';

export interface ObfuscatedFont {
  path: string;
  algorithm: typeof FONT_OBFUSCATION_IDPF | typeof FONT_OBFUSCATION_ADOBE;
}

/**
 * Inspects META-INF for DRM. Standard font obfuscation is allowed; any other
 * encryption algorithm, Adobe rights.xml or Readium LCP licence is rejected.
 */
export function inspectEncryption(entries: ArchiveEntries): ObfuscatedFont[] {
  if (entries.has('META-INF/rights.xml')) {
    throw new EpubImportError('DRM_PROTECTED', 'Adobe ADEPT rights.xml present.');
  }
  if (entries.has('META-INF/license.lcpl')) {
    throw new EpubImportError('DRM_PROTECTED', 'Readium LCP licence present.');
  }
  const encBytes = entries.get('META-INF/encryption.xml');
  if (!encBytes) return [];
  const doc = parseXml(decodeUtf8(encBytes));
  const fonts: ObfuscatedFont[] = [];
  for (const encData of descendantsByLocalName(doc, 'encrypteddata')) {
    const method = firstChildByLocalName(encData, 'encryptionmethod');
    const algorithm = method?.getAttribute('Algorithm') ?? '';
    const cipherData = firstChildByLocalName(encData, 'cipherdata');
    const ref = cipherData ? childrenByLocalName(cipherData, 'cipherreference')[0] : undefined;
    const uri = ref?.getAttribute('URI') ?? '';
    if (algorithm !== FONT_OBFUSCATION_IDPF && algorithm !== FONT_OBFUSCATION_ADOBE) {
      throw new EpubImportError('DRM_PROTECTED', `Unsupported encryption algorithm: ${algorithm || 'unknown'}.`);
    }
    if (!uri) continue;
    let path: string;
    try {
      path = normalizeArchivePath(decodeURIComponent(uri));
    } catch {
      continue;
    }
    fonts.push({ path, algorithm });
  }
  return fonts;
}

/** Reverses IDPF (SHA-1 key, 1040 bytes) or Adobe (UUID key, 1024 bytes) font obfuscation. */
export async function deobfuscateFont(
  data: Uint8Array,
  algorithm: ObfuscatedFont['algorithm'],
  uniqueIdentifier: string,
): Promise<Uint8Array> {
  let key: Uint8Array;
  let length: number;
  if (algorithm === FONT_OBFUSCATION_IDPF) {
    const cleaned = uniqueIdentifier.replace(/[\u0020\u0009\u000d\u000a]/g, '');
    key = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(cleaned)));
    length = 1040;
  } else {
    const hex = uniqueIdentifier.replace(/^urn:uuid:/i, '').replace(/[^0-9a-f]/gi, '');
    if (hex.length < 32) return data;
    key = new Uint8Array(16);
    for (let i = 0; i < 16; i++) key[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    length = 1024;
  }
  const out = new Uint8Array(data);
  const n = Math.min(length, out.length);
  for (let i = 0; i < n; i++) out[i] ^= key[i % key.length];
  return out;
}
