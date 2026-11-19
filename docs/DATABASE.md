# Database Architecture (`docs/DATABASE.md`)

This document specifies both the **Local IndexedDB Schema (Dexie.js)** and the **Cloud PostgreSQL & Supabase Storage Schema (DDL, Triggers, Indexes, and Row-Level Security Policies)**.

---

## 1. Shared Core Data Structures (`src/types/domain.ts`)

### 1.1 Dual-Anchor Payload (`TextAnchor`) (`ADR-004`)
Every reading position, bookmark, highlight, annotation, search hit, and vocabulary context reference uses the canonical `TextAnchor` structure:

```ts
export interface TextQuoteSelector {
  exact: string;   // Selected text (or first 96 chars of viewport top line for point anchors)
  prefix: string;  // Up to 32 characters immediately preceding `exact`
  suffix: string;  // Up to 32 characters immediately following `exact`
}

export interface TextAnchor {
  cfi: string;             // Canonical EPUB CFI, e.g. "epubcfi(/6/12[ch04]!/4/2/10,/1:15,/1:84)"
  spineIndex: number;      // 0-based spine index
  startCharOffset: number; // Character offset in canonical chapter body.textContent
  endCharOffset: number;   // End character offset (equal to startCharOffset for point anchors)
  quote: TextQuoteSelector;
}
```

### 1.2 Global Location Map (`SpineLocationEntry`) (`ADR-005`)
```ts
export interface SpineLocationEntry {
  spineIndex: number;
  idref: string;
  href: string;
  charLength: number;
  cumulativeStartChar: number;
  startLocation: number; // 1-based Global Location index (1 Location = 1,500 chars)
  endLocation: number;
}
```

---

## 2. Local Database Architecture (Dexie.js / IndexedDB)

Database Name: `vigilant_memory_db`
Current Schema Version: `1`

### 2.1 Entity-Relationship Diagram (Local IndexedDB)

```mermaid
erDiagram
    books ||--o{ book_resources : "unpacked entries (local only)"
    books ||--o{ book_search_chunks : "block plain text (local only)"
    books ||--o| pending_uploads : "ephemeral raw .epub queue (local only)"
    books ||--o{ device_reading_states : "per-device reading position"
    books ||--o{ annotations : "bookmarks, highlights, notes"
    books ||--o{ book_collections : "many-to-many join"
    collections ||--o{ book_collections : "contains"
    books ||--o{ vocabulary_items : "contextual words"
    books ||--o{ reading_sessions : "append-only analytics"
```

### 2.2 Dexie.js Table Definitions & Compound Indexes (`src/db/database.ts`)

```ts
import Dexie, { type Table } from 'dexie';

export class VigilantMemoryDB extends Dexie {
  books!: Table<LocalBookRecord, string>;
  book_resources!: Table<BookResourceRecord, [string, string]>;
  book_search_chunks!: Table<BookSearchChunkRecord, [string, number]>;
  pending_uploads!: Table<PendingUploadRecord, string>;
  device_reading_states!: Table<DeviceReadingStateRecord, [string, string, string]>;
  annotations!: Table<AnnotationRecord, string>;
  collections!: Table<CollectionRecord, string>;
  book_collections!: Table<BookCollectionRecord, [string, string]>;
  vocabulary_items!: Table<VocabularyItemRecord, string>;
  dictionary_entries!: Table<DictionaryEntryRecord, string>;
  dictionary_cache!: Table<DictionaryCacheRecord, string>;
  reading_sessions!: Table<ReadingSessionRecord, string>;
  user_preferences!: Table<UserPreferencesRecord, string>;
  sync_outbox!: Table<SyncOutboxRecord, number>;
  sync_cursors!: Table<SyncCursorRecord, string>;

  constructor() {
    super('vigilant_memory_db');

    this.version(1).stores({
      // 1. Synced Book Catalog & Metadata
      books: 'id, userId, fileHash, opfIdentifier, [userId+deletedAt], [userId+readingStatus], [userId+lastReadAt], [userId+createdAt]',

      // 2. Local-Only Unpacked EPUB Assets (ADR-003)
      book_resources: '[bookId+path], bookId, mediaType',

      // 3. Local-Only Pre-Extracted Search Chunks (ADR-009)
      book_search_chunks: '[bookId+spineIndex], bookId',

      // 4. Local-Only Ephemeral Raw EPUB Upload Staging Queue (ADR-007)
      pending_uploads: 'bookId, userId, createdAt, retryCount',

      // 5. Per-Device Reading Positions (ADR-008)
      device_reading_states: '[userId+bookId+deviceId], [userId+bookId], bookId, updatedAt',

      // 6. Bookmarks, Highlights & Markdown Notes (ADR-004, ADR-012)
      annotations: 'id, userId, bookId, [bookId+spineIndex], [bookId+deletedAt], [userId+updatedAt], type, color',

      // 7. User Collections / Shelves (ADR-012)
      collections: 'id, userId, [userId+deletedAt], sortOrder',

      // 8. Many-to-Many Book <-> Collection Join Table
      book_collections: '[bookId+collectionId], userId, bookId, collectionId, [userId+deletedAt]',

      // 9. Contextual Vocabulary Cards (ADR-010)
      vocabulary_items: 'id, userId, bookId, lemma, [userId+status], [userId+deletedAt], nextReviewAt',

      // 10. Local-Only Downloadable WordNet Offline Dictionary Pack (ADR-010)
      dictionary_entries: 'lemma',

      // 11. Local-Only Enriched Online Dictionary Lookup Cache (ADR-010)
      dictionary_cache: 'lemma, cachedAt',

      // 12. Immutable Append-Only Reading Analytics Sessions (ADR-011)
      reading_sessions: 'id, userId, bookId, [userId+localDate], [userId+startedAt], localDate',

      // 13. User Preferences & Device-Class Typography Profiles (ADR-012)
      user_preferences: 'userId, updatedAt',

      // 14. Transactional Outbox Queue for Offline-First Sync (ADR-008)
      sync_outbox: '++seq, [entityType+entityId], entityType, createdAt',

      // 15. Monotonic Server Revision Cursors & Device Registry
      sync_cursors: 'key'
    });
  }
}
```

