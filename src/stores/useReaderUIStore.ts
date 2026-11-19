import { create } from 'zustand';
import type { FootnoteContent } from '../engine/footnotes';
import type { DeviceReadingStateRecord, TextAnchor } from '../types/domain';

export type ReaderDrawerType = 'none' | 'toc' | 'typography' | 'annotations' | 'search';

export interface SelectionToolbarState {
  x: number;
  y: number;
  selectedText: string;
  anchor: TextAnchor;
}

export interface DictionaryPopoverState {
  word: string;
  x: number;
  y: number;
  contextSentence: string;
  anchor: TextAnchor;
}

export interface WhispersyncPromptState {
  remoteState: DeviceReadingStateRecord;
  bookTitle: string;
}

export interface ReaderUIState {
  // Chrome visibility
  isChromeVisible: boolean;
  activeDrawer: ReaderDrawerType;

  // Popovers
  activeFootnote: FootnoteContent | null;
  selectionToolbar: SelectionToolbarState | null;
  dictionaryPopover: DictionaryPopoverState | null;
  whispersyncPrompt: WhispersyncPromptState | null;

  // Viewport / Reading metrics
  currentChapterTitle: string;
  currentChapterPage: number;
  totalChapterPages: number;
  currentGlobalLocation: number;
  totalGlobalLocations: number;
  progressPercentage: number;

  // Navigation Back-Stack
  canGoBack: boolean;
  canGoForward: boolean;
  backStackLabel: string | null;

  // Actions
  toggleChrome: () => void;
  setChromeVisible: (visible: boolean) => void;
  setActiveDrawer: (drawer: ReaderDrawerType) => void;
  setActiveFootnote: (fn: FootnoteContent | null) => void;
  setSelectionToolbar: (st: SelectionToolbarState | null) => void;
  setDictionaryPopover: (dp: DictionaryPopoverState | null) => void;
  setWhispersyncPrompt: (prompt: WhispersyncPromptState | null) => void;
  updateMetrics: (metrics: {
    currentChapterTitle?: string;
    currentChapterPage?: number;
    totalChapterPages?: number;
    currentGlobalLocation?: number;
    totalGlobalLocations?: number;
    progressPercentage?: number;
    canGoBack?: boolean;
    canGoForward?: boolean;
    backStackLabel?: string | null;
  }) => void;
  closeAllDrawersAndPopovers: () => void;
}

export const useReaderUIStore = create<ReaderUIState>((set) => ({
  isChromeVisible: false,
  activeDrawer: 'none',

  activeFootnote: null,
  selectionToolbar: null,
  dictionaryPopover: null,
  whispersyncPrompt: null,

  currentChapterTitle: '',
  currentChapterPage: 0,
  totalChapterPages: 1,
  currentGlobalLocation: 1,
  totalGlobalLocations: 1,
  progressPercentage: 0,

  canGoBack: false,
  canGoForward: false,
  backStackLabel: null,

  toggleChrome: () => set((state) => ({ isChromeVisible: !state.isChromeVisible })),
  setChromeVisible: (visible) => set({ isChromeVisible: visible }),
  setActiveDrawer: (drawer) =>
    set({
      activeDrawer: drawer,
      activeFootnote: null,
      selectionToolbar: null,
      dictionaryPopover: null,
    }),
  setActiveFootnote: (fn) => set({ activeFootnote: fn }),
  setSelectionToolbar: (st) => set({ selectionToolbar: st }),
  setDictionaryPopover: (dp) => set({ dictionaryPopover: dp }),
  setWhispersyncPrompt: (prompt) => set({ whispersyncPrompt: prompt }),
  updateMetrics: (metrics) => set((state) => ({ ...state, ...metrics })),
  closeAllDrawersAndPopovers: () =>
    set({
      activeDrawer: 'none',
      activeFootnote: null,
      selectionToolbar: null,
      dictionaryPopover: null,
    }),
}));
