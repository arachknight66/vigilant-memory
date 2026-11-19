import { EpubImportError } from './errors';
import { dirname, normalizeArchivePath, resolveArchiveHref } from './paths';
import type { SpineItem, TocItem } from '../types/domain';
import {
  childrenByLocalName,
  decodeUtf8,
  descendantsByLocalName,
  elementChildren,
  firstChildByLocalName,
  getAttrLocal,
  localNameOf,
  parseXml,
  textOf,
} from './xml';
import type { ArchiveEntries } from './unpacker';

export interface RawOpfMetadata {
  title: string;
  author: string;
  language: string;
  opfIdentifier: string | null;
  publisher: string | null;
  description: string | null;
  publishedDate: string | null;
  series: string | null;
  seriesIndex: number | null;
  uniqueIdentifier: string;
}

export interface ManifestItem {
  id: string;
  href: string; // Archive-root relative POSIX path
  mediaType: string;
  properties: string[];
  fallback?: string;
}

export interface EpubPackage {
  opfPath: string;
  metadata: RawOpfMetadata;
  spine: SpineItem[];
  toc: TocItem[];
  coverPath: string | null;
  navPath: string | null;
  ncxPath: string | null;
}

/**
 * Locates the rootfile (.opf) path from META-INF/container.xml.
 */
export function getOpfPath(entries: ArchiveEntries): string {
  const containerBytes = entries.get('META-INF/container.xml');
  if (!containerBytes) {
    throw new EpubImportError('MISSING_OPF', 'Archive missing META-INF/container.xml.');
  }

  const doc = parseXml(decodeUtf8(containerBytes));
  const rootfiles = descendantsByLocalName(doc, 'rootfile');
  for (const rf of rootfiles) {
    const fullPath = rf.getAttribute('full-path');
    const mediaType = rf.getAttribute('media-type');
    if (fullPath && (!mediaType || mediaType === 'application/oebps-package+xml')) {
      return normalizeArchivePath(fullPath);
    }
  }

  if (rootfiles.length > 0 && rootfiles[0].getAttribute('full-path')) {
    return normalizeArchivePath(rootfiles[0].getAttribute('full-path')!);
  }

  throw new EpubImportError('MISSING_OPF', 'container.xml contains no rootfile entry.');
}

/**
 * Parses the OPF package document.
 */
