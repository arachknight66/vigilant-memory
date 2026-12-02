import type { AnnotationRecord, HighlightColor, TextAnchor } from '../types/domain';
import { textAnchorToRange } from './cfi';

export const HIGHLIGHT_COLORS: readonly HighlightColor[] = ['yellow', 'green', 'blue', 'pink', 'purple'];

export const HIGHLIGHT_BG_STYLES: Record<HighlightColor, { light: string; dark: string }> = {
  yellow: { light: 'rgba(250, 204, 21, 0.36)', dark: 'rgba(250, 204, 21, 0.28)' },
  green: { light: 'rgba(74, 222, 128, 0.34)', dark: 'rgba(74, 222, 128, 0.25)' },
  blue: { light: 'rgba(96, 165, 250, 0.34)', dark: 'rgba(96, 165, 250, 0.26)' },
  pink: { light: 'rgba(244, 114, 182, 0.34)', dark: 'rgba(244, 114, 182, 0.26)' },
  purple: { light: 'rgba(192, 132, 252, 0.34)', dark: 'rgba(192, 132, 252, 0.26)' },
};

export interface HighlightHitItem {
  annotation: AnnotationRecord;
  rects: DOMRect[];
}

const registrySignatures = new WeakMap<Document, string>();
const rangeCaches = new WeakMap<Document, Map<string, { key: string; range: Range | null }>>();
function cachedRange(doc: Document, id: string, anchor: TextAnchor): Range | null {
  let cache = rangeCaches.get(doc);
  if (!cache) { cache = new Map(); rangeCaches.set(doc, cache); }
  const key = JSON.stringify(anchor);
  const previous = cache.get(id);
  if (previous?.key === key) return previous.range;
  const range = textAnchorToRange(doc, anchor);
  cache.set(id, { key, range });
  return range;
}

/**
 * Synchronizes chapter highlights via the CSS Custom Highlight API (ADR-004).
 * Never inserts <mark> or <span> wrapper tags into the chapter DOM.
 */
