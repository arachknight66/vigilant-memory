import { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react';
import type { AnnotationRecord, TextAnchor, ThemeName, TypographyProfile } from '../../types/domain';
import { ViewportController, THEME_STYLES, type ViewportMetrics } from '../../engine/viewport';
import { syncChapterHighlights } from '../../engine/highlights';
import { isFootnoteLink, extractFootnoteContent, type FootnoteContent } from '../../engine/footnotes';
import { rangeToTextAnchor } from '../../engine/cfi';
import { db } from '../../db/database';

export interface ViewportIframeHandle {
  scrollDown: (amount?: number) => boolean;
  scrollUp: (amount?: number) => boolean;
  nextPage: () => boolean;
  prevPage: () => boolean;
  scrollToTop: () => void;
  scrollToBottom: () => void;
  isAtTop: () => boolean;
  isAtBottom: () => boolean;
}

export interface ViewportIframeProps {
  bookId: string;
  chapterPath: string;
  spineIndex: number;
  spineIdref: string;
  typography: TypographyProfile;
  theme: ThemeName;
  annotations: AnnotationRecord[];
  activeSearchAnchor?: TextAnchor | null;
  targetAnchor?: TextAnchor | null;
  startAtBottom?: boolean;
  onMetricsChange: (metrics: ViewportMetrics) => void;
  onPageTurn: (anchor: TextAnchor, visibleChars: number) => void;
  onToggleChrome: () => void;
  onFootnoteClick: (footnote: FootnoteContent) => void;
  onInternalLinkClick: (href: string) => void;
  onHighlightClick: (annotation: AnnotationRecord, x: number, y: number) => void;
  onTextSelect: (text: string, anchor: TextAnchor, x: number, y: number) => void;
  onClearSelection: () => void;
  onPrevChapter?: () => void;
  onNextChapter?: () => void;
}

export const ViewportIframe = forwardRef<ViewportIframeHandle, ViewportIframeProps>(
  (
    {
      bookId,
      chapterPath,
      spineIndex,
      spineIdref,
      typography,
      theme,
      annotations,
      activeSearchAnchor,
      targetAnchor,
      startAtBottom = false,
      onMetricsChange,
      onPageTurn,
      onToggleChrome,
      onFootnoteClick,
      onInternalLinkClick,
      onHighlightClick,
      onTextSelect,
      onClearSelection,
      onPrevChapter,
      onNextChapter,
    },
    ref,
  ) => {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const controllerRef = useRef<ViewportController | null>(null);
    const viewportCallbacks = useRef({ onMetricsChange, onPageTurn });
    viewportCallbacks.current = { onMetricsChange, onPageTurn };
    const [isLoaded, setIsLoaded] = useState(false);
    const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

    // Expose handle methods to parent
    useImperativeHandle(
      ref,
      () => ({
        scrollDown: (amt) => controllerRef.current?.scrollDown(amt) ?? false,
        scrollUp: (amt) => controllerRef.current?.scrollUp(amt) ?? false,
        nextPage: () => controllerRef.current?.nextPage() ?? false,
        prevPage: () => controllerRef.current?.prevPage() ?? false,
        scrollToTop: () => controllerRef.current?.scrollToTop(),
        scrollToBottom: () => controllerRef.current?.scrollToBottom(),
        isAtTop: () => controllerRef.current?.isAtTop() ?? true,
        isAtBottom: () => controllerRef.current?.isAtBottom() ?? true,
      }),
      [],
    );

    // Initialize controller
    useEffect(() => {
      if (!iframeRef.current) return;

      const controller = new ViewportController(iframeRef.current, {
        onMetricsChange: (metrics) => viewportCallbacks.current.onMetricsChange(metrics),
        onPageTurn: (anchor, chars) => viewportCallbacks.current.onPageTurn(anchor, chars),
      });
      controllerRef.current = controller;
      return () => { controllerRef.current = null; };
    }, []);

    // Load chapter content from IndexedDB and set srcdoc
    useEffect(() => {
      let active = true;
      setIsLoaded(false);

      async function loadChapter() {
        const resource = await db.book_resources.get([bookId, chapterPath]);
        if (!active) return;

        if (!resource) {
          if (iframeRef.current) {
            controllerRef.current?.setSpineItem(spineIndex, spineIdref);
            iframeRef.current.srcdoc = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/><title>Chapter Unavailable</title></head>
<body style="font-family: -apple-system, sans-serif; text-align: center; padding: 60px 20px; color: #78716c;">
  <h2 style="font-size: 1.25rem; font-weight: 600; margin-bottom: 8px;">Chapter Content Not Found</h2>
  <p style="font-size: 0.875rem; margin-bottom: 16px;">This chapter could not be located in local offline storage.</p>
  <p style="font-size: 0.75rem; opacity: 0.7;">Use the Table of Contents or arrow keys to navigate to another chapter.</p>
</body>
</html>`;
          }
          return;
        }

        const htmlText = new TextDecoder('utf-8').decode(resource.data);

        // Determine directory of chapter for <base> tag so relative images resolve
        const parts = chapterPath.split('/');
        parts.pop();
        const baseDir = parts.length > 0 ? parts.join('/') + '/' : '';
        const baseHref = `/epub-res/${bookId}/${baseDir}`;

        // Inject <base> tag if not already present
        let finalHtml = htmlText;
        if (!/<base\s/i.test(finalHtml)) {
          finalHtml = finalHtml.replace(/<head[^>]*>/i, `$&<base href="${baseHref}">`);
        }

        if (iframeRef.current && active) {
          controllerRef.current?.setSpineItem(spineIndex, spineIdref);
          iframeRef.current.srcdoc = finalHtml;
        }
      }

      loadChapter();

      return () => {
        active = false;
      };
    }, [bookId, chapterPath, spineIndex, spineIdref]);

    // Synchronize highlights and styles whenever annotations, theme, or search anchor changes
    const refreshHighlights = useCallback(() => {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      if (!doc || !win) return;

      const isDark = theme === 'dark' || theme === 'oled';
      syncChapterHighlights(win, doc, annotations, activeSearchAnchor, isDark);
    }, [annotations, activeSearchAnchor, theme]);

    // Handle iframe load
    const handleIframeLoad = () => {
      const iframe = iframeRef.current;
      const controller = controllerRef.current;
      if (!iframe || !controller) return;

      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      if (!doc || !win) return;

      setIsLoaded(true);

      // Apply typography & theme
      controller.applyTypography(typography, theme);

      // Initial highlight sync
      refreshHighlights();

      // Navigation target
      if (startAtBottom) {
        setTimeout(() => {
          controller.scrollToBottom();
        }, 60);
      } else if (targetAnchor) {
        setTimeout(() => {
          controller.navigateToAnchor(targetAnchor);
        }, 60);
      } else {
        controller.goToPage(0);
      }

      // Attach event listeners inside iframe
      attachIframeListeners(doc, win);
    };

    // Re-apply typography and recalculate on prop changes
    useEffect(() => {
      if (!isLoaded || !controllerRef.current) return;
      controllerRef.current.applyTypography(typography, theme);
      refreshHighlights();
    }, [typography, theme, isLoaded, refreshHighlights]);

    // Navigate to targetAnchor when it updates externally
    useEffect(() => {
      if (!isLoaded || !targetAnchor || !controllerRef.current) return;
      controllerRef.current.navigateToAnchor(targetAnchor);
    }, [targetAnchor, isLoaded]);

    // Attach touch, click, pointer, wheel, keyboard, and scroll listeners
    const attachIframeListeners = (doc: Document, win: Window) => {
      // 1. Pointer / Click handling
      let pointerDownPos: { x: number; y: number; time: number } | null = null;

      doc.addEventListener('pointerdown', (e) => {
        pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      });

      doc.addEventListener('pointerup', async (e) => {
        const selection = win.getSelection();
        const hasSelection = selection && !selection.isCollapsed && selection.toString().trim().length > 0;

        if (hasSelection) {
          return;
        }

        if (!pointerDownPos) return;
        const dx = Math.abs(e.clientX - pointerDownPos.x);
        const dy = Math.abs(e.clientY - pointerDownPos.y);
        const dt = performance.now() - pointerDownPos.time;

        // Ignore drags / multi-touches
        if (dx > 12 || dy > 12 || dt > 350) return;

        const target = e.target as HTMLElement | null;
        if (!target) return;

        // Check if clicked link
        const anchorEl = target.closest('a') as HTMLAnchorElement | null;
        if (anchorEl) {
          e.preventDefault();
          if (isFootnoteLink(anchorEl)) {
            const rawHref = anchorEl.getAttribute('href') || '';
            const footnote = await extractFootnoteContent(bookId, chapterPath, rawHref);
            if (footnote) {
              onFootnoteClick(footnote);
              return;
            }
          }
          const rawHref = anchorEl.getAttribute('href');
          if (rawHref) {
            onInternalLinkClick(rawHref);
            return;
          }
        }

        // Check if clicked an existing highlight
        const iframeRect = iframeRef.current?.getBoundingClientRect() || { left: 0, top: 0 };
        for (const ann of annotations) {
          if (ann.deletedAt || ann.type === 'bookmark') continue;
          const hitMap = syncChapterHighlights(win, doc, annotations, activeSearchAnchor, theme === 'dark');
          const item = hitMap.get(ann.id);
          if (item) {
            for (const r of item.rects) {
              if (
                e.clientX >= r.left &&
                e.clientX <= r.right &&
                e.clientY >= r.top &&
                e.clientY <= r.bottom
              ) {
                onHighlightClick(ann, iframeRect.left + e.clientX, iframeRect.top + e.clientY);
                return;
              }
            }
          }
        }

        // Zone tap: 3-zone partition (Left 25%, Center 50%, Right 25%)
        const width = win.innerWidth;
        const tapX = e.clientX;

        if (tapX < width * 0.25) {
          // Prev Page
          const moved = controllerRef.current?.prevPage();
          if (!moved && onPrevChapter) onPrevChapter();
        } else if (tapX > width * 0.75) {
          // Next Page
          const moved = controllerRef.current?.nextPage();
          if (!moved && onNextChapter) onNextChapter();
        } else {
          // Center: toggle chrome
          onToggleChrome();
        }
      });

      // 2. Mouse Wheel and Trackpad scrolling
      let lastWheelTime = 0;
      let wheelAccumulator = 0;

      const handleWheel = (e: WheelEvent) => {
        const now = performance.now();
        if (typography.layoutMode === 'paginated') {
          // Paginated: convert wheel into page turns
          e.preventDefault();
          wheelAccumulator += e.deltaY;

          if (Math.abs(wheelAccumulator) >= 30 && now - lastWheelTime > 200) {
            lastWheelTime = now;
            const isDown = wheelAccumulator > 0;
            wheelAccumulator = 0;

            if (isDown) {
              const moved = controllerRef.current?.nextPage();
              if (!moved && onNextChapter) onNextChapter();
            } else {
              const moved = controllerRef.current?.prevPage();
              if (!moved && onPrevChapter) onPrevChapter();
            }
          }
        } else {
          // Scrolled mode: native scrolling handles intra-chapter scrolling.
          // Require deliberate wheel effort (wheelAccumulator > 160 over 400ms) at boundaries before transitioning chapters.
          if (e.deltaY > 0 && controllerRef.current?.isAtBottom()) {
            wheelAccumulator += e.deltaY;
            if (wheelAccumulator > 160 && now - lastWheelTime > 400) {
              lastWheelTime = now;
              wheelAccumulator = 0;
              if (onNextChapter) onNextChapter();
            }
          } else if (e.deltaY < 0 && controllerRef.current?.isAtTop()) {
            wheelAccumulator += e.deltaY;
            if (wheelAccumulator < -160 && now - lastWheelTime > 400) {
              lastWheelTime = now;
              wheelAccumulator = 0;
              if (onPrevChapter) onPrevChapter();
            }
          } else {
            wheelAccumulator = 0;
          }
        }
      };

      doc.addEventListener('wheel', handleWheel, { passive: false });

      // 3. Continuous Scroll listener (for scrolled mode progress & settle)
      let scrollDebounceTimer: ReturnType<typeof setTimeout> | null = null;
      const handleScroll = () => {
        if (typography.layoutMode !== 'scrolled') return;
        controllerRef.current?.updateScrolledMetrics();

        if (scrollDebounceTimer) clearTimeout(scrollDebounceTimer);
        scrollDebounceTimer = setTimeout(() => {
          controllerRef.current?.recordPageTurnAnchor();
        }, 250);
      };

      win.addEventListener('scroll', handleScroll, { passive: true });

      // 4. Keyboard Navigation inside iframe
      const handleIframeKeyDown = (e: KeyboardEvent) => {
        if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

        if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ' || e.key === 'j') {
          e.preventDefault();
          if (typography.layoutMode === 'paginated') {
            const moved = controllerRef.current?.nextPage();
            if (!moved && onNextChapter) onNextChapter();
          } else {
            const isLargeJump = e.key === 'PageDown' || e.key === ' ';
            const step = isLargeJump ? win.innerHeight * 0.8 : 160;
            const moved = controllerRef.current?.scrollDown(step);
            if (!moved && onNextChapter) onNextChapter();
          }
        } else if (
          e.key === 'ArrowUp' ||
          e.key === 'PageUp' ||
          (e.key === ' ' && e.shiftKey) ||
          e.key === 'k'
        ) {
          e.preventDefault();
          if (typography.layoutMode === 'paginated') {
            const moved = controllerRef.current?.prevPage();
            if (!moved && onPrevChapter) onPrevChapter();
          } else {
            const isLargeJump = e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
            const step = isLargeJump ? win.innerHeight * 0.8 : 160;
            const moved = controllerRef.current?.scrollUp(step);
            if (!moved && onPrevChapter) onPrevChapter();
          }
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          const moved = controllerRef.current?.nextPage();
          if (!moved && onNextChapter) onNextChapter();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const moved = controllerRef.current?.prevPage();
          if (!moved && onPrevChapter) onPrevChapter();
        } else if (e.key === 'Escape') {
          onToggleChrome();
        }
      };

      doc.addEventListener('keydown', handleIframeKeyDown);

      // 5. Touch swipe gesture detection (horizontal & vertical)
      doc.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches.length === 1) {
            const t = e.touches[0];
            touchStartRef.current = { x: t.clientX, y: t.clientY, time: performance.now() };
          }
        },
        { passive: true },
      );

      doc.addEventListener(
        'touchend',
        (e) => {
          if (!touchStartRef.current || e.changedTouches.length === 0) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;

          if (typography.layoutMode === 'paginated') {
            // Horizontal swipe
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
              if (dx < 0) {
                const moved = controllerRef.current?.nextPage();
                if (!moved && onNextChapter) onNextChapter();
              } else {
                const moved = controllerRef.current?.prevPage();
                if (!moved && onPrevChapter) onPrevChapter();
              }
            }
            // Vertical swipe in paginated mode: swipe up -> next, swipe down -> prev
            else if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) {
              if (dy < 0) {
                const moved = controllerRef.current?.nextPage();
                if (!moved && onNextChapter) onNextChapter();
              } else {
                const moved = controllerRef.current?.prevPage();
                if (!moved && onPrevChapter) onPrevChapter();
              }
            }
          } else {
            // In scrolled mode: pull up at bottom -> next chapter, pull down at top -> prev chapter
            if (dy < -60 && controllerRef.current?.isAtBottom()) {
              if (onNextChapter) onNextChapter();
            } else if (dy > 60 && controllerRef.current?.isAtTop()) {
              if (onPrevChapter) onPrevChapter();
            }
          }
        },
        { passive: true },
      );

      // 6. Selection change
      doc.addEventListener('selectionchange', () => {
        const sel = win.getSelection();
        if (!sel || sel.isCollapsed || !sel.toString().trim()) {
          onClearSelection();
          return;
        }

        if (sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          const text = sel.toString().trim();
          const anchor = rangeToTextAnchor(doc, range, spineIndex, spineIdref);
          const iframeRect = iframeRef.current?.getBoundingClientRect() || { left: 0, top: 0 };

          onTextSelect(
            text,
            anchor,
            iframeRect.left + rect.left + rect.width / 2,
            iframeRect.top + rect.top,
          );
        }
      });
    };

    const themeBg = THEME_STYLES[theme]?.bg || '#FAF8F5';

    return (
      <div
        style={{ backgroundColor: themeBg }}
        className="relative w-full h-full overflow-hidden select-none transition-colors duration-300"
      >
        <iframe
          ref={iframeRef}
          sandbox="allow-same-origin"
          referrerPolicy="no-referrer"
          title="EPUB Chapter Viewport"
          onLoad={handleIframeLoad}
          style={{ backgroundColor: themeBg }}
          className="w-full h-full border-none m-0 p-0 block"
        />
      </div>
    );
  },
);

ViewportIframe.displayName = 'ViewportIframe';
