# Offline-First Synchronization Protocol (`docs/SYNC_PROTOCOL.md`)

This document specifies the **Transactional Outbox**, **Hybrid Logical Clock (HLC)** causal ordering, **Server-Monotonic Revision Cursor Delta Sync**, **Entity-Specific Conflict Resolution**, **On-Demand Binary Synchronization**, and **Guest-to-Cloud Upgrade Merge** algorithms (`ADR-006`, `ADR-007`, `ADR-008`, `ADR-013`).

---

## 1. Design Goals & Formal Guarantees

1. **Zero Data Loss Under Arbitrary Offline Duration & Clock Skew**:
   - Devices may remain offline for weeks and have skewed system wall clocks ($\pm\text{hours}$).
   - Delta pulls never filter by client-supplied `updated_at` timestamps; they filter strictly by PostgreSQL's monotonic `server_revision` sequence (`public.sync_revision_seq`).
2. **Idempotent Replay**:
   - Network timeouts or duplicate pushes of the same outbox batch produce identical database states (`UPSERT` guarded by HLC comparison or `ON CONFLICT DO NOTHING` for immutable sessions).
3. **Human-Safe Reading Position Continuity ("Whispersync")**:
   - Active reading sessions are never silently jumped when a remote device syncs a different reading position. Every cross-device reading-position divergence $> 1$ Global Location ($\ge 1,500$ characters) surfaces a non-destructive Whispersync Prompt with one-click Navigation Back-Stack recovery.

---

## 2. Hybrid Logical Clock (HLC) Specification (`src/sync/hlc.ts`)

Every mutable entity (`books`, `device_reading_states`, `annotations`, `collections`, `book_collections`, `vocabulary_items`, `user_preferences`) carries a deterministic string-sortable Hybrid Logical Clock (`hlc`):

### 2.1 Canonical Serialization Format
```text
{physicalMs_15DigitsZeroPadded}:{counter_4DigitsHex}:{deviceId}
Example: "001795020000123:0000:a81bc81b-dead-4e5d-abff-90865d1e13b1"
```
Because `physicalMs` is fixed-width 15-digit zero-padded decimal and `counter` is 4-digit lowercase hex, **standard lexicographical string comparison (`hlcA > hlcB`) in both TypeScript and PostgreSQL SQL (`NEW.hlc >= existing.hlc`) defines a strict total ordering**.

### 2.2 HLC State Machine Transitions
1. **Local Event Generation (`hlcNow(wallClockMs)`)**:
   - `if (wallClockMs > lastPhysicalMs)`: `lastPhysicalMs = wallClockMs`, `counter = 0`
   - `else`: `counter += 1` (monotonic increment even if local system clock moves backward)
2. **Remote Event Reception (`hlcReceive(remoteHlc, wallClockMs)`)**:
   - `nextPhysical = Math.max(wallClockMs, lastPhysicalMs, remoteHlc.physicalMs)`
   - Update local `lastPhysicalMs` and `counter` so all subsequent local writes sort strictly after any observed remote state.

---

## 3. Transactional Outbox Pattern (`sync_outbox`)

Every repository write (`BookRepository`, `AnnotationRepository`, `ReadingStateRepository`, `VocabularyRepository`, `CollectionRepository`, `PreferenceRepository`, `SessionRepository`) executes inside a single Dexie ACID transaction across the target table and `sync_outbox`:

```mermaid
sequenceDiagram
    participant UI as Reader / Library UI
    participant Repo as Dexie Repository
    participant IDB as IndexedDB (Domain Table + sync_outbox)
    participant Sync as Background Sync Engine
    participant Supa as Supabase PostgreSQL

    UI->>Repo: Mutate entity (e.g. createHighlight / turnPage)
    Repo->>IDB: Transaction BEGIN
    Repo->>IDB: Put updated record with new HLC
    Repo->>IDB: Coalesce/Put operation in sync_outbox ([entityType+entityId])
    Repo->>IDB: Transaction COMMIT
    IDB-->>UI: useLiveQuery fires immediately (<5ms)
    Note over Sync,Supa: Asynchronous when navigator.onLine && authenticated
    Sync->>IDB: Read ordered batch from sync_outbox (LIMIT 100)
    Sync->>Supa: HLC-guarded Batch Upsert RPC (`sync_push_batch`)
    Supa-->>Sync: Ack applied entityIds + assigned server_revisions
    Sync->>IDB: Delete acknowledged outbox entries (if HLC unchanged)
```