### 2.3 Detailed Local Table Record Schemas

#### 1. `books` (`LocalBookRecord`)
- `id`: `string` — Deterministic UUID v5 derived from `fileHash` (`ADR-006`)
- `userId`: `string` — `'local'` in Guest Mode or Supabase Auth UUID (`ADR-013`)
- `fileHash`: `string` — 64-char lowercase hex SHA-256 of the raw `.epub` binary
- `fileSize`: `number` — Raw `.epub` byte size
- `opfIdentifier`: `string | null` — Extracted `dc:identifier`
- `title`: `string` — Canonical OPF title
- `author`: `string` — Canonical OPF creator(s)
- `language`: `string` — BCP-47 language tag (default `'en'`)
- `publisher`: `string | null`
- `description`: `string | null`
- `publishedDate`: `string | null`
- `series`: `string | null`
- `seriesIndex`: `number | null`
- `metadataOverrides`: `{ title?: string; author?: string; series?: string; seriesIndex?: number | null; language?: string; tags?: string[] }`
- `readingStatus`: `'unread' | 'reading' | 'completed'`
- `totalChars`: `number`
- `totalLocations`: `number` — `Math.max(1, Math.ceil(totalChars / 1500))`
- `spine`: `SpineItem[]` — Ordered spine manifest descriptors
- `toc`: `TocItem[]` — Normalized hierarchical Table of Contents
- `locationMap`: `SpineLocationEntry[]` — Per-spine character & Global Location boundaries
- `canonicalPosition`: `{ anchor: TextAnchor; globalLocation: number; progressPercentage: number; chapterTitle: string; deviceId: string; deviceName: string; updatedAt: string; hlc: string } | null`
- `coverThumbnail`: `Blob | null` — Compressed WebP cover ($\le 40\text{KB}$)
- `coverStoragePath`: `string | null` — Supabase Storage path `covers/{userId}/{bookId}.webp`
- `epubStoragePath`: `string | null` — Supabase Storage path `epubs/{userId}/{bookId}.epub`
- `isDownloaded`: `boolean` — `true` when `book_resources` are unpacked locally
- `cloudSyncStatus`: `'local_only' | 'pending_upload' | 'synced'`
- `lastReadAt`: `string | null` — ISO-8601 UTC timestamp
- `createdAt`: `string`
- `updatedAt`: `string`
- `deletedAt`: `string | null` — Soft-delete tombstone
- `hlc`: `string` — Serialized Hybrid Logical Clock (`{physicalMs}:{counter}:{deviceId}`)

