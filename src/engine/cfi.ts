import type { TextAnchor, TextQuoteSelector } from '../types/domain';

export function escapeCfiAssertion(val: string): string {
  return val.replace(/[[\]^,();]/g, (ch) => `^${ch}`);
}

export function unescapeCfiAssertion(val: string): string {
  return val.replace(/\^([[\]^,();])/g, '$1');
}

/**
 * Converts a DOM Range into a canonical TextAnchor (ADR-004).
 */
export function rangeToTextAnchor(
  doc: Document,
  range: Range,
  spineIndex: number,
  spineIdref: string,
): TextAnchor {
  const spineStep = `/6/${2 * (spineIndex + 1)}[${escapeCfiAssertion(spineIdref)}]!`;
  const startPath = nodeOffsetToCfiPath(doc.documentElement, range.startContainer, range.startOffset);
  const endPath = range.collapsed
    ? startPath
    : nodeOffsetToCfiPath(doc.documentElement, range.endContainer, range.endOffset);

  const cfi = range.collapsed
    ? `epubcfi(${spineStep}${startPath})`
    : formatRangeCfi(spineStep, startPath, endPath);

  const body = doc.body;
  const { startCharOffset, endCharOffset, fullText } = computeCharOffsets(body, range);
  const isCollapsed = range.collapsed || startCharOffset === endCharOffset;

  const exact = isCollapsed
    ? fullText.slice(startCharOffset, startCharOffset + 96)
    : fullText.slice(startCharOffset, endCharOffset).slice(0, 512);

  const prefix = fullText.slice(Math.max(0, startCharOffset - 32), startCharOffset);
  const suffix = fullText.slice(
    isCollapsed ? startCharOffset + exact.length : endCharOffset,
    (isCollapsed ? startCharOffset + exact.length : endCharOffset) + 32,
  );

  return {
    cfi,
    spineIndex,
    startCharOffset,
    endCharOffset,
    quote: { exact, prefix, suffix },
  };
}

/**
 * 3-Tier Resolution Cascade:
 * Tier 1: Canonical EPUB CFI
 * Tier 2: Character offsets relative to body.textContent
 * Tier 3: TextQuote prefix/suffix/exact fuzzy match
 */
export function textAnchorToRange(doc: Document, anchor: TextAnchor): Range | null {
  const isRangeAnchor = anchor.endCharOffset > anchor.startCharOffset;

  // Tier 1: Canonical EPUB CFI resolution
  const cfiRange = tryResolveCfiToRange(doc, anchor.cfi);
  if (cfiRange) {
    if (!isRangeAnchor || matchesQuote(cfiRange.toString(), anchor.quote.exact)) {
      return cfiRange;
    }
  }

  // Tier 2: Character offsets in canonical body.textContent
  const offsetRange = tryResolveCharOffsetsToRange(
    doc.body,
    anchor.startCharOffset,
    anchor.endCharOffset,
  );
  if (offsetRange) {
    if (!isRangeAnchor || matchesQuote(offsetRange.toString(), anchor.quote.exact)) {
      return offsetRange;
    }
  }

  // Tier 3: TextQuote prefix + exact + suffix search
  const fullText = doc.body?.textContent ?? '';
  const matchedSpan = findBestQuoteMatch(fullText, anchor.quote, anchor.startCharOffset);
  if (matchedSpan) {
    return tryResolveCharOffsetsToRange(doc.body, matchedSpan.start, matchedSpan.end);
  }

  return cfiRange ?? offsetRange;
}

function matchesQuote(actual: string, expected: string): boolean {
  if (!expected) return true;
  const normActual = normalizeWs(actual);
  const normExpected = normalizeWs(expected);
  return (
    normActual.startsWith(normExpected.slice(0, 48)) ||
    normExpected.startsWith(normActual.slice(0, 48))
  );
}

