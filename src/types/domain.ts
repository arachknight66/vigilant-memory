/**
 * Shared domain contracts (docs/DATABASE.md §1–2).
 */
import type { StoredBytes } from '../db/stored-bytes';

export interface TextQuoteSelector {
  exact: string;
  prefix: string;
  suffix: string;
}

/** Dual-Anchor payload (ADR-004). */
export interface TextAnchor {
  cfi: string;
  spineIndex: number;
  startCharOffset: number;
  endCharOffset: number;
  quote: TextQuoteSelector;
}

export interface SpineItem {
  index: number;
  idref: string;
  href: string;
  mediaType: string;
  linear: boolean;
}

export interface TocItem {
  id: string;
  label: string;
  href: string;
  /** Spine index resolved from href, or -1 when it cannot be resolved. */
  spineIndex: number;
  /** Fragment identifier inside the spine document (without '#'). */
  fragment: string | null;
  children: TocItem[];
}

export interface SpineLocationEntry {
  spineIndex: number;
  idref: string;
  href: string;
  charLength: number;
  cumulativeStartChar: number;
  startLocation: number;
  endLocation: number;
}

export interface MetadataOverrides {
  title?: string;
  author?: string;
  series?: string;
  seriesIndex?: number | null;
  language?: string;
  tags?: string[];
}

export type ReadingStatus = 'unread' | 'reading' | 'completed';
export type CloudSyncStatus = 'local_only' | 'pending_upload' | 'synced';

export interface CanonicalPosition {
  anchor: TextAnchor;
  globalLocation: number;
  progressPercentage: number;
  chapterTitle: string;
  deviceId: string;
  deviceName: string;
  updatedAt: string;
  hlc: string;
}

export interface LocalBookRecord {
  id: string;
  userId: string;
  fileHash: string;
  fileSize: number;
  opfIdentifier: string | null;
  title: string;
  author: string;
  language: string;
  publisher: string | null;
  description: string | null;
  publishedDate: string | null;
  series: string | null;
  seriesIndex: number | null;
  metadataOverrides: MetadataOverrides;
  readingStatus: ReadingStatus;
  totalChars: number;
  totalLocations: number;
  spine: SpineItem[];
  toc: TocItem[];
  locationMap: SpineLocationEntry[];
  canonicalPosition: CanonicalPosition | null;
  coverThumbnail: StoredBytes | null;
  coverStoragePath: string | null;
  epubStoragePath: string | null;
  isDownloaded: boolean;
  cloudSyncStatus: CloudSyncStatus;
  lastReadAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Soft-delete tombstone. Empty string = not deleted (IndexedDB cannot index null). */
  deletedAt: string | null;
  hlc: string;
}

export interface BookResourceRecord {
  bookId: string;
  path: string;
  mediaType: string;
  data: Uint8Array;
  byteLength: number;
}

export interface SearchBlock {
  blockIndex: number;
  startCharOffset: number;
  endCharOffset: number;
  text: string;
}

export interface BookSearchChunkRecord {
  bookId: string;
  spineIndex: number;
  chapterTitle: string;
  blocks: SearchBlock[];
}

export interface PendingUploadRecord {
  bookId: string;
  userId: string;
  blob: StoredBytes;
  createdAt: string;
  retryCount: number;
}

export interface DeviceReadingStateRecord {
  userId: string;
  bookId: string;
  deviceId: string;
  deviceName: string;
  anchor: TextAnchor;
  globalLocation: number;
  progressPercentage: number;
  chapterTitle: string;
  updatedAt: string;
  hlc: string;
}

export type AnnotationType = 'bookmark' | 'highlight' | 'note';
export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink' | 'purple';
export const HIGHLIGHT_COLORS: readonly HighlightColor[] = ['yellow', 'green', 'blue', 'pink', 'purple'];

export interface AnnotationRecord {
  id: string;
  userId: string;
  bookId: string;
  spineIndex: number;
  type: AnnotationType;
  color: HighlightColor | null;
  note: string | null;
  chapterTitle: string;
  globalLocation: number;
  anchor: TextAnchor;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  hlc: string;
}

export interface CollectionRecord {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  hlc: string;
}

export interface BookCollectionRecord {
  userId: string;
  bookId: string;
  collectionId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  hlc: string;
}

export type VocabularyStatus = 'learning' | 'reviewing' | 'mastered';

export interface VocabularyItemRecord {
  id: string;
  userId: string;
  bookId: string;
  bookTitle: string;
  word: string;
  lemma: string;
  partOfSpeech: string;
  phonetics: string | null;
  definition: string;
  contextSentence: string;
  userNotes: string | null;
  anchor: TextAnchor;
  status: VocabularyStatus;
  reviewCount: number;
  nextReviewAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  hlc: string;
}

export interface DictionarySense {
  partOfSpeech: string;
  definitions: { definition: string; example?: string }[];
}

export interface DictionaryEntryRecord {
  lemma: string;
  senses: DictionarySense[];
}

export interface DictionaryCacheRecord {
  lemma: string;
  phonetics: string | null;
  audioUrl: string | null;
  senses: DictionarySense[];
  source: 'offline' | 'online';
  cachedAt: string;
}

export interface ReadingSessionRecord {
  id: string;
  userId: string;
  bookId: string;
  deviceId: string;
  startedAt: string;
  endedAt: string;
  localDate: string;
  timezone: string;
  activeDurationSeconds: number;
  pagesTurned: number;
  charactersRead: number;
  wordsRead: number;
  startGlobalLocation: number;
  endGlobalLocation: number;
}

export type ThemeName = 'light' | 'sepia' | 'dark' | 'oled';
export type FontFamilyName = 'Literata' | 'Inter' | 'Atkinson Hyperlegible' | 'JetBrains Mono' | 'Publisher';
export type TextAlignMode = 'publisher' | 'justify' | 'left';
export type LayoutMode = 'paginated' | 'scrolled';

export interface TypographyProfile {
  fontFamily: FontFamilyName;
  fontSizePx: number;
  lineHeight: number;
  paragraphSpacingEm: number;
  marginX: number;
  marginY: number;
  textAlign: TextAlignMode;
  layoutMode: LayoutMode;
  columns: 1 | 2;
  forcePublisherOverride: boolean;
}

export interface UserPreferencesRecord {
  userId: string;
  theme: ThemeName;
  dailyGoalMinutes: number;
  typographyMobile: TypographyProfile;
  typographyDesktop: TypographyProfile;
  updatedAt: string;
  hlc: string;
}

export type SyncEntityType =
  | 'books'
  | 'collections'
  | 'book_collections'
  | 'device_reading_states'
  | 'annotations'
  | 'vocabulary_items'
  | 'reading_sessions'
  | 'user_preferences';

export const SYNC_ENTITY_ORDER: readonly SyncEntityType[] = [
  'books',
  'collections',
  'book_collections',
  'device_reading_states',
  'annotations',
  'vocabulary_items',
  'reading_sessions',
  'user_preferences',
];

export interface SyncOutboxRecord {
  seq?: number;
  entityType: SyncEntityType;
  entityId: string;
  hlc: string;
  createdAt: string;
}

export interface SyncCursorRecord {
  key: string;
  value: string | number;
}

export const LOCAL_USER_ID = 'local';
export const CHARS_PER_LOCATION = 1500;
