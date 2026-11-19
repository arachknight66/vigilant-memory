/**
 * Deterministic content-addressed book identity (ADR-006).
 * bookId = UUIDv5(namespace, sha256Hex(rawEpubBytes)).
 */

/** Project-fixed namespace UUID (docs/DECISIONS.md ADR-006). Frozen forever: changing it forks every bookId. */
export const EPUB_UUID_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function uuidToBytes(uuid: string): Uint8Array {
  const hex = uuid.replace(/-/g, '');
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function sha256Hex(data: BufferSource): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
}

export async function uuidV5(name: string, namespace: string = EPUB_UUID_NAMESPACE): Promise<string> {
  const ns = uuidToBytes(namespace);
  const nameBytes = new TextEncoder().encode(name);
  const combined = new Uint8Array(ns.length + nameBytes.length);
  combined.set(ns, 0);
  combined.set(nameBytes, ns.length);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', combined));
  const b = hash.slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = bytesToHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export async function computeFileHashAndBookId(buffer: ArrayBuffer | Uint8Array): Promise<{ fileHash: string; bookId: string }> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const fileHash = await sha256Hex(bytes as BufferSource);
  const bookId = await uuidV5(fileHash);
  return { fileHash, bookId };
}