function normalizeWs(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function nodeOffsetToCfiPath(root: Element, targetNode: Node, offset: number): string {
  const steps: string[] = [];
  let curr: Node | null = targetNode;

  if (curr.nodeType === Node.TEXT_NODE) {
    const parent = curr.parentNode!;
    let textPosition = 1;
    for (let i = 0; i < parent.childNodes.length; i++) {
      const sibling = parent.childNodes[i];
      if (sibling === curr) break;
      if (sibling.nodeType === Node.ELEMENT_NODE) {
        textPosition += 2;
      }
    }
    steps.unshift(`/${textPosition}:${offset}`);
    curr = parent;
  } else if (curr.nodeType === Node.ELEMENT_NODE && offset > 0) {
    // Point anchor pointing at child index
    steps.unshift(`/${2 * offset}`);
  }

  while (curr && curr !== root && curr.parentElement) {
    const parentNode: HTMLElement = curr.parentElement;
    const elementIndex = Array.from(parentNode.children).indexOf(curr as Element);
    const idAttr = (curr as Element).id ? `[${escapeCfiAssertion((curr as Element).id)}]` : '';
    steps.unshift(`/${2 * (elementIndex + 1)}${idAttr}`);
    curr = parentNode;
  }

  return steps.join('');
}

function formatRangeCfi(spineStep: string, startPath: string, endPath: string): string {
  // Find common parent path
  const startParts = startPath.split('/').filter(Boolean);
  const endParts = endPath.split('/').filter(Boolean);

  let commonLen = 0;
  while (
    commonLen < startParts.length &&
    commonLen < endParts.length &&
    startParts[commonLen] === endParts[commonLen]
  ) {
    commonLen++;
  }

  const commonPath = commonLen > 0 ? `/${startParts.slice(0, commonLen).join('/')}` : '';
  const startRel = `/${startParts.slice(commonLen).join('/')}`;
  const endRel = `/${endParts.slice(commonLen).join('/')}`;

  return `epubcfi(${spineStep}${commonPath},${startRel},${endRel})`;
}

export function tryResolveCfiToRange(doc: Document, cfi: string): Range | null {
  try {
    const clean = cfi.replace(/^epubcfi\(|\)$/g, '');
    const exclamationIdx = clean.indexOf('!');
    if (exclamationIdx === -1) return null;

    const pathPart = clean.slice(exclamationIdx + 1);

    // Range CFI: /parent,start,end
    if (pathPart.includes(',')) {
      const comma1 = pathPart.indexOf(',');
      const comma2 = pathPart.indexOf(',', comma1 + 1);
      if (comma2 === -1) return null;

      const parentPath = pathPart.slice(0, comma1);
      const startRel = pathPart.slice(comma1 + 1, comma2);
      const endRel = pathPart.slice(comma2 + 1);

      const startLoc = resolveCfiSteps(doc.documentElement, `${parentPath}${startRel}`);
      const endLoc = resolveCfiSteps(doc.documentElement, `${parentPath}${endRel}`);

      if (!startLoc || !endLoc) return null;

      const range = doc.createRange();
      range.setStart(startLoc.node, startLoc.offset);
      range.setEnd(endLoc.node, endLoc.offset);
      return range;
    }

    // Point CFI
    const point = resolveCfiSteps(doc.documentElement, pathPart);
    if (!point) return null;

    const range = doc.createRange();
    range.setStart(point.node, point.offset);
    range.setEnd(point.node, point.offset);
    return range;
  } catch {
    return null;
  }
}

interface CfiLocation {
  node: Node;
  offset: number;
}

function resolveCfiSteps(root: Element, path: string): CfiLocation | null {
  const steps = path.split('/').filter(Boolean);
  let curr: Node = root;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const colonIdx = step.indexOf(':');

    if (colonIdx !== -1) {
      // Terminal text node step /odd:offset
      const numPart = parseInt(step.slice(0, colonIdx), 10);
      const offset = parseInt(step.slice(colonIdx + 1), 10) || 0;

      // Find the corresponding text node among childNodes
      let elementCount = 0;
      let targetTextNode: Node | null = null;

      for (let k = 0; k < curr.childNodes.length; k++) {
        const child = curr.childNodes[k];
        if (child.nodeType === Node.ELEMENT_NODE) {
          elementCount += 2;
        } else if (child.nodeType === Node.TEXT_NODE) {
          const currentTextPos = elementCount + 1;
          if (currentTextPos === numPart) {
            targetTextNode = child;
            break;
          }
        }
      }

      if (!targetTextNode) {
        // Fallback: pick first available text node
        targetTextNode = Array.from(curr.childNodes).find(
          (c) => c.nodeType === Node.TEXT_NODE,
        ) ?? curr;
      }

      const clampedOffset = Math.min(
        offset,
        targetTextNode.nodeType === Node.TEXT_NODE
          ? (targetTextNode.nodeValue?.length ?? 0)
          : targetTextNode.childNodes.length,
      );
      return { node: targetTextNode, offset: clampedOffset };
    }

    // Element step /even[id]
    const bracketIdx = step.indexOf('[');
    const num = parseInt(bracketIdx === -1 ? step : step.slice(0, bracketIdx), 10);
    const elementIndex = Math.floor(num / 2) - 1;

    const el = curr as Element;
    if (elementIndex < 0 || elementIndex >= el.children.length) {
      return null;
    }
    curr = el.children[elementIndex];
  }

  return { node: curr, offset: 0 };
}

