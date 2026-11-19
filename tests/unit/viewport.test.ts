import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ViewportController } from '../../src/engine/viewport';
import type { TypographyProfile } from '../../src/types/domain';

describe('ViewportController & Down Scrolling Engine', () => {
  let iframe: HTMLIFrameElement;

  beforeEach(() => {
    iframe = document.createElement('iframe');
    document.body.appendChild(iframe);

    // Mock iframe contentDocument and contentWindow
    const doc = iframe.contentDocument || document.implementation.createHTMLDocument();
    doc.body.innerHTML = `
      <div id="content" style="height: 3000px;">
        <p>Paragraph 1 of the reading chapter.</p>
        <p>Paragraph 2 with additional text.</p>
        <p>Paragraph 3 at the bottom of the chapter.</p>
      </div>
    `;

    Object.defineProperty(iframe, 'contentDocument', {
      value: doc,
      configurable: true,
    });

    const mockWindow = {
      innerWidth: 800,
      innerHeight: 600,
      scrollY: 0,
      scrollTo: vi.fn((opts: { left?: number; top?: number }) => {
        if (opts.top !== undefined) mockWindow.scrollY = opts.top;
      }),
      scrollBy: vi.fn((opts: { left?: number; top?: number }) => {
        if (opts.top !== undefined) mockWindow.scrollY += opts.top;
      }),
      getComputedStyle: () => ({
        marginLeft: '20px',
      }),
    };

    Object.defineProperty(iframe, 'contentWindow', {
      value: mockWindow,
      configurable: true,
    });

    Object.defineProperty(doc.documentElement, 'scrollHeight', {
      value: 3000,
      configurable: true,
    });
    Object.defineProperty(doc.body, 'scrollHeight', {
      value: 3000,
      configurable: true,
    });
  });

  const baseTypography: TypographyProfile = {
    fontFamily: 'Literata',
    fontSizePx: 18,
    lineHeight: 1.6,
    paragraphSpacingEm: 1.0,
    textAlign: 'justify',
    marginX: 24,
    marginY: 24,
    columns: 1,
    layoutMode: 'scrolled',
    forcePublisherOverride: false,
  };

  it('initializes and applies scrolled typography with smooth scrolling', () => {
    const onMetricsChange = vi.fn();
    const controller = new ViewportController(iframe, { onMetricsChange });

    controller.applyTypography(baseTypography, 'sepia');

    expect(controller.getLayoutMode()).toBe('scrolled');
    expect(onMetricsChange).toHaveBeenCalled();

    const metrics = onMetricsChange.mock.calls[onMetricsChange.mock.calls.length - 1][0];
    expect(metrics.totalPages).toBe(5); // 3000px / 600px = 5 pages
    expect(metrics.currentPage).toBe(0);
    expect(controller.isAtTop()).toBe(true);
    expect(controller.isAtBottom()).toBe(false);
  });

  it('supports smooth downward scrolling in scrolled mode', () => {
    const onMetricsChange = vi.fn();
    const controller = new ViewportController(iframe, { onMetricsChange });
    controller.applyTypography(baseTypography, 'sepia');

    const scrolled = controller.scrollDown(450);
    expect(scrolled).toBe(true);

    const win = controller.contentWindow as any;
    expect(win.scrollBy).toHaveBeenCalledWith({ top: 450, behavior: 'smooth' });
    expect(win.scrollY).toBe(450);
  });

  it('detects boundary conditions when reaching bottom of chapter', () => {
    const controller = new ViewportController(iframe);
    controller.applyTypography(baseTypography, 'sepia');

    const win = controller.contentWindow as any;
    // Position near the bottom: scrollY + innerHeight >= scrollHeight - 20
    win.scrollY = 2410; // 2410 + 600 = 3010 >= 3000 - 20
    expect(controller.isAtBottom()).toBe(true);

    // Further down scrolling returns false to signal chapter boundary transition
    const moved = controller.scrollDown(200);
    expect(moved).toBe(false);
  });

  it('supports scrollToTop and scrollToBottom in scrolled mode', () => {
    const controller = new ViewportController(iframe);
    controller.applyTypography(baseTypography, 'sepia');

    controller.scrollToBottom();
    const win = controller.contentWindow as any;
    expect(win.scrollTo).toHaveBeenCalledWith({ top: 3000, behavior: 'instant' });

    controller.scrollToTop();
    expect(win.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
  });

  it('supports paginated mode page turns and boundaries', () => {
    const paginatedTypo: TypographyProfile = {
      ...baseTypography,
      layoutMode: 'paginated',
    };

    const doc = iframe.contentDocument!;
    Object.defineProperty(doc.documentElement, 'scrollWidth', {
      value: 2400,
      configurable: true,
    });

    const controller = new ViewportController(iframe);
    controller.applyTypography(paginatedTypo, 'sepia');

    expect(controller.getLayoutMode()).toBe('paginated');
    expect(controller.isAtTop()).toBe(true);

    const turned = controller.nextPage();
    expect(turned).toBe(true);

    const prevTurned = controller.prevPage();
    expect(prevTurned).toBe(true);

    // At top boundary:
    const atStart = controller.prevPage();
    expect(atStart).toBe(false); // Can't go back beyond page 0
  });
});