### 3.1 Outbox Coalescing Rules
- When an outbox entry already exists for `[entityType, entityId]` that has not yet been pushed:
  - Instead of appending redundant intermediate page-turn or note-edit events, the repository **coalesces** (overwrites) the existing `sync_outbox` entry for `[entityType, entityId]` with the latest HLC and payload snapshot.
  - When the Sync Engine drains `sync_outbox`, it only deletes an outbox entry upon server acknowledgment **if the outbox entry's `hlc` still matches the `hlc` that was sent in the request** (preventing a race condition if the user mutated the same record again while the HTTP request was in flight).

---

## 4. Push & Pull Synchronization Cycle (`src/sync/sync-engine.ts`)

### 4.1 Trigger Conditions
The Sync Engine runs only when `authStore.userId !== 'local'` and `navigator.onLine === true`:
1. **Immediate Debounced Push (`1,500ms`)**: Triggered whenever `sync_outbox` receives a new write.
2. **Immediate Flush on Lifecycle Exit**: Triggered on `document.visibilitychange === 'hidden'` or reader close.
3. **Periodic Sync, Reconnect & Foreground**: An open app syncs every five minutes while online, and also syncs when it reconnects, starts, or returns to the foreground. Offline writes stay in IndexedDB and the outbox until acknowledged.
4. **Supabase Realtime Subscription (Optional Fast-Path)**: Subscribes to `postgres_changes` filtered by `user_id=eq.{userId}` while a book is open to trigger an immediate delta pull.

### 4.2 Phase 1: Outbox Push (`sync_push_batch`)
To prevent foreign-key violations on the server, outbox batches are pushed in strict dependency order:
1. `books`
2. `collections`
3. `book_collections`
4. `device_reading_states`
5. `annotations`
6. `vocabulary_items`
7. `reading_sessions`
8. `user_preferences`

On the server, mutable tables execute conditional HLC-guarded upserts:
```sql
INSERT INTO public.annotations (...)
VALUES (...)
ON CONFLICT (user_id, id) DO UPDATE
SET
  color = EXCLUDED.color,
  note = EXCLUDED.note,
  anchor = EXCLUDED.anchor,
  deleted_at = EXCLUDED.deleted_at,
  hlc = EXCLUDED.hlc
WHERE EXCLUDED.hlc >= public.annotations.hlc;
```
For immutable `reading_sessions`, the server executes:
```sql
INSERT INTO public.reading_sessions (...)
VALUES (...)
ON CONFLICT (user_id, id) DO NOTHING;
```

### 4.3 Phase 2: Monotonic Cursor Delta Pull (`sync_pull_deltas`)
1. The client reads `last_pulled_revision` (integer, default `0`) from IndexedDB `sync_cursors`.
2. Queries changes across synced tables where `user_id = auth.uid() AND server_revision > :last_pulled_revision ORDER BY server_revision ASC LIMIT 500`.
3. Inside a single Dexie transaction, for each incoming remote row:
   - Calls `hlcReceive(remoteRow.hlc)`.
   - Looks up the local record in IndexedDB.
   - If no local record exists, or if `remoteRow.hlc >= localRecord.hlc`:
     - Applies the remote record (preserving local-only fields on `books` such as `isDownloaded` and `coverThumbnail` if already cached).
   - Advances `sync_cursors.put({ key: 'global_revision', value: maxObservedServerRevision })`.
4. Repeats until fewer than 500 rows are returned.

---

## 5. Cross-Device Reading Position & Whispersync Conflict Resolution (`ADR-008`)

Reading position synchronization separates **telemetry recording** from **viewport navigation**:

