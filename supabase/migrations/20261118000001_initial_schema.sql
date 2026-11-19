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
CREATE TABLE IF NOT EXISTS public.books (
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

CREATE INDEX IF NOT EXISTS idx_books_user_revision ON public.books (user_id, server_revision);
CREATE INDEX IF NOT EXISTS idx_books_user_file_hash ON public.books (user_id, file_hash);

DROP TRIGGER IF EXISTS trg_books_sync_revision ON public.books;
CREATE TRIGGER trg_books_sync_revision
BEFORE INSERT OR UPDATE ON public.books
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 3. Per-Device Reading States Table (ADR-008)
CREATE TABLE IF NOT EXISTS public.device_reading_states (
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

CREATE INDEX IF NOT EXISTS idx_device_states_user_revision ON public.device_reading_states (user_id, server_revision);

DROP TRIGGER IF EXISTS trg_device_states_sync_revision ON public.device_reading_states;
CREATE TRIGGER trg_device_states_sync_revision
BEFORE INSERT OR UPDATE ON public.device_reading_states
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 4. Annotations Table (Bookmarks, Highlights & Notes)
CREATE TABLE IF NOT EXISTS public.annotations (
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

CREATE INDEX IF NOT EXISTS idx_annotations_user_revision ON public.annotations (user_id, server_revision);
CREATE INDEX IF NOT EXISTS idx_annotations_user_book ON public.annotations (user_id, book_id) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_annotations_sync_revision ON public.annotations;
CREATE TRIGGER trg_annotations_sync_revision
BEFORE INSERT OR UPDATE ON public.annotations
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 5. Collections (Shelves) Table
CREATE TABLE IF NOT EXISTS public.collections (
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

CREATE INDEX IF NOT EXISTS idx_collections_user_revision ON public.collections (user_id, server_revision);

DROP TRIGGER IF EXISTS trg_collections_sync_revision ON public.collections;
CREATE TRIGGER trg_collections_sync_revision
BEFORE INSERT OR UPDATE ON public.collections
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 6. Book <-> Collection Membership Table
CREATE TABLE IF NOT EXISTS public.book_collections (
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

CREATE INDEX IF NOT EXISTS idx_book_collections_user_revision ON public.book_collections (user_id, server_revision);

DROP TRIGGER IF EXISTS trg_book_collections_sync_revision ON public.book_collections;
CREATE TRIGGER trg_book_collections_sync_revision
BEFORE INSERT OR UPDATE ON public.book_collections
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 7. Vocabulary Items Table (ADR-010)
CREATE TABLE IF NOT EXISTS public.vocabulary_items (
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

CREATE INDEX IF NOT EXISTS idx_vocabulary_user_revision ON public.vocabulary_items (user_id, server_revision);

DROP TRIGGER IF EXISTS trg_vocabulary_sync_revision ON public.vocabulary_items;
CREATE TRIGGER trg_vocabulary_sync_revision
BEFORE INSERT OR UPDATE ON public.vocabulary_items
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- 8. Reading Sessions Table (Append-Only Immutable Analytics, ADR-011)
CREATE TABLE IF NOT EXISTS public.reading_sessions (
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

CREATE INDEX IF NOT EXISTS idx_reading_sessions_user_revision ON public.reading_sessions (user_id, server_revision);
CREATE INDEX IF NOT EXISTS idx_reading_sessions_user_local_date ON public.reading_sessions (user_id, local_date);

-- 9. User Preferences & Device-Class Typography Table (ADR-012)
CREATE TABLE IF NOT EXISTS public.user_preferences (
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

DROP TRIGGER IF EXISTS trg_user_preferences_sync_revision ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_sync_revision
BEFORE INSERT OR UPDATE ON public.user_preferences
FOR EACH ROW EXECUTE FUNCTION public.assign_sync_revision();

-- Enable RLS across all domain tables
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_reading_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

-- Owner-only CRUD policies (using (SELECT auth.uid()) for query-plan caching)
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