export function syncChapterHighlights(
  iframeWin: Window,
  iframeDoc: Document,
  annotations: AnnotationRecord[],
  activeSearchAnchor?: TextAnchor | null,
  isDarkTheme: boolean = false,
): Map<string, HighlightHitItem> {
  const hitMap = new Map<string, HighlightHitItem>();
  const colorRanges: Record<HighlightColor, Range[]> = {
    yellow: [],
    green: [],
    blue: [],
    pink: [],
    purple: [],
  };

  // Inject ::highlight CSS styles into the iframe
  ensureHighlightStylesInjected(iframeDoc, isDarkTheme);

  // Resolve ranges for active annotations
  for (const ann of annotations) {
    if (ann.deletedAt || ann.type === 'bookmark' || !ann.color) continue;
    const range = cachedRange(iframeDoc, ann.id, ann.anchor);
    if (!range) continue;

    colorRanges[ann.color].push(range);
    hitMap.set(ann.id, {
      annotation: ann,
      rects: Array.from(range.getClientRects()),
    });
  }

  // Register with CSS Custom Highlight API if supported
  const hasCssHighlightApi =
    'CSS' in iframeWin &&
    'highlights' in (iframeWin as unknown as { CSS: { highlights: unknown } }).CSS &&
    typeof (iframeWin as unknown as { Highlight?: unknown }).Highlight === 'function';

  const signature = JSON.stringify([annotations.map((ann) => [ann.id, ann.anchor, ann.color, ann.deletedAt, ann.type]), activeSearchAnchor, isDarkTheme]);
  if (hasCssHighlightApi && registrySignatures.get(iframeDoc) !== signature) {
    registrySignatures.set(iframeDoc, signature);
    const css = (iframeWin as unknown as { CSS: { highlights: Map<string, unknown> } }).CSS;
    const HighlightConstructor = (iframeWin as unknown as { Highlight: new (...ranges: Range[]) => unknown }).Highlight;

    for (const color of HIGHLIGHT_COLORS) {
      const regName = `hl-${color}`;
      const ranges = colorRanges[color];
      if (ranges.length > 0) {
        css.highlights.set(regName, new HighlightConstructor(...ranges));
      } else {
        css.highlights.delete(regName);
      }
    }

    if (activeSearchAnchor) {
      const searchRange = cachedRange(iframeDoc, '__search', activeSearchAnchor);
      if (searchRange) {
        css.highlights.set('hl-search-match', new HighlightConstructor(searchRange));
      } else {
        css.highlights.delete('hl-search-match');
      }
    } else {
      css.highlights.delete('hl-search-match');
    }
  }

  const keep = new Set(annotations.filter((ann) => !ann.deletedAt).map((ann) => ann.id));
  if (activeSearchAnchor) keep.add('__search');
  for (const id of rangeCaches.get(iframeDoc)?.keys() ?? []) {
    if (!keep.has(id)) rangeCaches.get(iframeDoc)?.delete(id);
  }
  // Safari 14 has no CSS Custom Highlight API. A fixed SVG overlay paints
  // viewport rectangles without wrapping or splitting canonical text nodes.
  let overlay: Element | null = iframeDoc.getElementById('__vm_highlight_overlay');
  if (hasCssHighlightApi) overlay?.remove();
  else {
    if (!overlay) {
      overlay = iframeDoc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      overlay.id = '__vm_highlight_overlay';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.setAttribute('style', 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483646;overflow:hidden');
      iframeDoc.documentElement.appendChild(overlay);
    }
    overlay.replaceChildren();
    const paint = (rects: DOMRect[], fill: string) => {
      for (const rect of rects) {
        if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= iframeWin.innerWidth || rect.top >= iframeWin.innerHeight) continue;
        const element = iframeDoc.createElementNS('http://www.w3.org/2000/svg', 'rect');
        element.setAttribute('x', String(Math.max(0, rect.left)));
        element.setAttribute('y', String(Math.max(0, rect.top)));
        element.setAttribute('width', String(Math.min(iframeWin.innerWidth, rect.right) - Math.max(0, rect.left)));
        element.setAttribute('height', String(Math.min(iframeWin.innerHeight, rect.bottom) - Math.max(0, rect.top)));
        element.setAttribute('fill', fill);
        overlay!.appendChild(element);
      }
    };
    for (const { annotation, rects } of hitMap.values()) {
      paint(rects, HIGHLIGHT_BG_STYLES[annotation.color!][isDarkTheme ? 'dark' : 'light']);
    }
    const search = activeSearchAnchor && cachedRange(iframeDoc, '__search', activeSearchAnchor);
    if (search) paint(Array.from(search.getClientRects()), 'rgba(249, 115, 22, 0.45)');
  }
  return hitMap;
}

function ensureHighlightStylesInjected(doc: Document, isDarkTheme: boolean): void {
  let styleEl = doc.getElementById('__vm_highlight_styles') as HTMLStyleElement;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = '__vm_highlight_styles';
    doc.head?.appendChild(styleEl);
  }

  const mode = isDarkTheme ? 'dark' : 'light';
  const css = `
    ::highlight(hl-yellow) { background-color: ${HIGHLIGHT_BG_STYLES.yellow[mode]}; }
    ::highlight(hl-green) { background-color: ${HIGHLIGHT_BG_STYLES.green[mode]}; }
    ::highlight(hl-blue) { background-color: ${HIGHLIGHT_BG_STYLES.blue[mode]}; }
    ::highlight(hl-pink) { background-color: ${HIGHLIGHT_BG_STYLES.pink[mode]}; }
    ::highlight(hl-purple) { background-color: ${HIGHLIGHT_BG_STYLES.purple[mode]}; }
    ::highlight(hl-search-match) {
      background-color: rgba(249, 115, 22, 0.45);
      outline: 2px solid rgba(249, 115, 22, 0.8);
    }
  `;
  if (styleEl.textContent !== css) styleEl.textContent = css;
}

/**
 * Hit-tests click coordinates against visible highlight bounding boxes.
 */
export function findHighlightAtPoint(
  hitMap: Map<string, HighlightHitItem>,
  clientX: number,
  clientY: number,
): AnnotationRecord | null {
  for (const { annotation, rects } of hitMap.values()) {
    for (const rect of rects) {
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return annotation;
      }
    }
  }
  return null;
}
