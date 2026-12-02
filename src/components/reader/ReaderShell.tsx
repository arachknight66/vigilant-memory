import { playReaderSound } from '../../audio/reader-sounds';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import type { HighlightColor, TextAnchor, ThemeName, TypographyProfile } from '../../types/domain';
import { useReaderUIStore } from '../../stores/useReaderUIStore';
import { NavigationBackStack, type BackStackEntry } from '../../engine/footnotes';
import { offsetToGlobalLocation } from '../../engine/locations';
import { ReadingHeartbeatTracker } from '../../engine/heartbeat';
import { ReadingStateRepository } from '../../db/repositories/ReadingStateRepository';
import { AnnotationRepository } from '../../db/repositories/AnnotationRepository';
import { SessionRepository } from '../../db/repositories/SessionRepository';
import {
  PreferenceRepository,
  DEFAULT_DESKTOP_TYPOGRAPHY,
  DEFAULT_MOBILE_TYPOGRAPHY,
} from '../../db/repositories/PreferenceRepository';
import { THEME_STYLES, type ViewportMetrics } from '../../engine/viewport';
import type { SearchHit } from '../../engine/search-engine';

import { ViewportIframe, type ViewportIframeHandle } from './ViewportIframe';
import { ReaderHeader } from './ReaderHeader';
import { ReaderFooter } from './ReaderFooter';
import { SelectionToolbar } from './SelectionToolbar';
import { FootnotePopover } from './FootnotePopover';
import { DictionaryPopover } from './DictionaryPopover';
import { WhispersyncBanner } from './WhispersyncBanner';
import { TypographyDrawer } from './TypographyDrawer';
import { TocDrawer } from './TocDrawer';
import { AnnotationsDrawer } from './AnnotationsDrawer';
import { SearchDrawer } from './SearchDrawer';
import { KeyboardShortcutsModal } from '../common/KeyboardShortcutsModal';

interface ReaderShellProps {
  bookId: string;
  initialAnchor?: TextAnchor;
  onExit: () => void;
}

