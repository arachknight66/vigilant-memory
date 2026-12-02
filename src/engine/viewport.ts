import type { LayoutMode, TextAnchor, ThemeName, TypographyProfile } from '../types/domain';
import { getChapterTextIndex, rangeToTextAnchor, textAnchorToRange } from './cfi';

export interface ViewportMetrics {
  currentPage: number;
  totalPages: number;
  scrollWidth: number;
  viewportWidth: number;
  columnStride: number;
}

export const THEME_STYLES: Record<ThemeName, { bg: string; text: string; link: string; accent: string }> = {
  light: { bg: '#FAF8F5', text: '#1C1B18', link: '#9A3412', accent: '#9A3412' },
  sepia: { bg: '#F4ECD8', text: '#2C221E', link: '#854D0E', accent: '#854D0E' },
  dark: { bg: '#16181D', text: '#E4E2DD', link: '#F59E0B', accent: '#F59E0B' },
  oled: { bg: '#000000', text: '#D8D6D0', link: '#F59E0B', accent: '#F59E0B' },
};

export const FONT_STACKS: Record<string, string> = {
  Literata: '"Literata", Georgia, Cambria, serif',
  Inter: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'Atkinson Hyperlegible': '"Atkinson Hyperlegible", -apple-system, sans-serif',
  'JetBrains Mono': '"JetBrains Mono", Consolas, Menlo, monospace',
  Publisher: 'inherit',
};

export type PageTurnResult = 'moved' | 'boundary' | 'blocked';

export function buildPageOffsets(viewportWidth: number, spreadStride: number, extent: number): number[] {
  if (spreadStride <= 0) return [0];
  const lastPage = Math.max(0, Math.ceil((extent - viewportWidth - 1) / spreadStride));
  return Array.from({ length: lastPage + 1 }, (_, page) => page * spreadStride);
}

export class ViewportController {
  private iframe: HTMLIFrameElement;
  private currentSpineIndex: number = 0;
  private currentSpineIdref: string = '';
  private currentLayoutMode: LayoutMode = 'paginated';
  private metrics: ViewportMetrics = {
    currentPage: 0,
    totalPages: 1,
    scrollWidth: 0,
    viewportWidth: 0,
    columnStride: 0,
  };

  private pendingRange: Range | null = null;
  private positionTimer: ReturnType<typeof setTimeout> | null = null;

  public flushPendingPosition(): void {
    if (this.positionTimer === null) return;
    clearTimeout(this.positionTimer);
    this.positionTimer = null;
    this.recordPageTurnAnchor();
  }

  private schedulePosition(): void {
    // Keep DOM endpoints across reflow; serialization and persistence stay deferred.
    this.pendingRange = this.getVisibleRange();
    if (this.positionTimer !== null) clearTimeout(this.positionTimer);
    this.positionTimer = setTimeout(() => {
      this.positionTimer = null;
      this.recordPageTurnAnchor();
    }, 120);
  }

  private columns = 1;
  private pageOffsets = [0];
  private onPageFailure?: () => void;
  private activeAnchor: TextAnchor | null = null;
  private onMetricsChange?: (metrics: ViewportMetrics) => void;
  private onPageTurn?: (anchor: TextAnchor, visibleChars: number) => void;

  constructor(
    iframe: HTMLIFrameElement,
    callbacks: {
      onPageFailure?: () => void;
      onMetricsChange?: (metrics: ViewportMetrics) => void;
      onPageTurn?: (anchor: TextAnchor, visibleChars: number) => void;
    } = {},
  ) {
    this.iframe = iframe;
    this.onPageFailure = callbacks.onPageFailure;
    this.onMetricsChange = callbacks.onMetricsChange;
    this.onPageTurn = callbacks.onPageTurn;
  }

  public getActiveAnchor(): TextAnchor | null {
    const doc = this.contentDocument;
    if (this.pendingRange && doc) {
      return rangeToTextAnchor(doc, this.pendingRange, this.currentSpineIndex, this.currentSpineIdref);
    }
    return this.activeAnchor;
  }

  public getLayoutMode(): LayoutMode {
    return this.currentLayoutMode;
  }

  public get contentDocument(): Document | null {
    try {
      return this.iframe.contentDocument || this.iframe.contentWindow?.document || null;
    } catch {
      return null;
    }
  }

