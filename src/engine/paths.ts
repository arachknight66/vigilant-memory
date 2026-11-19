import { EpubImportError } from './errors';

/**
 * Normalises a ZIP entry name into a canonical root-relative POSIX path.
 * Rejects control characters and any path that escapes the archive root (Zip-Slip).
 */
export function normalizeArchivePath(rawName: string): string {
  if (/[\u0000-\u001f]/.test(rawName)) {
    throw new EpubImportError('PATH_TRAVERSAL', `Archive entry contains control characters: ${JSON.stringify(rawName)}`);
  }
  const resolved = resolveSegments([], rawName.replace(/\\/g, '/'));
  if (resolved === null) {
    throw new EpubImportError('PATH_TRAVERSAL', `Archive entry escapes the archive root: ${rawName}`);
  }
  return resolved;
}

/** Directory part of a root-relative path ('' for root files). */
export function dirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

/**
 * Resolves a relative reference (as it appears inside a document) against the
 * referencing document's root-relative path. Returns null when the reference
 * is absolute/external or escapes the archive root. Query strings are dropped,
 * fragments are returned separately.
 */
export function resolveArchiveHref(
  basePath: string,
  href: string,
): { path: string; fragment: string | null } | null {
  const trimmed = href.trim();
  if (trimmed === '' || isExternalOrSchemeUrl(trimmed) || trimmed.startsWith('/')) return null;
  const hashIdx = trimmed.indexOf('#');
  const fragment = hashIdx === -1 ? null : safeDecode(trimmed.slice(hashIdx + 1));
  let pathPart = hashIdx === -1 ? trimmed : trimmed.slice(0, hashIdx);
  const qIdx = pathPart.indexOf('?');
  if (qIdx !== -1) pathPart = pathPart.slice(0, qIdx);
  if (pathPart === '') return { path: basePath, fragment };
  const baseSegments = dirname(basePath).split('/').filter(Boolean);
  const resolved = resolveSegments(baseSegments, safeDecode(pathPart));
  if (resolved === null) return null;
  return { path: resolved, fragment };
}

export function isExternalOrSchemeUrl(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//');
}

function resolveSegments(base: string[], rel: string): string | null {
  const out = [...base];
  for (const seg of rel.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (out.length === 0) return null;
      out.pop();
      continue;
    }
    out.push(seg);
  }
  return out.join('/');
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Builds a relative href from one root-relative document path to another. */
export function relativeHref(fromPath: string, toPath: string): string {
  const from = dirname(fromPath).split('/').filter(Boolean);
  const to = toPath.split('/');
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const ups = from.length - i;
  return [...Array(ups).fill('..'), ...to.slice(i)].map(encodePathSegment).join('/');
}

export function encodePathSegment(seg: string): string {
  return seg === '..' ? seg : encodeURIComponent(seg);
}

export function encodeArchivePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

export function guessMediaType(path: string): string {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  return (
    {
      xhtml: 'application/xhtml+xml',
      html: 'application/xhtml+xml',
      htm: 'application/xhtml+xml',
      css: 'text/css',
      svg: 'image/svg+xml',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      ttf: 'font/ttf',
      otf: 'font/otf',
      woff: 'font/woff',
      woff2: 'font/woff2',
      ncx: 'application/x-dtbncx+xml',
      opf: 'application/oebps-package+xml',
      xml: 'application/xml',
      txt: 'text/plain',
    } as Record<string, string>
  )[ext] ?? 'application/octet-stream';
}
