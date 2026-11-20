import type { LayoutMode, TextAnchor, ThemeName, TypographyProfile } from '../types/domain';
import { rangeToTextAnchor, textAnchorToRange } from './cfi';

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

  private activeAnchor: TextAnchor | null = null;
  private onMetricsChange?: (metrics: ViewportMetrics) => void;
  private onPageTurn?: (anchor: TextAnchor, visibleChars: number) => void;

  constructor(
    iframe: HTMLIFrameElement,
    callbacks: {
      onMetricsChange?: (metrics: ViewportMetrics) => void;
      onPageTurn?: (anchor: TextAnchor, visibleChars: number) => void;
    } = {},
  ) {
    this.iframe = iframe;
    this.onMetricsChange = callbacks.onMetricsChange;
    this.onPageTurn = callbacks.onPageTurn;
  }

  public getActiveAnchor(): TextAnchor | null {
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
    const columns = typography.columns || 1;
    const columnGap = columns > 1 ? '48px' : '32px';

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
        ${isPaginated ? 'height: 100%; overflow: hidden;' : 'min-height: 100%; overflow-y: auto; scroll-behavior: smooth;'}
      }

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
          height: calc(100vh - var(--reader-margin-y) * 2);
          column-width: calc((100vw - var(--reader-margin-x) * 2 - (${columns} - 1) * ${columnGap}) / ${columns});
          column-gap: ${columnGap};
          column-fill: auto;
          overflow: visible;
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

    const viewportWidth = win.innerWidth;
    const columnGap = columns > 1 ? 48 : 32;
    const marginX = parseInt(win.getComputedStyle(doc.body).marginLeft, 10) || 20;

    const viewWidth = viewportWidth - marginX * 2;
    const columnStride = viewWidth + columnGap;
    const scrollWidth = doc.documentElement.scrollWidth || doc.body.scrollWidth;

    const totalPages = Math.max(1, Math.round((scrollWidth + columnGap) / Math.max(1, columnStride)));
    const currentPage = Math.min(this.metrics.currentPage, totalPages - 1);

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
  public goToPage(p: number): void {
    const targetPage = Math.max(0, Math.min(p, this.metrics.totalPages - 1));
    this.metrics = { ...this.metrics, currentPage: targetPage };

    const win = this.contentWindow;
    if (win && this.metrics.columnStride > 0) {
      const targetX = targetPage * this.metrics.columnStride;
      win.scrollTo({ left: targetX, top: 0, behavior: 'instant' });
    }

    this.onMetricsChange?.(this.metrics);
    this.recordPageTurnAnchor();
  }

  public nextPage(): boolean {
    if (this.currentLayoutMode === 'scrolled') {
      return this.scrollDown();
    }
    if (this.metrics.currentPage < this.metrics.totalPages - 1) {
      this.goToPage(this.metrics.currentPage + 1);
      return true;
    }
    return false; // Reached end of chapter
  }

  public prevPage(): boolean {
    if (this.currentLayoutMode === 'scrolled') {
      return this.scrollUp();
    }
    if (this.metrics.currentPage > 0) {
      this.goToPage(this.metrics.currentPage - 1);
      return true;
    }
    return false; // Reached start of chapter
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
  public navigateToAnchor(anchor: TextAnchor): void {
    const doc = this.contentDocument;
    const win = this.contentWindow;
    if (!doc || !win) return;

    const range = textAnchorToRange(doc, anchor);
    if (!range) return;

    this.activeAnchor = anchor;
    const rect = range.getBoundingClientRect();

    if (this.currentLayoutMode === 'paginated' && this.metrics.columnStride > 0) {
      // Find page containing this rect
      const pageIndex = Math.floor(rect.left / this.metrics.columnStride);
      this.goToPage(pageIndex);
    } else if (this.currentLayoutMode === 'scrolled') {
      const top = (win.scrollY || 0) + rect.top - 60;
      win.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      this.updateScrolledMetrics();
    }
  }

  /**
   * Extracts the top-left visible anchor on the current screen.
   */
  public getVisibleAnchor(): TextAnchor | null {
    const doc = this.contentDocument;
    const win = this.contentWindow;
    if (!doc || !win) return null;

    let range: Range | null = null;
    const bodyRect = doc.body.getBoundingClientRect();
    const startX = Math.max(
      bodyRect.left + 32,
      Math.min(bodyRect.right - 32, win.innerWidth / 2),
    );
    const startY = Math.min(Math.max(32, win.innerHeight * 0.1), 100);

    if (typeof doc.caretRangeFromPoint === 'function') {
      range = doc.caretRangeFromPoint(startX, startY);
    }

    if (!range) {
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const parent = node.parentElement;
        if (parent) {
          const rect = parent.getBoundingClientRect();
          if (rect.bottom >= 0) {
            range = doc.createRange();
            range.setStart(node, 0);
            range.setEnd(node, 0);
            break;
          }
        }
        node = walker.nextNode();
      }
    }

    if (!range) return null;
    return rangeToTextAnchor(doc, range, this.currentSpineIndex, this.currentSpineIdref);
  }

  public recordPageTurnAnchor(): void {
    const anchor = this.getVisibleAnchor();
    if (anchor) {
      this.activeAnchor = anchor;
      // Approximate visible chars on a page
      const visibleChars = anchor.quote.exact.length * 6 || 800;
      this.onPageTurn?.(anchor, visibleChars);
    }
  }
}