  public get contentWindow(): Window | null {
    try {
      return this.iframe.contentWindow;
    } catch {
      return null;
    }
  }

  public setSpineItem(spineIndex: number, spineIdref: string): void {
    this.activeAnchor = null;
    this.currentSpineIndex = spineIndex;
    this.currentSpineIdref = spineIdref;
  }

  /**
   * Injects typography and layout styles into the iframe document (ADR-005, ADR-012).
   */
  public applyTypography(typography: TypographyProfile, theme: ThemeName): void {
    const doc = this.contentDocument;
    if (!doc) return;

    this.currentLayoutMode = typography.layoutMode;
    const themeColors = THEME_STYLES[theme] || THEME_STYLES.sepia;
    const fontFamily = FONT_STACKS[typography.fontFamily] || FONT_STACKS.Literata;

    let styleEl = doc.getElementById('__vm_reader_styles') as HTMLStyleElement;
    if (!styleEl) {
      styleEl = doc.createElement('style');
      styleEl.id = '__vm_reader_styles';
      doc.head?.appendChild(styleEl);
    }

    const marginX = `${typography.marginX}px`;
    const marginY = `${typography.marginY}px`;
    const fontSize = `${typography.fontSizePx}px`;
    const lineHeight = typography.lineHeight.toString();
    const paraSpacing = `${typography.paragraphSpacingEm}em`;
    const textAlign = typography.textAlign === 'publisher' ? 'inherit' : typography.textAlign;

    const isPaginated = typography.layoutMode === 'paginated';
    const width = this.contentWindow?.innerWidth ?? 0;
    const columns = width >= 900 && typography.columns === 2 ? 2 : 1;
    const columnGap = `${typography.marginX * 2}px`;

    const publisherOverrideCss = typography.forcePublisherOverride
      ? `
        *:not(code):not(pre):not(kbd):not(samp) {
          color: ${themeColors.text} !important;
          background-color: transparent !important;
          ${typography.fontFamily !== 'Publisher' ? `font-family: ${fontFamily} !important;` : ''}
        }
        body {
          background-color: ${themeColors.bg} !important;
        }
      `
      : '';

    doc.documentElement.style.removeProperty('--reader-paged-extent');
    styleEl.textContent = `
      :root {
        --reader-bg: ${themeColors.bg};
        --reader-text: ${themeColors.text};
        --reader-link: ${themeColors.link};
        --reader-accent: ${themeColors.accent};
        --reader-font-size: ${fontSize};
        --reader-line-height: ${lineHeight};
        --reader-para-spacing: ${paraSpacing};
        --reader-margin-x: ${marginX};
        --reader-margin-y: ${marginY};
      }

      html {
        background-color: ${themeColors.bg} !important;
        color: ${themeColors.text} !important;
        ${isPaginated ? 'height: 100% !important; overflow: hidden !important; scroll-behavior: auto !important;' : 'min-height: 100%; overflow-y: auto; scroll-behavior: smooth;'}
      }

      ${isPaginated ? `
        html { position: relative; }
        html::after {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          width: var(--reader-paged-extent, 0px);
          height: 1px;
          pointer-events: none;
        }
      ` : ''}

      body {
        margin: ${isPaginated ? 'var(--reader-margin-y) var(--reader-margin-x)' : '32px auto 80px auto'} !important;
        padding: 0 !important;
        font-family: ${fontFamily};
        font-size: ${fontSize};
        line-height: ${lineHeight};
        text-align: ${textAlign};
        color: ${themeColors.text} !important;
        background-color: ${themeColors.bg} !important;
        ${
          isPaginated
            ? `
          width: calc(100% - var(--reader-margin-x) * 2) !important;
          max-width: none !important;
          min-width: 0 !important;
          min-height: 0 !important;
          max-height: none !important;
          height: calc(100% - var(--reader-margin-y) * 2) !important;
          column-count: ${columns} !important;
          column-width: calc((100vw - var(--reader-margin-x) * 2 - (${columns} - 1) * ${columnGap}) / ${columns}) !important;
          column-gap: ${columnGap} !important;
          column-fill: auto !important;
          overflow: visible !important;
        `
            : 'max-width: 760px; padding: 0 24px; min-height: 100%;'
        }
        overflow-wrap: break-word;
        box-sizing: border-box;
      }

      p {
        margin-top: 0;
        margin-bottom: var(--reader-para-spacing);
      }

      img, svg, video, table, figure, pre {
        max-width: 100% !important;
        ${isPaginated ? 'max-height: calc(100vh - var(--reader-margin-y) * 2 - 20px) !important;' : 'height: auto;'}
        break-inside: avoid;
        page-break-inside: avoid;
      }

      a {
        color: var(--reader-link) !important;
        text-decoration: underline;
      }

      ${publisherOverrideCss}
    `;

    this.columns = columns;
    this.recalculateMetrics(typography.layoutMode, columns);
  }