export function parseOpf(entries: ArchiveEntries, opfPath: string): EpubPackage {
  const opfBytes = entries.get(opfPath);
  if (!opfBytes) {
    throw new EpubImportError('MISSING_OPF', `Package document not found at: ${opfPath}`);
  }

  const doc = parseXml(decodeUtf8(opfBytes));
  const packageEl = doc.documentElement;
  if (!packageEl || localNameOf(packageEl) !== 'package') {
    throw new EpubImportError('MISSING_OPF', 'Root element is not <package>.');
  }

  const opfDir = dirname(opfPath);
  const metadataEl = firstChildByLocalName(packageEl, 'metadata');
  const manifestEl = firstChildByLocalName(packageEl, 'manifest');
  const spineEl = firstChildByLocalName(packageEl, 'spine');

  if (!manifestEl || !spineEl) {
    throw new EpubImportError('MISSING_OPF', 'OPF missing required <manifest> or <spine> elements.');
  }

  // 1. Check for Fixed-Layout layout rejection (ADR-002)
  checkForFixedLayout(metadataEl);

  // 2. Extract Metadata
  const uniqueIdentifierId = packageEl.getAttribute('unique-identifier') ?? '';
  const metadata = parseMetadata(metadataEl, uniqueIdentifierId);

  // 3. Extract Manifest
  const { manifestById, navItem, ncxItem, coverItem } = parseManifest(manifestEl, opfDir);

  // 4. Extract Spine
  const spine = parseSpine(spineEl, manifestById);
  if (spine.length === 0) {
    throw new EpubImportError('EMPTY_SPINE', 'OPF spine has no readable spine items.');
  }

  // Also check if any item in the spine has fixed-layout override properties
  for (const item of spine) {
    const mItem = manifestById.get(item.idref);
    if (mItem?.properties.includes('rendition:layout-pre-paginated')) {
      throw new EpubImportError('FIXED_LAYOUT_UNSUPPORTED', 'Spine item has pre-paginated rendition layout.');
    }
  }

  // Cover image fallback (EPUB 2 meta name="cover")
  let coverPath = coverItem ? coverItem.href : null;
  if (!coverPath && metadataEl) {
    const metaCoverId = findCoverMetaId(metadataEl);
    if (metaCoverId && manifestById.has(metaCoverId)) {
      coverPath = manifestById.get(metaCoverId)!.href;
    }
  }

  // 5. Parse TOC (EPUB 3 Nav document preferred, EPUB 2 NCX fallback)
  const navPath = navItem ? navItem.href : null;
  const ncxPath = ncxItem ? ncxItem.href : findSpineNcxPath(spineEl, manifestById);

  let toc: TocItem[] = [];
  if (navPath && entries.has(navPath)) {
    try {
      toc = parseNavDocument(entries.get(navPath)!, navPath, spine);
    } catch {
      toc = [];
    }
  }

  if (toc.length === 0 && ncxPath && entries.has(ncxPath)) {
    try {
      toc = parseNcxDocument(entries.get(ncxPath)!, ncxPath, spine);
    } catch {
      toc = [];
    }
  }

  // Fallback: If no TOC items extracted, create flat list from spine items
  if (toc.length === 0) {
    toc = spine.map((s, idx) => ({
      id: `spine-${idx}`,
      label: `Section ${idx + 1}`,
      href: s.href,
      spineIndex: idx,
      fragment: null,
      children: [],
    }));
  }

  return {
    opfPath,
    metadata,
    spine,
    toc,
    coverPath,
    navPath,
    ncxPath,
  };
}

function checkForFixedLayout(metadataEl: Element | null): void {
  if (!metadataEl) return;
  const metas = descendantsByLocalName(metadataEl, 'meta');
  for (const m of metas) {
    const property = m.getAttribute('property')?.toLowerCase() ?? '';
    const name = m.getAttribute('name')?.toLowerCase() ?? '';
    const val = textOf(m).toLowerCase() || m.getAttribute('content')?.toLowerCase() || '';

    if (
      (property === 'rendition:layout' && val === 'pre-paginated') ||
      (name === 'fixed-layout' && val === 'true') ||
      (property === 'fixed-layout' && val === 'true')
    ) {
      throw new EpubImportError('FIXED_LAYOUT_UNSUPPORTED', 'Fixed-layout EPUBs are not supported.');
    }
  }
}

