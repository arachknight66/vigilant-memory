import { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react';
import type { AnnotationRecord, TextAnchor, ThemeName, TypographyProfile } from '../../types/domain';
import { ViewportController, THEME_STYLES, type PageTurnResult, type ViewportMetrics } from '../../engine/viewport';
import { syncChapterHighlights, type HighlightHitItem } from '../../engine/highlights';
import { isFootnoteLink, extractFootnoteContent, type FootnoteContent } from '../../engine/footnotes';
import { rangeToTextAnchor } from '../../engine/cfi';
import { ResourceLoader } from '../../engine/resource-loader';

export interface ViewportIframeHandle {
  scrollDown: (amount?: number) => boolean;
  scrollUp: (amount?: number) => boolean;
  turnPage: (direction: -1 | 1) => PageTurnResult;
  scrollToTop: () => void;
  scrollToBottom: () => void;
  flushPosition: () => void;
  getVisibleAnchor: () => TextAnchor | null;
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
  onContents: () => void;
  onReadyChange: (ready: boolean) => void;
  onTurn: (direction: -1 | 1) => void;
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
      onContents,
      onReadyChange,
      onTurn,
      onPrevChapter,
      onNextChapter,
    },
    ref,
  ) => {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const inputLayerRef = useRef<HTMLDivElement>(null);
    // WebKit drops every event listener on a frame that may not run scripts, so the
    // reader would ignore taps there. A transparent layer above the frame takes input instead.
    const [inputLayer, setInputLayer] = useState(false);
    const controllerRef = useRef<ViewportController | null>(null);
    const viewportCallbacks = useRef({ onMetricsChange, onPageTurn });
    viewportCallbacks.current = { onMetricsChange, onPageTurn };
    const [isLoaded, setIsLoaded] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [pageFailure, setPageFailure] = useState(false);
    const [scrolling, setScrolling] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const loadedSource = useRef<{ type: 'url' | 'srcdoc'; value: string } | null>(null);
    const flushScrollRef = useRef<() => void>(() => {});
    const handleScrollRef = useRef<() => void>(() => {});
    const hitMapRef = useRef(new Map<string, HighlightHitItem>());
    const chapterEvents = useRef<AbortController | null>(null);
    const readyCallback = useRef(onReadyChange);
    readyCallback.current = onReadyChange;
    const input = useRef({ onTurn, onPrevChapter, onNextChapter, annotations, activeSearchAnchor, theme, onFootnoteClick, onInternalLinkClick, onHighlightClick, onClearSelection, onTextSelect, onToggleChrome });
    input.current = { onTurn, onPrevChapter, onNextChapter, annotations, activeSearchAnchor, theme, onFootnoteClick, onInternalLinkClick, onHighlightClick, onClearSelection, onTextSelect, onToggleChrome };
    const layout = scrolling ? { ...typography, layoutMode: 'scrolled' as const } : typography;
    const currentLayout = useRef({ layout, theme });
    currentLayout.current = { layout, theme };
    const appliedLayout = useRef<{ typography: TypographyProfile; theme: ThemeName; scrolling: boolean } | null>(null);
    const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

    // Expose handle methods to parent
    useImperativeHandle(
      ref,
      () => ({
        scrollDown: (amt) => controllerRef.current?.scrollDown(amt) ?? false,
        scrollUp: (amt) => controllerRef.current?.scrollUp(amt) ?? false,
        turnPage: (direction) => controllerRef.current?.turnPage(direction) ?? 'blocked',
        scrollToTop: () => controllerRef.current?.scrollToTop(),
        scrollToBottom: () => controllerRef.current?.scrollToBottom(),
        getVisibleAnchor: () => controllerRef.current?.getVisibleAnchor() ?? null,
        flushPosition: () => { controllerRef.current?.flushPendingPosition(); flushScrollRef.current(); },
        isAtTop: () => controllerRef.current?.isAtTop() ?? true,
        isAtBottom: () => controllerRef.current?.isAtBottom() ?? true,
      }),
      [],
    );

    // Initialize controller
    useEffect(() => {
      if (!iframeRef.current) return;

      const controller = new ViewportController(iframeRef.current, {
        onPageFailure: () => setPageFailure(true),
        onMetricsChange: (metrics) => viewportCallbacks.current.onMetricsChange(metrics),
        onPageTurn: (anchor, chars) => viewportCallbacks.current.onPageTurn(anchor, chars),
      });
      controllerRef.current = controller;
      return () => { controller.flushPendingPosition(); flushScrollRef.current(); controllerRef.current = null; };
    }, []);

    useEffect(() => {
      const loader = new ResourceLoader();
      const request = new AbortController();
      let active = true;
      loadedSource.current = null;
      setIsLoaded(false);
      readyCallback.current(false);
      setLoadError(false);
      setPageFailure(false);
      setScrolling(false);
      touchStartRef.current = null;
      const iframe = iframeRef.current;
      if (!iframe) return;

      loader.loadChapterSource(bookId, chapterPath, request.signal).then((source) => {
        if (!active) return;
        loadedSource.current = source;
        controllerRef.current?.setSpineItem(spineIndex, spineIdref);
        if (source.type === 'url') {
          iframe.removeAttribute('srcdoc');
          iframe.src = source.value;
        } else {
          iframe.removeAttribute('src');
          iframe.srcdoc = source.value;
        }
      }).catch(() => { if (active) setLoadError(true); });

      return () => {
        controllerRef.current?.flushPendingPosition();
        active = false;
        request.abort();
        chapterEvents.current?.abort();
        loader.revokeAll();
      };
    }, [bookId, chapterPath, spineIndex, spineIdref, attempt]);

    // Synchronize highlights and styles whenever annotations, theme, or search anchor changes
    const refreshHighlights = useCallback(() => {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      if (!doc || !win) return;

      const isDark = theme === 'dark' || theme === 'oled';
      hitMapRef.current = syncChapterHighlights(win, doc, annotations, activeSearchAnchor, isDark);
    }, [annotations, activeSearchAnchor, theme]);

    // Handle iframe load
    const handleIframeLoad = () => {
      const iframe = iframeRef.current;
      const controller = controllerRef.current;
      if (!iframe || !controller) return;

      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      if (!doc || !win) return;

      const source = loadedSource.current;
      if (!source || (source.type === 'url' ? win.location.pathname !== source.value : win.location.href !== 'about:srcdoc')) return;
      if (!doc.body || doc.querySelector('parsererror')) {
        setLoadError(true);
        return;
      }

      chapterEvents.current?.abort();
      const lifetime = new AbortController();
      chapterEvents.current = lifetime;
      controller.applyTypography(layout, theme);
      appliedLayout.current = { typography, theme, scrolling };
      if (startAtBottom) controller.scrollToBottom();
      else if (targetAnchor) controller.navigateToAnchor(targetAnchor);
      else controller.goToPage(0);
      refreshHighlights();
      attachIframeListeners(doc, win, lifetime.signal);
      setIsLoaded(true);
      readyCallback.current(true);

      const refreshGeometry = () => {
        const config = input.current;
        hitMapRef.current = syncChapterHighlights(win, doc, config.annotations, config.activeSearchAnchor, ['dark', 'oled'].includes(config.theme));
      };
      let reflowFrame: number | null = null;
      const reflow = () => {
        if (reflowFrame !== null) return;
        reflowFrame = requestAnimationFrame(() => {
          reflowFrame = null;
          if (lifetime.signal.aborted) return;
          const anchor = controller.getActiveAnchor() ?? controller.getVisibleAnchor();
          const config = currentLayout.current;
          controller.applyTypography(config.layout, config.theme);
          if (anchor) controller.navigateToAnchor(anchor, false);
          refreshGeometry();
        });
      };
      lifetime.signal.addEventListener('abort', () => {
        if (reflowFrame !== null) cancelAnimationFrame(reflowFrame);
      }, { once: true });
      let width = iframe.clientWidth;
      let height = iframe.clientHeight;
      const observer = new ResizeObserver(() => {
        if (width === iframe.clientWidth && height === iframe.clientHeight) return;
        width = iframe.clientWidth;
        height = iframe.clientHeight;
        reflow();
      });
      observer.observe(iframe);
      lifetime.signal.addEventListener('abort', () => observer.disconnect(), { once: true });
      doc.fonts?.addEventListener('loadingdone', reflow, { signal: lifetime.signal });
      lifetime.signal.addEventListener('abort', () => doc.fonts?.removeEventListener('loadingdone', reflow), { once: true });
      const imageLoaded = (event: Event) => {
        if ((event.target as Element)?.localName === 'img') reflow();
      };
      doc.addEventListener('load', imageLoaded, { capture: true, signal: lifetime.signal });
      lifetime.signal.addEventListener('abort', () => doc.removeEventListener('load', imageLoaded, true), { once: true });

    };

    useEffect(() => {
      const controller = controllerRef.current;
      if (!isLoaded || !controller) return;
      const applied = appliedLayout.current;
      if (applied?.typography === typography && applied.theme === theme && applied.scrolling === scrolling) return;
      appliedLayout.current = { typography, theme, scrolling };
      const anchor = controller.getActiveAnchor() ?? controller.getVisibleAnchor();
      controller.applyTypography(currentLayout.current.layout, theme);
      if (anchor) controller.navigateToAnchor(anchor, false);
      refreshHighlights();
    }, [typography, theme, scrolling, isLoaded]);

    useEffect(() => {
      if (isLoaded) refreshHighlights();
    }, [isLoaded, refreshHighlights]);

    useEffect(() => {
      if (isLoaded && targetAnchor) {
        controllerRef.current?.navigateToAnchor(targetAnchor);
        refreshHighlights();
      }
    }, [targetAnchor, isLoaded]);

    // Attach touch, click, pointer, wheel, keyboard, and scroll listeners
    const attachIframeListeners = (doc: Document, win: Window, signal: AbortSignal) => {
      // Safari 14 ignores the signal listener option. Explicit removal also
      // releases chapter closures on those browsers when the chapter changes.
      let frameEventsWork = false;
      const probe = () => { frameEventsWork = true; };
      doc.addEventListener('vm-probe', probe);
      doc.dispatchEvent(new Event('vm-probe'));
      doc.removeEventListener('vm-probe', probe);
      const layer = frameEventsWork ? null : inputLayerRef.current;
      setInputLayer(!frameEventsWork);
      const listenDoc = <K extends keyof DocumentEventMap>(
        type: K,
        listener: (event: DocumentEventMap[K]) => void,
        options: AddEventListenerOptions = {},
      ) => {
        if (!layer) {
          doc.addEventListener(type, listener, options);
          signal.addEventListener('abort', () => doc.removeEventListener(type, listener, options), { once: true });
          return;
        }
        // The layer sits exactly over the frame, so its client coordinates are the frame's.
        const forward = (event: Event) => {
          const point = event as Partial<PointerEvent & TouchEvent>;
          const touch = point.changedTouches?.[0];
          const x = point.clientX ?? touch?.clientX;
          const y = point.clientY ?? touch?.clientY;
          const target = x === undefined || y === undefined ? null : doc.elementFromPoint(x, y);
          listener(new Proxy(event, {
            get: (real, key) => {
              if (key === 'target') return target ?? doc.body;
              const value = Reflect.get(real, key, real);
              return typeof value === 'function' ? value.bind(real) : value;
            },
          }) as DocumentEventMap[K]);
        };
        layer.addEventListener(type, forward, options);
        signal.addEventListener('abort', () => layer.removeEventListener(type, forward, options), { once: true });
      };
      if (layer) {
        // Neither scroll nor selection events arrive either; poll them cheaply.
        let last = '';
        const timer = setInterval(() => {
          const now = `${win.scrollX},${win.scrollY}`;
          if (now !== last) { last = now; handleScrollRef.current(); }
        }, 200);
        signal.addEventListener('abort', () => clearInterval(timer), { once: true });
      }
      // 1. Pointer / Click handling
      let pointerDownPos: { x: number; y: number; time: number } | null = null;

      listenDoc('pointerdown', (e) => {
        pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      }, { signal });

      listenDoc('click', async (event) => {
        const link = (event.target as Element | null)?.closest('a[href]') as HTMLAnchorElement | null;
        if (!link) return;
        event.preventDefault();
        if (win.getSelection()?.toString().trim()) return;
        const href = link.getAttribute('href');
        if (!href) return;
        if (isFootnoteLink(link)) {
          const footnote = await extractFootnoteContent(bookId, chapterPath, href);
          if (signal.aborted) return;
          if (footnote) {
            input.current.onFootnoteClick(footnote);
            return;
          }
        }
        input.current.onInternalLinkClick(href);
      }, { signal });

      listenDoc('pointerup', (e) => {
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
        if (dx >= 10 || dy >= 10 || dt >= 250) return;

        const target = e.target as HTMLElement | null;
        if (!target) return;

        if (target.closest('a[href]')) return;

        // Check if clicked an existing highlight
        const iframeRect = iframeRef.current?.getBoundingClientRect() || { left: 0, top: 0 };
        const hitMap = hitMapRef.current;
        for (const ann of input.current.annotations) {
          if (ann.deletedAt || ann.type === 'bookmark') continue;
          const item = hitMap.get(ann.id);
          if (item) {
            for (const r of item.rects) {
              if (
                e.clientX >= r.left &&
                e.clientX <= r.right &&
                e.clientY >= r.top &&
                e.clientY <= r.bottom
              ) {
                input.current.onHighlightClick(ann, iframeRect.left + e.clientX, iframeRect.top + e.clientY);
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
          input.current.onTurn(-1);
        } else if (tapX > width * 0.75) {
          // Next Page
          input.current.onTurn(1);
        } else {
          // Center: toggle chrome
          input.current.onToggleChrome();
        }
      }, { signal });

      // 2. Mouse Wheel and Trackpad scrolling
      let lastWheelTime = 0;
      let wheelAccumulator = 0;

      const handleWheel = (e: WheelEvent) => {
        const now = performance.now();
        if (controllerRef.current?.getLayoutMode() === 'paginated') {
          // Paginated: convert wheel into page turns
          e.preventDefault();
          wheelAccumulator += e.deltaY;

          if (Math.abs(wheelAccumulator) >= 30 && now - lastWheelTime > 200) {
            lastWheelTime = now;
            const isDown = wheelAccumulator > 0;
            wheelAccumulator = 0;

            if (isDown) {
              input.current.onTurn(1);
            } else {
              input.current.onTurn(-1);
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
              input.current.onNextChapter?.();
            }
          } else if (e.deltaY < 0 && controllerRef.current?.isAtTop()) {
            wheelAccumulator += e.deltaY;
            if (wheelAccumulator < -160 && now - lastWheelTime > 400) {
              lastWheelTime = now;
              wheelAccumulator = 0;
              input.current.onPrevChapter?.();
            }
          } else {
            wheelAccumulator = 0;
          }
        }
      };

      listenDoc('wheel', handleWheel, { passive: false, signal });

      // 3. Continuous Scroll listener (for scrolled mode progress & settle)
      let scrollDebounceTimer: ReturnType<typeof setTimeout> | null = null;
      let scrollFrame: number | null = null;
      const handleScroll = () => {
        if (scrollFrame === null) scrollFrame = requestAnimationFrame(() => {
          scrollFrame = null;
          const config = input.current;
          hitMapRef.current = syncChapterHighlights(win, doc, config.annotations, config.activeSearchAnchor, ['dark', 'oled'].includes(config.theme));
          if (controllerRef.current?.getLayoutMode() === 'scrolled') controllerRef.current.updateScrolledMetrics();
        });
        if (controllerRef.current?.getLayoutMode() !== 'scrolled') return;
        if (scrollDebounceTimer) clearTimeout(scrollDebounceTimer);
        scrollDebounceTimer = setTimeout(() => {
          scrollDebounceTimer = null;
          controllerRef.current?.recordPageTurnAnchor();
        }, 250);
      };

      const flushScroll = () => {
        if (scrollDebounceTimer) {
          clearTimeout(scrollDebounceTimer);
          scrollDebounceTimer = null;
          controllerRef.current?.recordPageTurnAnchor();
        }
      };
      flushScrollRef.current = flushScroll;
      signal.addEventListener('abort', () => {
        if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
        flushScroll();
        if (flushScrollRef.current === flushScroll) flushScrollRef.current = () => {};
      }, { once: true });
      const flushOnHidden = () => {
        if (!document.hidden) return;
        controllerRef.current?.flushPendingPosition();
        flushScroll();
      };
      document.addEventListener('visibilitychange', flushOnHidden);
      signal.addEventListener('abort', () => document.removeEventListener('visibilitychange', flushOnHidden), { once: true });
      handleScrollRef.current = handleScroll;
      win.addEventListener('scroll', handleScroll, { passive: true, signal });
      signal.addEventListener('abort', () => win.removeEventListener('scroll', handleScroll), { once: true });

      // 4. Keyboard Navigation inside iframe
      const handleIframeKeyDown = (e: KeyboardEvent) => {
        if ((e.target as HTMLElement)?.closest('input, textarea, button, a, [contenteditable]')) return;
        if (e.key === 'Escape' || e.key.toLowerCase() === 'm') {
          input.current.onToggleChrome();
          return;
        }
        const previous = ['ArrowLeft', 'ArrowUp', 'PageUp', 'k'].includes(e.key) || (e.key === ' ' && e.shiftKey);
        const next = ['ArrowRight', 'ArrowDown', 'PageDown', 'j'].includes(e.key) || e.key === ' ';
        if (!previous && !next) return;
        e.preventDefault();
        input.current.onTurn(previous ? -1 : 1);
      };
      listenDoc('keydown', handleIframeKeyDown, { signal });

      // 5. Touch swipe gesture detection (horizontal & vertical)
      listenDoc(
        'touchstart',
        (e) => {
          if (e.touches.length !== 1) touchStartRef.current = null;
          else {
            const t = e.touches[0];
            touchStartRef.current = { x: t.clientX, y: t.clientY, time: performance.now() };
          }
        },
        { passive: true, signal },
      );

      listenDoc('touchcancel', () => { touchStartRef.current = null; }, { signal });

      listenDoc(
        'touchend',
        (e) => {
          if (!touchStartRef.current || e.changedTouches.length === 0) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;

          if (controllerRef.current?.getLayoutMode() === 'paginated') {
            if (!win.getSelection()?.isCollapsed && win.getSelection()?.toString()) return;
            if (Math.abs(dx) > 45 && Math.abs(dx) > 2 * Math.abs(dy)) {
              input.current.onTurn(dx < 0 ? 1 : -1);
            }
          } else {
            // In scrolled mode: pull up at bottom -> next chapter, pull down at top -> prev chapter
            if (dy < -60 && controllerRef.current?.isAtBottom()) {
              input.current.onNextChapter?.();
            } else if (dy > 60 && controllerRef.current?.isAtTop()) {
              input.current.onPrevChapter?.();
            }
          }
        },
        { passive: true, signal },
      );

      // 6. Selection change
      listenDoc('selectionchange', () => {
        const sel = win.getSelection();
        if (!sel || sel.isCollapsed || !sel.toString().trim()) {
          input.current.onClearSelection();
          return;
        }

        if (sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          const text = sel.toString().trim();
          const anchor = rangeToTextAnchor(doc, range, spineIndex, spineIdref);
          const iframeRect = iframeRef.current?.getBoundingClientRect() || { left: 0, top: 0 };

          input.current.onTextSelect(
            text,
            anchor,
            iframeRect.left + rect.left + rect.width / 2,
            iframeRect.top + rect.top,
          );
        }
      }, { signal });
    };

    const themeBg = THEME_STYLES[theme]?.bg || '#FAF8F5';

    return (
      <div
        style={{ backgroundColor: themeBg }}
        className="relative w-full h-full overflow-hidden select-none transition-colors duration-300"
      >
        {!isLoaded && !loadError && (
          <div role="status" className="absolute inset-0 z-10 grid place-content-center bg-inherit text-stone-600 dark:text-stone-300">
            Loading chapter…
          </div>
        )}
        {loadError && (
          <div role="alert" className="absolute inset-0 z-10 grid place-content-center gap-2 bg-inherit text-center">
            <p>This chapter is unavailable.</p>
            <button onClick={() => setAttempt((value) => value + 1)}>Retry</button>
            <button onClick={onContents}>Contents</button>
          </div>
        )}
        {pageFailure && !scrolling && (
          <div role="status" className="absolute inset-x-3 bottom-3 z-10 rounded bg-stone-100 p-3 text-stone-900">
            <p>This chapter could not turn the page.</p>
            <button className="min-h-11 mr-4 underline" onClick={() => {
              setPageFailure(false);
              const controller = controllerRef.current;
              const anchor = controller?.getActiveAnchor();
              controller?.applyTypography(typography, theme);
              if (anchor) controller?.navigateToAnchor(anchor, false);
            }}>Retry pages</button>
            <button className="min-h-11 underline" onClick={() => setScrolling(true)}>Read by scrolling</button>
          </div>
        )}
        <iframe
          ref={iframeRef}
          sandbox="allow-same-origin"
          referrerPolicy="no-referrer"
          title="EPUB Chapter Viewport"
          onLoad={handleIframeLoad}
          style={{ backgroundColor: themeBg }}
          className="w-full h-full border-none m-0 p-0 block"
        />
        <div
          ref={inputLayerRef}
          aria-hidden="true"
          className="absolute inset-0"
          style={{ display: inputLayer ? 'block' : 'none', touchAction: 'none' }}
        />
      </div>
    );
  },
);

ViewportIframe.displayName = 'ViewportIframe';