export const ReaderShell: React.FC<ReaderShellProps> = ({ bookId, initialAnchor, onExit }) => {
  const book = useLiveQuery(() => db.books.get(bookId), [bookId]);
  const annotations = useLiveQuery(
    () => db.annotations.where('bookId').equals(bookId).toArray(),
    [bookId],
  ) || [];
  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(book?.userId), [book?.userId]);

  // UI Store
  const {
    isChromeVisible,
    activeDrawer,
    activeFootnote,
    selectionToolbar,
    dictionaryPopover,
    whispersyncPrompt,
    toggleChrome,
    setChromeVisible,
    setActiveDrawer,
    setActiveFootnote,
    setSelectionToolbar,
    setDictionaryPopover,
    setWhispersyncPrompt,
    closeAllDrawersAndPopovers,
  } = useReaderUIStore();

  // Navigation state
  const [currentSpineIndex, setCurrentSpineIndex] = useState<number>(0);
  const [targetAnchor, setTargetAnchor] = useState<TextAnchor | null>(null);
  const [startAtBottom, setStartAtBottom] = useState<boolean>(false);
  const [activeSearchAnchor, setActiveSearchAnchor] = useState<TextAnchor | null>(null);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [chapterReady, setChapterReady] = useState(false);
  const [metrics, setMetrics] = useState<ViewportMetrics>({
    currentPage: 0,
    totalPages: 1,
    scrollWidth: 0,
    viewportWidth: 0,
    columnStride: 0,
  });

  useEffect(() => { setChromeVisible(false); }, [bookId, setChromeVisible]);

  const viewportRef = useRef<ViewportIframeHandle>(null);
  const backStackRef = useRef<NavigationBackStack>(new NavigationBackStack());
  const heartbeatRef = useRef<ReadingHeartbeatTracker | null>(null);

  // Determine current chapter spine item
  const spineItem = book?.spine[currentSpineIndex];
  const chapterPath = spineItem?.href || '';
  const chapterTitle =
    book?.toc.find((t) => t.href.includes(chapterPath))?.label ||
    book?.title ||
    `Chapter ${currentSpineIndex + 1}`;

  // Current global location calculation from locationMap
  const totalLocations = book?.totalLocations || 1;
  const locEntry = book?.locationMap?.find((l) => l.spineIndex === currentSpineIndex);
  const startLoc = locEntry?.startLocation || 1;
  const endLoc = locEntry?.endLocation || 1;

  const currentGlobalLocation = Math.min(
    totalLocations,
    Math.max(
      1,
      Math.round(
        startLoc +
          (metrics.totalPages > 1
            ? (endLoc - startLoc) * (metrics.currentPage / (metrics.totalPages - 1))
            : 0),
      ),
    ),
  );
  const progressPercentage = Math.min(
    100,
    Math.max(0, Math.round((currentGlobalLocation / totalLocations) * 100)),
  );

  const sessionLocation = useRef(currentGlobalLocation);
  sessionLocation.current = currentGlobalLocation;

  // Initialize reading position and heartbeat tracker
  useEffect(() => {
    if (!book) return;

    // Set initial spine index if book has canonical position
    const resumeAnchor = initialAnchor || book.canonicalPosition?.anchor;
    if (resumeAnchor) {
      setCurrentSpineIndex(resumeAnchor.spineIndex);
      setTargetAnchor(resumeAnchor);
    }

    // Start reading heartbeat
    const sessionStartLocation = currentGlobalLocation;
    const tracker = new ReadingHeartbeatTracker();
    heartbeatRef.current = tracker;

    // Whispersync check
    const deviceId = localStorage.getItem('__vm_device_id') || 'browser';
    ReadingStateRepository.getRemoteDeviceStates(book.userId, book.id, deviceId).then((remoteStates) => {
      if (remoteStates.length > 0) {
        const latest = remoteStates.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        )[0];
        if (Math.abs(latest.globalLocation - currentGlobalLocation) > 1) {
          setWhispersyncPrompt({
            remoteState: latest,
            bookTitle: book.title,
          });
        }
      }
    });

    const handleVisibility = () => {
      tracker.onVisibilityChanged(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      // Flush session on exit
      if (heartbeatRef.current) {
        const session = heartbeatRef.current.finalizeSession(
          book.userId,
          book.id,
          deviceId,
          sessionStartLocation,
          sessionLocation.current,
        );
        if (session) {
          SessionRepository.recordSession(session).catch(console.error);
        }
      }
    };
  }, [book?.id]);

  // Save reading position when page turns
  const handlePageTurn = useCallback(
    (anchor: TextAnchor, visibleChars: number) => {
      if (!book) return;

      heartbeatRef.current?.onPageSettled(visibleChars);

      const position = offsetToGlobalLocation(anchor.spineIndex, anchor.startCharOffset, book.locationMap);
      sessionLocation.current = position.globalLocation;
      const href = book.spine[anchor.spineIndex]?.href;
      const positionChapterTitle = book.toc.find((item) => href && item.href.includes(href))?.label || book.title;
      const deviceId = localStorage.getItem('__vm_device_id') || 'browser';
      ReadingStateRepository.savePosition({
        userId: book.userId,
        bookId: book.id,
        deviceId,
        deviceName: navigator.userAgent.includes('Mobile') ? 'Mobile Web' : 'Desktop Browser',
        anchor,
        globalLocation: position.globalLocation,
        progressPercentage: position.progressPercentage,
        chapterTitle: positionChapterTitle,
      }).catch(console.error);
    },
    [book],
  );

  // Check if current page is bookmarked
  const isBookmarked = annotations.some(
    (a) =>
      !a.deletedAt &&
      a.type === 'bookmark' &&
      a.spineIndex === currentSpineIndex &&
      Math.abs(a.globalLocation - currentGlobalLocation) < 2,
  );

  // Bookmark toggle
  const handleToggleBookmark = async () => {
    if (!book) return;

    if (isBookmarked) {
      const existing = annotations.find(
        (a) =>
          !a.deletedAt &&
          a.type === 'bookmark' &&
          a.spineIndex === currentSpineIndex &&
          Math.abs(a.globalLocation - currentGlobalLocation) < 2,
      );
      if (existing) {
        await AnnotationRepository.delete(existing.id);
      }
    } else {
      const anchor = viewportRef.current?.getVisibleAnchor() ?? targetAnchor;
      if (!anchor) return;

      await AnnotationRepository.create({
        userId: book.userId,
        bookId: book.id,
        spineIndex: currentSpineIndex,
        type: 'bookmark',
        color: null,
        note: null,
        chapterTitle,
        globalLocation: currentGlobalLocation,
        anchor,
      });
    }
    playReaderSound('bookmark');
  };

  // Internal link navigation
  const handleInternalLink = (href: string) => {
    if (!book) return;
    const [pathPart, fragment] = href.split('#');

    // Find spine item matching pathPart
    const targetIdx = book.spine.findIndex(
      (s) => s.href === pathPart || s.href.endsWith(pathPart) || pathPart.endsWith(s.href),
    );

    if (targetIdx !== -1) {
      // Push current location onto back-stack
      const currentEntry: BackStackEntry = {
        anchor: (viewportRef.current?.getVisibleAnchor() ?? targetAnchor) || {
          cfi: '',
          spineIndex: currentSpineIndex,
          startCharOffset: 0,
          endCharOffset: 0,
          quote: { exact: '', prefix: '', suffix: '' },
        },
        label: `Loc ${currentGlobalLocation}`,
        chapterTitle,
      };
      backStackRef.current.push(currentEntry);

      setCurrentSpineIndex(targetIdx);
      if (fragment) {
        setTargetAnchor({
          cfi: '',
          spineIndex: targetIdx,
          startCharOffset: 0,
          endCharOffset: 0,
          quote: { exact: '', prefix: '', suffix: '' },
        });
      }
    }
  };

  // Back-Stack navigation
  const handlePopBack = () => {
    const currentEntry: BackStackEntry = {
      anchor: (viewportRef.current?.getVisibleAnchor() ?? targetAnchor) || {
        cfi: '',
        spineIndex: currentSpineIndex,
        startCharOffset: 0,
        endCharOffset: 0,
        quote: { exact: '', prefix: '', suffix: '' },
      },
      label: `Loc ${currentGlobalLocation}`,
      chapterTitle,
    };

    const prev = backStackRef.current.popBack(currentEntry);
    if (prev) {
      setCurrentSpineIndex(prev.anchor.spineIndex);
      setTargetAnchor(prev.anchor);
    }
  };

  const handlePopForward = () => {
    const currentEntry: BackStackEntry = {
      anchor: (viewportRef.current?.getVisibleAnchor() ?? targetAnchor) || {
        cfi: '',
        spineIndex: currentSpineIndex,
        startCharOffset: 0,
        endCharOffset: 0,
        quote: { exact: '', prefix: '', suffix: '' },
      },
      label: `Loc ${currentGlobalLocation}`,
      chapterTitle,
    };

    const next = backStackRef.current.popForward(currentEntry);
    if (next) {
      setCurrentSpineIndex(next.anchor.spineIndex);
      setTargetAnchor(next.anchor);
    }
  };

  // Scrubber jump
  const handleLocationScrub = (loc: number) => {
    if (!book) return;
    const targetSpine = book.locationMap?.find(
      (s) => loc >= s.startLocation && loc <= s.endLocation,
    );
    if (targetSpine) {
      // Push back-stack
      backStackRef.current.push({
        anchor: (viewportRef.current?.getVisibleAnchor() ?? targetAnchor) || {
          cfi: '',
          spineIndex: currentSpineIndex,
          startCharOffset: 0,
          endCharOffset: 0,
          quote: { exact: '', prefix: '', suffix: '' },
        },
        label: `Loc ${currentGlobalLocation}`,
        chapterTitle,
      });

      setCurrentSpineIndex(targetSpine.spineIndex);
    }
  };

  // Search hit navigation
  const handleSelectSearchHit = (hit: SearchHit) => {
    setActiveDrawer('none');
    setActiveSearchAnchor(hit.anchor);
    setCurrentSpineIndex(hit.spineIndex);
    setTargetAnchor(hit.anchor);
  };

  // Highlight creation / note editing
  const handleSelectHighlightColor = async (color: HighlightColor) => {
    if (!book || !selectionToolbar) return;

    await AnnotationRepository.create({
      userId: book.userId,
      bookId: book.id,
      spineIndex: currentSpineIndex,
      type: 'highlight',
      color,
      note: null,
      chapterTitle,
      globalLocation: currentGlobalLocation,
      anchor: selectionToolbar.anchor,
    });

    setSelectionToolbar(null);
  };

  const handleSaveNote = async (note: string) => {
    if (!book || !selectionToolbar) return;

    await AnnotationRepository.create({
      userId: book.userId,
      bookId: book.id,
      spineIndex: currentSpineIndex,
      type: 'note',
      color: 'yellow',
      note,
      chapterTitle,
      globalLocation: currentGlobalLocation,
      anchor: selectionToolbar.anchor,
    });

    setSelectionToolbar(null);
  };

  const changeChapter = (direction: -1 | 1) => {
    const spine = book?.spine;
    const index = currentSpineIndex + direction;
    if (!spine || index < 0 || index >= spine.length) return;
    setChapterReady(false);
    setCurrentSpineIndex(index);
    setTargetAnchor(null);
    setStartAtBottom(direction === -1);
    playReaderSound('page');
  };

  const turnPage = (direction: -1 | 1) => {
    if (!chapterReady || !viewportRef.current) return;
    const result = viewportRef.current.turnPage(direction);
    if (result === 'boundary') changeChapter(direction);
    else if (result === 'moved' && currentTypography.layoutMode === 'paginated') playReaderSound('page');
  };

  // Keyboard navigation shortcuts (ADR-012, UX Spec)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If typing in input, ignore unless Escape is pressed to dismiss drawer/popover
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        if (e.key === 'Escape') {
          closeAllDrawersAndPopovers();
        }
        return;
      }

      // Help Modal: '?' or Shift + '/'
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
        return;
      }

      switch (e.key) {
        case 'Escape':
          if (showShortcuts) {
            setShowShortcuts(false);
          } else if (activeDrawer !== 'none' || selectionToolbar || dictionaryPopover || activeFootnote) {
            closeAllDrawersAndPopovers();
          } else {
            viewportRef.current?.flushPosition();
            onExit();
          }
          break;
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
        case 'j':
        case 'J':
        case 'ArrowRight':
          if ((e.target as HTMLElement)?.closest('button, a, [contenteditable]')) break;
          e.preventDefault();
          turnPage(e.key === ' ' && e.shiftKey ? -1 : 1);
          break;
        case 'ArrowUp':
        case 'PageUp':
        case 'k':
        case 'K':
        case 'ArrowLeft':
          e.preventDefault();
          turnPage(-1);
          break;
        case 'm':
        case 'M':
          toggleChrome();
          break;
        case '[':
          e.preventDefault();
          if (currentSpineIndex > 0) {
            setCurrentSpineIndex(currentSpineIndex - 1);
            setTargetAnchor(null);
            setStartAtBottom(false);
          }
          break;
        case ']':
          e.preventDefault();
          if (currentSpineIndex < (book?.spine.length || 0) - 1) {
            setCurrentSpineIndex(currentSpineIndex + 1);
            setTargetAnchor(null);
            setStartAtBottom(false);
          }
          break;
        case 'Home':
          e.preventDefault();
          viewportRef.current?.scrollToTop();
          break;
        case 'End':
          e.preventDefault();
          viewportRef.current?.scrollToBottom();
          break;
        case 'b':
        case 'B':
          handleToggleBookmark();
          break;
        case 't':
        case 'T':
          setActiveDrawer(activeDrawer === 'toc' ? 'none' : 'toc');
          break;
        case 'a':
        case 'A':
          setActiveDrawer(activeDrawer === 'typography' ? 'none' : 'typography');
          break;
        case 'n':
        case 'N':
          setActiveDrawer(activeDrawer === 'annotations' ? 'none' : 'annotations');
          break;
        case 'f':
        case 'F':
          setActiveDrawer(activeDrawer === 'search' ? 'none' : 'search');
          break;
        case 'Backspace':
          if (backStackRef.current.canGoBack()) {
            handlePopBack();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  if (!book) {
    return (
      <div className="h-screen flex items-center justify-center bg-stone-100 dark:bg-stone-900 text-stone-500">
        Loading book...
      </div>
    );
  }

  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
  const currentTypography: TypographyProfile = preferences
    ? isDesktop
      ? preferences.typographyDesktop
      : preferences.typographyMobile
    : isDesktop
      ? DEFAULT_DESKTOP_TYPOGRAPHY
      : DEFAULT_MOBILE_TYPOGRAPHY;

  const theme: ThemeName = preferences?.theme || 'sepia';

  return (
    <div
      data-theme={theme}
      style={{ backgroundColor: THEME_STYLES[theme]?.bg || '#FAF8F5' }}
      className="dogear-reader relative w-screen h-dvh overflow-hidden font-serif select-none"
    >
      {/* Top Header Chrome */}
      <ReaderHeader
        bookTitle={book.title}
        chapterTitle={chapterTitle}
        isChromeVisible={isChromeVisible}
        isBookmarked={isBookmarked}
        activeDrawer={activeDrawer}
        onBackToLibrary={() => { viewportRef.current?.flushPosition(); onExit(); }}
        onToggleBookmark={handleToggleBookmark}
        onOpenDrawer={setActiveDrawer}
      />

      {/* Whispersync Conflict Banner */}
      {whispersyncPrompt && (
        <div className="fixed top-16 inset-x-0 z-40 max-w-lg mx-auto">
          <WhispersyncBanner
            remoteState={whispersyncPrompt.remoteState}
            onJump={() => {
              backStackRef.current.push({
                anchor: (viewportRef.current?.getVisibleAnchor() ?? targetAnchor) || {
                  cfi: '',
                  spineIndex: currentSpineIndex,
                  startCharOffset: 0,
                  endCharOffset: 0,
                  quote: { exact: '', prefix: '', suffix: '' },
                },
                label: `Loc ${currentGlobalLocation}`,
                chapterTitle,
              });

              setCurrentSpineIndex(whispersyncPrompt.remoteState.anchor.spineIndex);
              setTargetAnchor(whispersyncPrompt.remoteState.anchor);
              setWhispersyncPrompt(null);
            }}
            onDismiss={() => setWhispersyncPrompt(null)}
          />
        </div>
      )}

      {/* Main Viewport Iframe */}
      <main className="w-full h-full pt-[calc(3.5rem+env(safe-area-inset-top,0px))] pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
        <ViewportIframe
          ref={viewportRef}
          bookId={book.id}
          chapterPath={chapterPath}
          spineIndex={currentSpineIndex}
          spineIdref={spineItem?.idref || ''}
          typography={currentTypography}
          theme={theme}
          annotations={annotations}
          activeSearchAnchor={activeSearchAnchor}
          targetAnchor={targetAnchor}
          startAtBottom={startAtBottom}
          onMetricsChange={setMetrics}
          onPageTurn={handlePageTurn}
          onToggleChrome={toggleChrome}
          onFootnoteClick={setActiveFootnote}
          onInternalLinkClick={handleInternalLink}
          onHighlightClick={(ann, x, y) => {
            setSelectionToolbar({
              x,
              y,
              selectedText: ann.anchor.quote.exact,
              anchor: ann.anchor,
            });
          }}
          onTextSelect={(text, anchor, x, y) => {
            setSelectionToolbar({
              x,
              y,
              selectedText: text,
              anchor,
            });
          }}
          onClearSelection={() => {
            setSelectionToolbar(null);
          }}
          onTurn={turnPage}
          onReadyChange={setChapterReady}
          onContents={() => setActiveDrawer('toc')}
          onPrevChapter={() => changeChapter(-1)}
          onNextChapter={() => changeChapter(1)}
        />
      </main>

      {/* Bottom Footer Chrome */}
      <ReaderFooter
        chapterTitle={chapterTitle}
        currentPage={metrics.currentPage}
        totalPages={metrics.totalPages}
        currentLocation={currentGlobalLocation}
        totalLocations={totalLocations}
        progressPercentage={progressPercentage}
        isChromeVisible={isChromeVisible}
        canGoBack={backStackRef.current.canGoBack()}
        canGoForward={backStackRef.current.canGoForward()}
        backStackLabel={backStackRef.current.peek()?.label || null}
        onPopBack={handlePopBack}
        onPopForward={handlePopForward}
        onLocationScrub={handleLocationScrub}
        onPrevious={() => turnPage(-1)}
        onNext={() => turnPage(1)}
        onContents={() => setActiveDrawer('toc')}
        onReveal={() => setChromeVisible(true)}
        canPrevious={chapterReady && (currentSpineIndex > 0 || metrics.currentPage > 0)}
        canNext={chapterReady && (currentSpineIndex < book.spine.length - 1 || metrics.currentPage < metrics.totalPages - 1)}
      />

      {/* Popovers */}
      {selectionToolbar && (
        <SelectionToolbar
          x={selectionToolbar.x}
          y={selectionToolbar.y}
          selectedText={selectionToolbar.selectedText}
          onSelectColor={handleSelectHighlightColor}
          onSaveNote={handleSaveNote}
          onDefine={() => {
            setDictionaryPopover({
              word: selectionToolbar.selectedText,
              x: selectionToolbar.x,
              y: selectionToolbar.y,
              contextSentence: selectionToolbar.anchor.quote.exact,
              anchor: selectionToolbar.anchor,
            });
            setSelectionToolbar(null);
          }}
          onClose={() => setSelectionToolbar(null)}
        />
      )}

      {dictionaryPopover && (
        <DictionaryPopover
          word={dictionaryPopover.word}
          x={dictionaryPopover.x}
          y={dictionaryPopover.y}
          contextSentence={dictionaryPopover.contextSentence}
          onClose={() => setDictionaryPopover(null)}
        />
      )}

      {activeFootnote && (
        <FootnotePopover
          footnote={activeFootnote}
          onClose={() => setActiveFootnote(null)}
        />
      )}

      {/* Drawers */}
      {activeDrawer === 'typography' && <TypographyDrawer
        isOpen={activeDrawer === 'typography'}
        theme={theme}
        typography={currentTypography}
        onClose={() => setActiveDrawer('none')}
        onThemeChange={(newTheme) => {
          PreferenceRepository.updateTheme(book.userId, newTheme).catch(console.error);
        }}
        onTypographyChange={(newTypo) => {
          PreferenceRepository.updateTypography(book.userId, isDesktop, newTypo).catch(console.error);
        }}
      />}

      {activeDrawer === 'toc' && <TocDrawer
        isOpen={activeDrawer === 'toc'}
        toc={book.toc}
        currentChapterHref={chapterPath}
        onSelectChapter={handleInternalLink}
        onClose={() => setActiveDrawer('none')}
      />}

      {activeDrawer === 'annotations' && <AnnotationsDrawer
        isOpen={activeDrawer === 'annotations'}
        bookTitle={book.title}
        annotations={annotations}
        onJumpToAnchor={(anchor) => {
          setActiveDrawer('none');
          setCurrentSpineIndex(anchor.spineIndex);
          setTargetAnchor(anchor);
        }}
        onDeleteAnnotation={(id) => {
          AnnotationRepository.delete(id).catch(console.error);
        }}
        onClose={() => setActiveDrawer('none')}
      />}

      {activeDrawer === 'search' && <SearchDrawer
        isOpen={activeDrawer === 'search'}
        bookId={book.id}
        onSelectHit={handleSelectSearchHit}
        onClose={() => setActiveDrawer('none')}
      />}

      {showShortcuts && <KeyboardShortcutsModal
        isOpen={showShortcuts}
        onClose={() => setShowShortcuts(false)}
        context="reader"
      />}
    </div>
  );
};