function parseMetadata(metadataEl: Element | null, uniqueIdAttr: string): RawOpfMetadata {
  if (!metadataEl) {
    return {
      title: 'Untitled',
      author: 'Unknown Author',
      language: 'en',
      opfIdentifier: null,
      publisher: null,
      description: null,
      publishedDate: null,
      series: null,
      seriesIndex: null,
      uniqueIdentifier: '',
    };
  }

  let title = '';
  let author = '';
  let language = 'en';
  let publisher: string | null = null;
  let description: string | null = null;
  let publishedDate: string | null = null;
  let opfIdentifier: string | null = null;
  let uniqueIdentifier = '';
  let series: string | null = null;
  let seriesIndex: number | null = null;

  for (const child of elementChildren(metadataEl)) {
    const ln = localNameOf(child);
    if (ln === 'title' && !title) {
      title = textOf(child);
    } else if (ln === 'creator' && !author) {
      author = textOf(child);
    } else if (ln === 'language') {
      language = textOf(child) || 'en';
    } else if (ln === 'publisher' && !publisher) {
      publisher = textOf(child) || null;
    } else if (ln === 'description' && !description) {
      description = textOf(child) || null;
    } else if (ln === 'date' && !publishedDate) {
      publishedDate = textOf(child) || null;
    } else if (ln === 'identifier') {
      const idVal = textOf(child);
      if (child.getAttribute('id') === uniqueIdAttr || !uniqueIdentifier) {
        uniqueIdentifier = idVal;
      }
      if (!opfIdentifier) {
        opfIdentifier = idVal;
      }
    } else if (ln === 'meta') {
      const name = child.getAttribute('name')?.toLowerCase() ?? '';
      const property = child.getAttribute('property')?.toLowerCase() ?? '';
      const content = child.getAttribute('content') ?? textOf(child);

      if (name === 'calibre:series' || property === 'belongs-to-collection') {
        series = series || content;
      } else if (name === 'calibre:series_index' || property === 'group-position') {
        const parsed = parseFloat(content);
        if (!isNaN(parsed)) seriesIndex = parsed;
      }
    }
  }

  return {
    title: title || 'Untitled',
    author: author || 'Unknown Author',
    language: language || 'en',
    opfIdentifier: opfIdentifier || null,
    publisher,
    description,
    publishedDate,
    series,
    seriesIndex,
    uniqueIdentifier: uniqueIdentifier || opfIdentifier || '',
  };
}

function parseManifest(
  manifestEl: Element,
  opfDir: string,
): {
  manifestById: Map<string, ManifestItem>;
  navItem: ManifestItem | null;
  ncxItem: ManifestItem | null;
  coverItem: ManifestItem | null;
} {
  const manifestById = new Map<string, ManifestItem>();
  let navItem: ManifestItem | null = null;
  let ncxItem: ManifestItem | null = null;
  let coverItem: ManifestItem | null = null;

  for (const item of childrenByLocalName(manifestEl, 'item')) {
    const id = item.getAttribute('id');
    const rawHref = item.getAttribute('href');
    const mediaType = item.getAttribute('media-type') || 'application/octet-stream';
    const propStr = item.getAttribute('properties') || '';
    const properties = propStr.split(/\s+/).filter(Boolean);

    if (!id || !rawHref) continue;

    const resolved = resolveArchiveHref(opfDir ? `${opfDir}/dummy.opf` : 'dummy.opf', rawHref);
    if (!resolved) continue;

    const manifestItem: ManifestItem = {
      id,
      href: resolved.path,
      mediaType,
      properties,
    };

    manifestById.set(id, manifestItem);

    if (properties.includes('nav')) {
      navItem = manifestItem;
    }
    if (mediaType === 'application/x-dtbncx+xml') {
      ncxItem = manifestItem;
    }
    if (properties.includes('cover-image') || id.toLowerCase() === 'cover-image') {
      coverItem = manifestItem;
    }
  }

  return { manifestById, navItem, ncxItem, coverItem };
}

function parseSpine(spineEl: Element, manifestById: Map<string, ManifestItem>): SpineItem[] {
  const spine: SpineItem[] = [];
  const itemrefs = childrenByLocalName(spineEl, 'itemref');

  let index = 0;
  for (const ref of itemrefs) {
    const idref = ref.getAttribute('idref');
    const linearAttr = ref.getAttribute('linear');
    const linear = linearAttr === null || linearAttr.toLowerCase() !== 'no';

    if (!idref) continue;
    const mItem = manifestById.get(idref);
    if (!mItem) continue;

    spine.push({
      index: index++,
      idref,
      href: mItem.href,
      mediaType: mItem.mediaType,
      linear,
    });
  }

  return spine;
}

function findCoverMetaId(metadataEl: Element): string | null {
  for (const meta of descendantsByLocalName(metadataEl, 'meta')) {
    if (meta.getAttribute('name')?.toLowerCase() === 'cover') {
      return meta.getAttribute('content');
    }
  }
  return null;
}