#### 2. `book_resources` (`BookResourceRecord`) — *Local Only, Never Synced as Rows*
- `bookId`: `string`
- `path`: `string` — Normalized root-relative POSIX path inside the EPUB archive (e.g., `OEBPS/Text/ch01.xhtml`)
- `mediaType`: `string` — MIME type (e.g., `application/xhtml+xml`, `text/css`, `image/jpeg`, `font/woff2`)
- `data`: `Uint8Array` — Pre-sanitized XHTML UTF-8 bytes or raw binary asset bytes
- `byteLength`: `number`

#### 3. `book_search_chunks` (`BookSearchChunkRecord`) — *Local Only, Rebuilt on Unpack*
- `bookId`: `string`
- `spineIndex`: `number`
- `chapterTitle`: `string`
- `blocks`: `Array<{ blockIndex: number; baseCfi: string; startCharOffset: number; endCharOffset: number; text: string }>`

#### 4. `device_reading_states` (`DeviceReadingStateRecord`)
- `userId`: `string`
- `bookId`: `string`
- `deviceId`: `string` — Persistent UUID v4 identifying this browser installation
- `deviceName`: `string` — Human-readable label (e.g., `"Linux Desktop • Chrome"`, `"iPhone • Safari"`)
- `anchor`: `TextAnchor`
- `globalLocation`: `number`
- `progressPercentage`: `number` (`0` to `100`, 2 decimal precision)
- `chapterTitle`: `string`
- `updatedAt`: `string`
- `hlc`: `string`

#### 5. `annotations` (`AnnotationRecord`)
- `id`: `string` — UUID v4
- `userId`: `string`
- `bookId`: `string`
- `spineIndex`: `number`
- `type`: `'bookmark' | 'highlight' | 'note'`
- `color`: `'yellow' | 'green' | 'blue' | 'pink' | 'purple' | null` (`null` for pure bookmarks)
- `note`: `string | null` — Markdown text attached to highlight or note
- `chapterTitle`: `string`
- `globalLocation`: `number`
- `anchor`: `TextAnchor`
- `createdAt`: `string`
- `updatedAt`: `string`
- `deletedAt`: `string | null`
- `hlc`: `string`

#### 6. `vocabulary_items` (`VocabularyItemRecord`)
- `id`: `string` — Deterministic UUID v5 from `userId + ':' + lemma + ':' + bookId` (or UUID v4)
- `userId`: `string`
- `bookId`: `string`
- `bookTitle`: `string`
- `word`: `string` — Surface form selected in the book
- `lemma`: `string` — Normalized lowercase dictionary headword
- `partOfSpeech`: `string`
- `phonetics`: `string | null`
- `definition`: `string`
- `contextSentence`: `string` — Full sentence extracted from the book paragraph
- `userNotes`: `string | null`
- `anchor`: `TextAnchor`
- `status`: `'learning' | 'reviewing' | 'mastered'`
- `reviewCount`: `number`
- `nextReviewAt`: `string` — ISO-8601 scheduled flashcard review date
- `createdAt`: `string`
- `updatedAt`: `string`
- `deletedAt`: `string | null`
- `hlc`: `string`

#### 7. `reading_sessions` (`ReadingSessionRecord`) — *Append-Only Immutable*
- `id`: `string` — UUID v4
- `userId`: `string`
- `bookId`: `string`
- `deviceId`: `string`
- `startedAt`: `string` — ISO-8601 UTC
- `endedAt`: `string` — ISO-8601 UTC
- `localDate`: `string` — `YYYY-MM-DD` captured in the device's local wall-clock at `startedAt` (`ADR-011`)
- `timezone`: `string` — IANA timezone name (e.g., `'Asia/Kolkata'`)
- `activeDurationSeconds`: `number` — Validated active reading seconds ($\ge 15$)
- `pagesTurned`: `number`
- `charactersRead`: `number` — Characters on pages with $\ge 5\text{s}$ dwell
- `wordsRead`: `number` — `Math.round(charactersRead / 5)`
- `startGlobalLocation`: `number`
- `endGlobalLocation`: `number`

---

## 3. Cloud Database Architecture (Supabase PostgreSQL DDL)

All cloud tables reside in the `public` schema, enforce strict Row-Level Security (`auth.uid() = user_id`), and stamp every mutation with a monotonic `server_revision` via a single database sequence (`ADR-008`).

### 3.1 Complete PostgreSQL Migration (`supabase/migrations/20261118000001_initial_schema.sql`)