  /**
   * Recalculates horizontal pagination stride or vertical scroll metrics.
   */
  public recalculateMetrics(layoutMode: LayoutMode = 'paginated', columns: number = 1): ViewportMetrics {
    this.currentLayoutMode = layoutMode;
    const doc = this.contentDocument;
    const win = this.contentWindow;
    if (!doc || !win) {
      return this.metrics;
    }

    if (layoutMode === 'scrolled') {
      const scrollHeight = Math.max(
        doc.documentElement?.scrollHeight || 0,
        doc.body?.scrollHeight || 0,
        win.innerHeight,
      );
      const clientHeight = Math.max(1, win.innerHeight);
      const totalPages = Math.max(1, Math.ceil(scrollHeight / clientHeight));
      const scrollY = win.scrollY || doc.documentElement.scrollTop || 0;
      const maxScroll = Math.max(1, scrollHeight - clientHeight);
      const fraction = Math.min(1, Math.max(0, scrollY / maxScroll));
      const currentPage = Math.min(
        totalPages - 1,
        Math.max(0, Math.round(fraction * (totalPages - 1))),
      );

      this.metrics = {
        currentPage,
        totalPages,
        scrollWidth: scrollHeight,
        viewportWidth: clientHeight,
        columnStride: clientHeight,
      };
      this.onMetricsChange?.(this.metrics);
      return this.metrics;
    }

    const root = doc.scrollingElement ?? doc.documentElement;
    const viewportWidth = root.clientWidth || win.innerWidth;
    const bodyStyle = win.getComputedStyle(doc.body);
    const margin = parseFloat(bodyStyle.marginLeft) || 0;
    const gap = parseFloat(bodyStyle.columnGap) || 0;
    const columnWidth = parseFloat(bodyStyle.columnWidth);
    const columnStride = columnWidth > 0 ? columns * (columnWidth + gap) : viewportWidth;
    // Measure the book before padding the unfinished final spread. Clamping
    // that spread to the natural scroll edge would expose the previous column.
    const previousOffset = win.scrollX || 0;
    doc.documentElement.style.removeProperty('--reader-paged-extent');
    const scrollWidth = Math.max(root.scrollWidth, doc.body.scrollWidth + margin, viewportWidth);
    this.pageOffsets = buildPageOffsets(viewportWidth, columnStride, scrollWidth);
    const totalPages = this.pageOffsets.length;
    const paddedExtent = this.pageOffsets[totalPages - 1] + viewportWidth;
    doc.documentElement.style.setProperty('--reader-paged-extent', `${Math.ceil(paddedExtent)}px`);
    if (Math.abs((win.scrollX || 0) - previousOffset) > 1) {
      win.scrollTo({ left: previousOffset, top: 0, behavior: 'instant' });
    }
    const currentPage = this.pageForOffset(win.scrollX || 0);

    this.metrics = {
      currentPage,
      totalPages,
      scrollWidth,
      viewportWidth,
      columnStride,
    };

    this.onMetricsChange?.(this.metrics);
    return this.metrics;
  }

  /**
   * Updates metrics during vertical scrolling.
   */
  public updateScrolledMetrics(): ViewportMetrics {
    if (this.currentLayoutMode !== 'scrolled') return this.metrics;
    const doc = this.contentDocument;
    const win = this.contentWindow;
    if (!doc || !win) return this.metrics;

    const scrollHeight = Math.max(
      doc.documentElement?.scrollHeight || 0,
      doc.body?.scrollHeight || 0,
      win.innerHeight,
    );
    const clientHeight = Math.max(1, win.innerHeight);
    const totalPages = Math.max(1, Math.ceil(scrollHeight / clientHeight));
    const scrollY = win.scrollY || doc.documentElement.scrollTop || 0;
    const maxScroll = Math.max(1, scrollHeight - clientHeight);
    const fraction = Math.min(1, Math.max(0, scrollY / maxScroll));
    const currentPage = Math.min(
      totalPages - 1,
      Math.max(0, Math.round(fraction * (totalPages - 1))),
    );

    if (
      currentPage !== this.metrics.currentPage ||
      totalPages !== this.metrics.totalPages ||
      scrollHeight !== this.metrics.scrollWidth
    ) {
      this.metrics = {
        ...this.metrics,
        currentPage,
        totalPages,
        scrollWidth: scrollHeight,
      };
      this.onMetricsChange?.(this.metrics);
    }
    return this.metrics;
  }

