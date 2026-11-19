import { CHARS_PER_LOCATION, type BookSearchChunkRecord, type SearchBlock, type SpineItem, type SpineLocationEntry } from '../types/domain';
import { descendantsByLocalName, ELEMENT_NODE, localNameOf, TEXT_NODE } from './xml';

export const BLOCK_ELEMENT_TAGS = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'li',
  'blockquote',
  'pre',
  'td',
  'th',
  'figcaption',
  'dt',
  'dd',
]);

export interface SpineIndexResult {
  locationEntry: SpineLocationEntry;
  searchChunk: BookSearchChunkRecord;
  charLength: number;
}

/**
 * Indexes a single spine chapter DOM:
 * 1. Computes chapter text length and Global Location mapping.
 * 2. Extracts block search chunks with character offset ranges in body.textContent.
 */
export function indexSpineChapter(
  doc: Document,
  spineItem: SpineItem,
  cumulativeStartChar: number,
  bookId: string,
  chapterTitle: string = '',
): SpineIndexResult {
  const body = descendantsByLocalName(doc, 'body')[0];
  const fullText = body ? (body.textContent ?? '') : '';
  const charLength = fullText.length;

  // 1. Compute Global Location boundaries (ADR-005)
  const startLocation = Math.floor(cumulativeStartChar / CHARS_PER_LOCATION) + 1;
  const endChar = cumulativeStartChar + Math.max(0, charLength - 1);
  const endLocation = Math.max(startLocation, Math.floor(endChar / CHARS_PER_LOCATION) + 1);

  const locationEntry: SpineLocationEntry = {
    spineIndex: spineItem.index,
    idref: spineItem.idref,
    href: spineItem.href,
    charLength,
    cumulativeStartChar,
    startLocation,
    endLocation,
  };

  // 2. Extract block search chunks (ADR-009)
  const blocks = extractSearchBlocks(body);

  const searchChunk: BookSearchChunkRecord = {
    bookId,
    spineIndex: spineItem.index,
    chapterTitle,
    blocks,
  };

  return {
    locationEntry,
    searchChunk,
    charLength,
  };
}

/**
 * Extracts searchable text blocks and calculates their character offset range
 * relative to body.textContent.
 */
export function extractSearchBlocks(body: Element | null): SearchBlock[] {
  if (!body) return [];

  // Map each text node to its character range in body.textContent
  const textNodeRanges = new Map<Node, { start: number; end: number }>();
  let currentOffset = 0;

  const mapTextNodes = (node: Node) => {
    for (let i = 0; i < node.childNodes.length; i++) {
      const child = node.childNodes[i];
      if (child.nodeType === TEXT_NODE) {
        const len = child.nodeValue?.length ?? 0;
        textNodeRanges.set(child, {
          start: currentOffset,
          end: currentOffset + len,
        });
        currentOffset += len;
      } else if (child.nodeType === ELEMENT_NODE) {
        mapTextNodes(child);
      }
    }
  };

  mapTextNodes(body);

  // Identify block elements
  const allElements = descendantsByLocalName(body, '*');
  const candidateBlocks: Element[] = [];

  for (const el of allElements) {
    const tag = localNameOf(el);
    if (BLOCK_ELEMENT_TAGS.has(tag)) {
      candidateBlocks.push(el);
    }
  }

  // Filter out containers if they only wrap child block elements
  // e.g. <blockquote><p>text</p></blockquote> -> prefer the <p>
  const leafBlocks = candidateBlocks.filter((block) => {
    const childBlocks = descendantsByLocalName(block, '*').filter((child) =>
      BLOCK_ELEMENT_TAGS.has(localNameOf(child)),
    );
    return childBlocks.length === 0;
  });

  const targetBlocks = leafBlocks.length > 0 ? leafBlocks : candidateBlocks;
  const blocks: SearchBlock[] = [];
  let blockIndex = 0;

  for (const el of targetBlocks) {
    // Find all descendant text nodes of this element
    let startCharOffset = -1;
    let endCharOffset = -1;

    const findRange = (node: Node) => {
      for (let i = 0; i < node.childNodes.length; i++) {
        const child = node.childNodes[i];
        if (child.nodeType === TEXT_NODE) {
          const r = textNodeRanges.get(child);
          if (r) {
            if (startCharOffset === -1 || r.start < startCharOffset) {
              startCharOffset = r.start;
            }
            if (r.end > endCharOffset) {
              endCharOffset = r.end;
            }
          }
        } else if (child.nodeType === ELEMENT_NODE) {
          findRange(child);
        }
      }
    };

    findRange(el);

    if (startCharOffset !== -1 && endCharOffset > startCharOffset) {
      const rawBlockText = fullTextSlice(body.textContent ?? '', startCharOffset, endCharOffset);
      const cleaned = cleanWhitespace(rawBlockText);
      if (cleaned.length > 0) {
        blocks.push({
          blockIndex: blockIndex++,
          startCharOffset,
          endCharOffset,
          text: cleaned,
        });
      }
    }
  }

  // Fallback: If no recognized block elements had text but body has text
  if (blocks.length === 0 && (body.textContent ?? '').trim().length > 0) {
    const raw = body.textContent ?? '';
    blocks.push({
      blockIndex: 0,
      startCharOffset: 0,
      endCharOffset: raw.length,
      text: cleanWhitespace(raw),
    });
  }

  return blocks;
}

function fullTextSlice(full: string, start: number, end: number): string {
  return full.slice(start, end);
}

function cleanWhitespace(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Calculates a global location index from a character offset within a spine item.
 */
export function offsetToGlobalLocation(
  spineIndex: number,
  charOffset: number,
  locationMap: SpineLocationEntry[],
): { globalLocation: number; progressPercentage: number } {
  const entry = locationMap.find((e) => e.spineIndex === spineIndex);
  if (!entry) {
    return { globalLocation: 1, progressPercentage: 0 };
  }

  const globalChar = entry.cumulativeStartChar + Math.min(Math.max(0, charOffset), entry.charLength);
  const globalLocation = Math.floor(globalChar / CHARS_PER_LOCATION) + 1;

  const totalChars = locationMap.reduce((acc, e) => acc + e.charLength, 0);
  const progressPercentage =
    totalChars > 0 ? Math.min(100, Math.round((globalChar / totalChars) * 10000) / 100) : 0;

  return { globalLocation, progressPercentage };
}