function findSpineNcxPath(spineEl: Element, manifestById: Map<string, ManifestItem>): string | null {
  const tocId = spineEl.getAttribute('toc');
  if (tocId && manifestById.has(tocId)) {
    return manifestById.get(tocId)!.href;
  }
  return null;
}

/**
 * Parses EPUB 3 Navigation Document (nav.xhtml).
 */
export function parseNavDocument(navBytes: Uint8Array, navPath: string, spine: SpineItem[]): TocItem[] {
  const doc = parseXml(decodeUtf8(navBytes));
  const navs = descendantsByLocalName(doc, 'nav');

  let tocNav: Element | null = null;
  for (const nav of navs) {
    const epubType = getAttrLocal(nav, 'type') || '';
    if (epubType.split(/\s+/).includes('toc')) {
      tocNav = nav;
      break;
    }
  }
  if (!tocNav && navs.length > 0) {
    tocNav = navs[0];
  }
  if (!tocNav) return [];

  const ol = firstChildByLocalName(tocNav, 'ol');
  if (!ol) return [];

  return parseNavOl(ol, navPath, spine);
}

function parseNavOl(ol: Element, navPath: string, spine: SpineItem[]): TocItem[] {
  const items: TocItem[] = [];
  for (const li of childrenByLocalName(ol, 'li')) {
    let label = '';
    let href = '';
    let fragment: string | null = null;
    let spineIndex = -1;

    const a = firstChildByLocalName(li, 'a');
    const span = firstChildByLocalName(li, 'span');

    if (a) {
      label = textOf(a);
      const rawHref = a.getAttribute('href') || '';
      const resolved = resolveArchiveHref(navPath, rawHref);
      if (resolved) {
        href = resolved.path;
        fragment = resolved.fragment;
        spineIndex = spine.findIndex((s) => s.href === resolved.path);
      }
    } else if (span) {
      label = textOf(span);
    }

    let children: TocItem[] = [];
    const childOl = firstChildByLocalName(li, 'ol');
    if (childOl) {
      children = parseNavOl(childOl, navPath, spine);
    }

    if (label || href || children.length > 0) {
      items.push({
        id: `nav-${items.length}-${label.slice(0, 16)}`,
        label: label || 'Untitled',
        href,
        spineIndex,
        fragment,
        children,
      });
    }
  }
  return items;
}

/**
 * Parses EPUB 2 NCX Document (toc.ncx).
 */
export function parseNcxDocument(ncxBytes: Uint8Array, ncxPath: string, spine: SpineItem[]): TocItem[] {
  const doc = parseXml(decodeUtf8(ncxBytes));
  const navMap = firstChildByLocalName(doc.documentElement, 'navmap') || descendantsByLocalName(doc, 'navmap')[0];
  if (!navMap) return [];

  return parseNavPoints(navMap, ncxPath, spine);
}

function parseNavPoints(parent: Element, ncxPath: string, spine: SpineItem[]): TocItem[] {
  const items: TocItem[] = [];
  for (const np of childrenByLocalName(parent, 'navpoint')) {
    const id = np.getAttribute('id') || `ncx-${items.length}`;
    const navLabel = firstChildByLocalName(np, 'navlabel');
    const textEl = navLabel ? firstChildByLocalName(navLabel, 'text') : null;
    const label = textOf(textEl);

    const content = firstChildByLocalName(np, 'content');
    const rawSrc = content?.getAttribute('src') || '';
    let href = '';
    let fragment: string | null = null;
    let spineIndex = -1;

    if (rawSrc) {
      const resolved = resolveArchiveHref(ncxPath, rawSrc);
      if (resolved) {
        href = resolved.path;
        fragment = resolved.fragment;
        spineIndex = spine.findIndex((s) => s.href === resolved.path);
      }
    }

    const children = parseNavPoints(np, ncxPath, spine);

    items.push({
      id,
      label: label || 'Untitled',
      href,
      spineIndex,
      fragment,
      children,
    });
  }
  return items;
}
