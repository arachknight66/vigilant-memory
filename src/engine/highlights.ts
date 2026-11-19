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
    const range = textAnchorToRange(iframeDoc, ann.anchor);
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

  if (hasCssHighlightApi) {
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
      const searchRange = textAnchorToRange(iframeDoc, activeSearchAnchor);
      if (searchRange) {
        css.highlights.set('hl-search-match', new HighlightConstructor(searchRange));
      } else {
        css.highlights.delete('hl-search-match');
      }
    } else {
      css.highlights.delete('hl-search-match');
    }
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
  styleEl.textContent = `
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