function computeCharOffsets(
  body: HTMLElement,
  range: Range,
): { startCharOffset: number; endCharOffset: number; fullText: string } {
  let startCharOffset = 0;
  let endCharOffset = 0;
  let currentOffset = 0;
  let fullText = '';

  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  let textNode = walker.nextNode();

  while (textNode) {
    const len = textNode.nodeValue?.length ?? 0;
    fullText += textNode.nodeValue ?? '';

    if (textNode === range.startContainer) {
      startCharOffset = currentOffset + range.startOffset;
    }
    if (textNode === range.endContainer) {
      endCharOffset = currentOffset + range.endOffset;
    }

    currentOffset += len;
    textNode = walker.nextNode();
  }

  if (range.collapsed) {
    endCharOffset = startCharOffset;
  }

  return { startCharOffset, endCharOffset, fullText };
}

export function tryResolveCharOffsetsToRange(
  body: HTMLElement,
  startCharOffset: number,
  endCharOffset: number,
): Range | null {
  try {
    let currentOffset = 0;
    let startNode: Node | null = null;
    let startNodeOffset = 0;
    let endNode: Node | null = null;
    let endNodeOffset = 0;

    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    let textNode = walker.nextNode();

    while (textNode) {
      const len = textNode.nodeValue?.length ?? 0;
      const nextOffset = currentOffset + len;

      if (!startNode && startCharOffset >= currentOffset && startCharOffset <= nextOffset) {
        startNode = textNode;
        startNodeOffset = startCharOffset - currentOffset;
      }

      if (!endNode && endCharOffset >= currentOffset && endCharOffset <= nextOffset) {
        endNode = textNode;
        endNodeOffset = endCharOffset - currentOffset;
      }

      currentOffset = nextOffset;
      textNode = walker.nextNode();
    }

    if (!startNode || !endNode) return null;

    const range = document.createRange();
    range.setStart(startNode, startNodeOffset);
    range.setEnd(endNode, endNodeOffset);
    return range;
  } catch {
    return null;
  }
}

export function findBestQuoteMatch(
  fullText: string,
  quote: TextQuoteSelector,
  hintOffset: number,
): { start: number; end: number } | null {
  if (!quote.exact) return null;

  // Try exact context match (prefix + exact + suffix)
  const fullContext = `${quote.prefix}${quote.exact}${quote.suffix}`;
  const contextIdx = fullText.indexOf(fullContext);
  if (contextIdx !== -1) {
    const start = contextIdx + quote.prefix.length;
    return { start, end: start + quote.exact.length };
  }

  // Try exact match closest to hintOffset
  let bestIdx = -1;
  let minDiff = Infinity;
  let searchPos = 0;

  while ((searchPos = fullText.indexOf(quote.exact, searchPos)) !== -1) {
    const diff = Math.abs(searchPos - hintOffset);
    if (diff < minDiff) {
      minDiff = diff;
      bestIdx = searchPos;
    }
    searchPos += 1;
  }

  if (bestIdx !== -1) {
    return { start: bestIdx, end: bestIdx + quote.exact.length };
  }

  return null;
}