  /**
   * Detects if viewport is at top boundary.
   */
  public isAtTop(): boolean {
    if (this.currentLayoutMode === 'paginated') {
      return this.metrics.currentPage <= 0;
    }
    const win = this.contentWindow;
    const doc = this.contentDocument;
    const scrollY = win?.scrollY ?? doc?.documentElement.scrollTop ?? 0;
    return scrollY <= 10;
  }

  /**
   * Detects if viewport is at bottom boundary.
   */
  public isAtBottom(): boolean {
    if (this.currentLayoutMode === 'paginated') {
      return this.metrics.currentPage >= this.metrics.totalPages - 1;
    }
    const win = this.contentWindow;
    const doc = this.contentDocument;
    if (!win || !doc) return true;
    const scrollY = win.scrollY ?? doc.documentElement.scrollTop ?? 0;
    const innerHeight = win.innerHeight || 1;
    const scrollHeight = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);
    return scrollY + innerHeight >= scrollHeight - 20;
  }

  /**
   * Turns to page p in paginated mode.
   */
  private pageForOffset(offset: number): number {
    let page = 0;
    while (page + 1 < this.pageOffsets.length && this.pageOffsets[page + 1] <= offset + 1) page++;
    return page;
  }

  public goToPage(p: number, record = true): boolean {
    const win = this.contentWindow;
    if (!win) return false;
    const previousX = win.scrollX || 0;
    const scroll = () => {
      const page = Math.max(0, Math.min(p, this.pageOffsets.length - 1));
      const left = this.pageOffsets[page];
      win.scrollTo({ left, top: 0, behavior: 'instant' });
      return { page, reached: Math.abs(win.scrollX - left) <= 1 };
    };
    let result = scroll();
    if (!result.reached) {
      this.recalculateMetrics('paginated', this.columns);
      result = scroll();
    }
    if (!result.reached) {
      win.scrollTo({ left: previousX, top: 0, behavior: 'instant' });
      this.onPageFailure?.();
      return false;
    }
    this.metrics = { ...this.metrics, currentPage: result.page };
    this.onMetricsChange?.(this.metrics);
    if (record) {
      this.activeAnchor = null;
      this.schedulePosition();
    }
    return true;
  }

  public turnPage(direction: -1 | 1): PageTurnResult {
    if (this.currentLayoutMode === 'scrolled') {
      const moved = direction === 1 ? this.scrollDown() : this.scrollUp();
      return moved ? 'moved' : 'boundary';
    }
    const page = this.metrics.currentPage + direction;
    if (page < 0 || page >= this.metrics.totalPages) return 'boundary';
    return this.goToPage(page) ? 'moved' : 'blocked';
  }

  public nextPage(): boolean {
    return this.turnPage(1) === 'moved';
  }

  public prevPage(): boolean {
    return this.turnPage(-1) === 'moved';
  }

  /**
   * Smoothly scrolls down in scrolled mode or advances page in paginated mode.
   * Returns true if scrolled/moved, or false if at the bottom boundary.
   */
  public scrollDown(amount?: number): boolean {
    if (this.currentLayoutMode === 'paginated') {
      return this.nextPage();
    }
    if (this.isAtBottom()) {
      return false;
    }
    const win = this.contentWindow;
    if (win) {
      const step = amount ?? Math.round(win.innerHeight * 0.75);
      win.scrollBy({ top: step, behavior: 'smooth' });
      this.updateScrolledMetrics();
      return true;
    }
    return false;
  }

  /**
   * Smoothly scrolls up in scrolled mode or goes to previous page in paginated mode.
   * Returns true if scrolled/moved, or false if at the top boundary.
   */
  public scrollUp(amount?: number): boolean {
    if (this.currentLayoutMode === 'paginated') {
      return this.prevPage();
    }
    if (this.isAtTop()) {
      return false;
    }
    const win = this.contentWindow;
    if (win) {
      const step = amount ?? Math.round(win.innerHeight * 0.75);
      win.scrollBy({ top: -step, behavior: 'smooth' });
      this.updateScrolledMetrics();
      return true;
    }
    return false;
  }

  public scrollToTop(): void {
    if (this.currentLayoutMode === 'paginated') {
      this.goToPage(0);
    } else {
      const win = this.contentWindow;
      win?.scrollTo({ top: 0, behavior: 'instant' });
      this.updateScrolledMetrics();
      this.recordPageTurnAnchor();
    }
  }

  public scrollToBottom(): void {
    if (this.currentLayoutMode === 'paginated') {
      this.goToPage(this.metrics.totalPages - 1);
    } else {
      const win = this.contentWindow;
      const doc = this.contentDocument;
      if (win && doc) {
        const scrollHeight = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);
        win.scrollTo({ top: scrollHeight, behavior: 'instant' });
        this.updateScrolledMetrics();
        this.recordPageTurnAnchor();
      }
    }
  }

  /**
   * Navigates to a specific TextAnchor within the current chapter.
   */
  public navigateToAnchor(anchor: TextAnchor, record = true): void {
    const doc = this.contentDocument;
    const win = this.contentWindow;
    if (!doc || !win) return;

    const range = textAnchorToRange(doc, anchor);
    if (!range) return;

    this.activeAnchor = anchor;
    const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();

    if (this.currentLayoutMode === 'paginated' && this.metrics.columnStride > 0) {
      // Find page containing this rect
      this.goToPage(this.pageForOffset(win.scrollX + rect.left), record);
    } else if (this.currentLayoutMode === 'scrolled') {
      const top = (win.scrollY || 0) + rect.top - 60;
      win.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
      this.updateScrolledMetrics();
    }
  }

  /**
   * Extracts the top-left visible anchor on the current screen.
   */
  public getVisibleAnchor(): TextAnchor | null {
    const doc = this.contentDocument;
    const range = this.getVisibleRange();
    return doc && range ? rangeToTextAnchor(doc, range, this.currentSpineIndex, this.currentSpineIdref) : null;
  }

  private getVisibleRange(): Range | null {
    const doc = this.contentDocument;
    const win = this.contentWindow;
    if (!doc || !win) return null;

    let range: Range | null = null;
    const margin = parseFloat(win.getComputedStyle(doc.body).marginLeft) || 0;
    const startX = Math.min(win.innerWidth - 1, Math.max(1, margin + 12));
    const startY = Math.min(Math.max(32, win.innerHeight * 0.1), 100);
    range = doc.caretRangeFromPoint?.(startX, startY) ?? null;
    if (range) {
      const rect = range.getBoundingClientRect();
      if (range.startContainer.nodeType !== Node.TEXT_NODE || !doc.body.contains(range.startContainer) ||
          rect.left < 0 || rect.left >= win.innerWidth || rect.bottom <= 0 || rect.top >= win.innerHeight) range = null;
    }

    if (!range) {
      for (const node of getChapterTextIndex(doc.body).nodes) {
        const parent = node.parentElement;
        if (parent) {
          const candidate = doc.createRange();
          candidate.selectNodeContents(node);
          const rect = Array.from(candidate.getClientRects?.() ?? []).find((box) =>
            box.right > 0 && box.left < win.innerWidth && box.bottom > 0 && box.top < win.innerHeight,
          );
          if (rect) {
            const caret = doc.caretRangeFromPoint?.(Math.max(1, rect.left + 1), Math.max(1, rect.top + rect.height / 2));
            range = caret?.startContainer === node ? caret : candidate;
            break;
          }
        }
      }
    }

    return range;
  }

  public recordPageTurnAnchor(): void {
    const doc = this.contentDocument;
    const anchor = this.pendingRange && doc
      ? rangeToTextAnchor(doc, this.pendingRange, this.currentSpineIndex, this.currentSpineIdref)
      : this.getVisibleAnchor();
    this.pendingRange = null;
    if (anchor) {
      this.activeAnchor = anchor;
      // Approximate visible chars on a page
      const visibleChars = anchor.quote.exact.length * 6 || 800;
      this.onPageTurn?.(anchor, visibleChars);
    }
  }
}