```mermaid
flowchart TD
    A["Remote Delta Pull or Book Open"] --> B{"Inspect all device_reading_states\nfor bookId where deviceId != thisDeviceId"}
    B --> C{"Find remote state with highest HLC\n(latestRemoteState)"}
    C -->|None exists| D["Keep current local position"]
    C -->|Found| E{"Is latestRemoteState.hlc > localAckedHlc\nAND |remoteLoc - localLoc| > 1 Location?"}
    E -->|No (<= 1,500 chars diff or already older)| D
    E -->|Yes (> 1,500 chars difference)| F["Do NOT auto-jump!\nSurface Non-Blocking Whispersync Banner"]
    F --> G["User clicks 'Jump to Location X'"]
    F --> H["User clicks 'Stay Here'"]
    G --> I["Push current local TextAnchor onto Back-Stack\nNavigate viewport to latestRemoteState.anchor\nUpdate local device_reading_state"]
    H --> J["Record localAckedHlc = latestRemoteState.hlc\nUpdate local device_reading_state with new HLC"]
```

### 5.1 Why This Prevents Data Loss
- Every device writes to its own row `(userId, bookId, deviceId)` in `device_reading_states`, plus updates `books.canonicalPosition` if its HLC is newer.
- Because no device ever overwrites another device's row in `device_reading_states`, you can always inspect the exact last position of your Laptop vs. your Phone in the Book Details / Locations drawer.
- Even if a user accidentally opens the Table of Contents or flips to the index on Device B, Device A's reading position remains intact in `device_reading_states`, and the user has both the Whispersync prompt and the Navigation Back-Stack.

---

## 6. Binary Asset Synchronization (`epubs` & `covers` Buckets) (`ADR-007`)

1. **Cover Thumbnail Sync**:
   - When a book is imported and `coverThumbnail` (WebP Blob, $\le 40\text{KB}$) is generated, the Binary Sync Worker uploads it to `covers/{userId}/{bookId}.webp` (`upsert: true`).
   - When a secondary device pulls a `books` row without a local `coverThumbnail`, it fetches `covers/{userId}/{bookId}.webp` in the background and caches the `Blob` in `books.coverThumbnail` inside IndexedDB.
2. **Ephemeral Raw EPUB Upload (`pending_uploads`)**:
   - When a book is imported while authenticated, the raw `.epub` Blob is staged in `pending_uploads`.
   - `BinarySyncService` uploads `epubs/{userId}/{bookId}.epub` to Supabase Storage, updates `books.epubStoragePath` and `books.cloudSyncStatus = 'synced'`, and **immediately deletes the raw Blob from `pending_uploads`** so local storage only holds the unpacked `book_resources`.
3. **On-Demand Secondary Device Download**:
   - When a user clicks a cloud-only book (`isDownloaded === false`), `BinarySyncService` downloads `epubs/{userId}/{bookId}.epub`, verifies `sha256(buffer) === book.fileHash`, sends the buffer to `epub-import.worker.ts` to populate `book_resources` and `book_search_chunks`, and sets `isDownloaded = true`.

---

## 7. Guest-to-Cloud Upgrade Merge Algorithm (`src/sync/guest-upgrade.ts`) (`ADR-013`)

When a user uses the app offline in Local Guest Mode (`userId = 'local'`) and subsequently signs in to Supabase (`authUserId`):

1. **Step 1 — Local Ownership Adoption Transaction**:
   - Inside a single Dexie transaction across all user-scoped tables (`books`, `device_reading_states`, `annotations`, `collections`, `book_collections`, `vocabulary_items`, `reading_sessions`, `user_preferences`):
   - Re-key every record where `userId === 'local'` to `userId = authUserId`, stamping a fresh HLC and enqueuing an entry in `sync_outbox`.
2. **Step 2 — Reconstruct Uploadable EPUB Binaries for Guest-Imported Books**:
   - For any book where `isDownloaded === true` and `cloudSyncStatus === 'local_only'`:
   - If `pending_uploads` does not have the raw binary, a worker task reconstructs the standard EPUB ZIP archive in memory from `book_resources` (ensuring `mimetype` is the first uncompressed entry per OCF spec) or stages it in `pending_uploads` for upload to `epubs/{authUserId}/{bookId}.epub`.
3. **Step 3 — Execute Full Sync Cycle**:
   - Run `sync_pull_deltas` followed by `sync_push_batch`. Because `bookId` is a deterministic UUID v5 of `fileHash` (`ADR-006`), any identical book that was already in the user's cloud account merges seamlessly with the local annotations and reading sessions.