```sql
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Global Monotonic Revision Sequence for Clock-Skew-Immune Delta Sync (ADR-008)
CREATE SEQUENCE IF NOT EXISTS public.sync_revision_seq START WITH 1 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.assign_sync_revision()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  NEW.server_revision := nextval('public.sync_revision_seq');
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 2. Books Table
CREATE TABLE public.books (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id UUID NOT NULL,
  file_hash CHAR(64) NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 262144000),
  opf_identifier TEXT,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  publisher TEXT,
  description TEXT,
  published_date TEXT,
  series TEXT,
  series_index NUMERIC(6, 2),
  metadata_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  reading_status TEXT NOT NULL DEFAULT 'unread' CHECK (reading_status IN ('unread', 'reading', 'completed')),
  total_chars INTEGER NOT NULL DEFAULT 0,
  total_locations INTEGER NOT NULL DEFAULT 1,
  spine JSONB NOT NULL DEFAULT '[]'::jsonb,
  toc JSONB NOT NULL DEFAULT '[]'::jsonb,
  location_map JSONB NOT NULL DEFAULT '[]'::jsonb,
  canonical_position JSONB,
  cover_storage_path TEXT,
  epub_storage_path TEXT,
  last_read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  hlc TEXT NOT NULL,
  server_revision BIGINT NOT NULL DEFAULT nextval('public.sync_revision_seq'),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX idx_books_user_revision ON public.books (user_id, server_revision);
CREATE INDEX idx_books_user_file_hash ON public.books (user_id, file_hash);

CREATE TRIGGER trg_books_sync_revision
BEFORE INSERT OR UPDATE ON public.books
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 3. Per-Device Reading States Table (ADR-008)
CREATE TABLE public.device_reading_states (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id UUID NOT NULL,
  device_id UUID NOT NULL,
  device_name TEXT NOT NULL,
  anchor JSONB NOT NULL,
  global_location INTEGER NOT NULL DEFAULT 1,
  progress_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (progress_percentage >= 0 AND progress_percentage <= 100),
  chapter_title TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  hlc TEXT NOT NULL,
  server_revision BIGINT NOT NULL DEFAULT nextval('public.sync_revision_seq'),
  PRIMARY KEY (user_id, book_id, device_id),
  FOREIGN KEY (user_id, book_id) REFERENCES public.books(user_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_device_states_user_revision ON public.device_reading_states (user_id, server_revision);

CREATE TRIGGER trg_device_states_sync_revision
BEFORE INSERT OR UPDATE ON public.device_reading_states
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 4. Annotations Table (Bookmarks, Highlights & Notes)
CREATE TABLE public.annotations (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id UUID NOT NULL,
  book_id UUID NOT NULL,
  spine_index INTEGER NOT NULL CHECK (spine_index >= 0),
  type TEXT NOT NULL CHECK (type IN ('bookmark', 'highlight', 'note')),
  color TEXT CHECK (color IN ('yellow', 'green', 'blue', 'pink', 'purple') OR color IS NULL),
  note TEXT,
  chapter_title TEXT NOT NULL DEFAULT '',
  global_location INTEGER NOT NULL DEFAULT 1,
  anchor JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  hlc TEXT NOT NULL,
  server_revision BIGINT NOT NULL DEFAULT nextval('public.sync_revision_seq'),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, book_id) REFERENCES public.books(user_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_annotations_user_revision ON public.annotations (user_id, server_revision);
CREATE INDEX idx_annotations_user_book ON public.annotations (user_id, book_id) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_annotations_sync_revision
BEFORE INSERT OR UPDATE ON public.annotations
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 5. Collections (Shelves) Table
CREATE TABLE public.collections (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id UUID NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  hlc TEXT NOT NULL,
  server_revision BIGINT NOT NULL DEFAULT nextval('public.sync_revision_seq'),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX idx_collections_user_revision ON public.collections (user_id, server_revision);

CREATE TRIGGER trg_collections_sync_revision
BEFORE INSERT OR UPDATE ON public.collections
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 6. Book <-> Collection Membership Table
CREATE TABLE public.book_collections (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id UUID NOT NULL,
  collection_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  hlc TEXT NOT NULL,
  server_revision BIGINT NOT NULL DEFAULT nextval('public.sync_revision_seq'),
  PRIMARY KEY (user_id, book_id, collection_id),
  FOREIGN KEY (user_id, book_id) REFERENCES public.books(user_id, id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, collection_id) REFERENCES public.collections(user_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_book_collections_user_revision ON public.book_collections (user_id, server_revision);

CREATE TRIGGER trg_book_collections_sync_revision
BEFORE INSERT OR UPDATE ON public.book_collections
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 7. Vocabulary Items Table (ADR-010)
CREATE TABLE public.vocabulary_items (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id UUID NOT NULL,
  book_id UUID NOT NULL,
  book_title TEXT NOT NULL,
  word TEXT NOT NULL,
  lemma TEXT NOT NULL,
  part_of_speech TEXT NOT NULL DEFAULT '',
  phonetics TEXT,
  definition TEXT NOT NULL,
  context_sentence TEXT NOT NULL,
  user_notes TEXT,
  anchor JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'learning' CHECK (status IN ('learning', 'reviewing', 'mastered')),
  review_count INTEGER NOT NULL DEFAULT 0,
  next_review_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  hlc TEXT NOT NULL,
  server_revision BIGINT NOT NULL DEFAULT nextval('public.sync_revision_seq'),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX idx_vocabulary_user_revision ON public.vocabulary_items (user_id, server_revision);

CREATE TRIGGER trg_vocabulary_sync_revision
BEFORE INSERT OR UPDATE ON public.vocabulary_items
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 8. Reading Sessions Table (Append-Only Immutable Analytics, ADR-011)
CREATE TABLE public.reading_sessions (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id UUID NOT NULL,
  book_id UUID NOT NULL,
  device_id UUID NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  local_date DATE NOT NULL,
  timezone TEXT NOT NULL,
  active_duration_seconds INTEGER NOT NULL CHECK (active_duration_seconds >= 15 AND active_duration_seconds <= 86400),
  pages_turned INTEGER NOT NULL DEFAULT 0,
  characters_read INTEGER NOT NULL DEFAULT 0,
  words_read INTEGER NOT NULL DEFAULT 0,
  start_global_location INTEGER NOT NULL DEFAULT 1,
  end_global_location INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  server_revision BIGINT NOT NULL DEFAULT nextval('public.sync_revision_seq'),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX idx_reading_sessions_user_revision ON public.reading_sessions (user_id, server_revision);
CREATE INDEX idx_reading_sessions_user_local_date ON public.reading_sessions (user_id, local_date);

-- 9. User Preferences & Device-Class Typography Table (ADR-012)
CREATE TABLE public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'sepia' CHECK (theme IN ('light', 'sepia', 'dark', 'oled')),
  daily_goal_minutes INTEGER NOT NULL DEFAULT 10 CHECK (daily_goal_minutes >= 5 AND daily_goal_minutes <= 240),
  typography_mobile JSONB NOT NULL DEFAULT '{
    "fontFamily": "Literata",
    "fontSizePx": 18,
    "lineHeight": 1.6,
    "paragraphSpacingEm": 0.8,
    "marginX": 20,
    "marginY": 24,
    "textAlign": "justify",
    "layoutMode": "paginated",
    "columns": 1,
    "forcePublisherOverride": true
  }'::jsonb,
  typography_desktop JSONB NOT NULL DEFAULT '{
    "fontFamily": "Literata",
    "fontSizePx": 20,
    "lineHeight": 1.65,
    "paragraphSpacingEm": 0.9,
    "marginX": 56,
    "marginY": 40,
    "textAlign": "justify",
    "layoutMode": "paginated",
    "columns": 2,
    "forcePublisherOverride": true
  }'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  hlc TEXT NOT NULL DEFAULT '',
  server_revision BIGINT NOT NULL DEFAULT nextval('public.sync_revision_seq')
);

CREATE TRIGGER trg_user_preferences_sync_revision
BEFORE INSERT OR UPDATE ON public.user_preferences
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();
```

### 3.2 Row-Level Security (RLS) Policies & Storage Bucket Policies

```sql
-- Enable RLS across all domain tables
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_reading_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

-- Owner-only CRUD policies (using (SELECT auth.uid()) for Postgres query-plan caching)
CREATE POLICY "Users manage own books" ON public.books
  FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own device_reading_states" ON public.device_reading_states
  FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own annotations" ON public.annotations
  FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own collections" ON public.collections
  FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own book_collections" ON public.book_collections
  FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own vocabulary_items" ON public.vocabulary_items
  FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own reading_sessions" ON public.reading_sessions
  FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own user_preferences" ON public.user_preferences
  FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

-- Private Storage Buckets: `epubs` and `covers`
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('epubs', 'epubs', false, 209715200, ARRAY['application/epub+zip', 'application/octet-stream']),
  ('covers', 'covers', false, 2097152, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: Users can only access paths prefixed with their own user_id: `{user_id}/{book_id}.epub`
CREATE POLICY "Users manage own epub files" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'epubs' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'epubs' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

CREATE POLICY "Users manage own cover files" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'covers' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'covers' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
```
