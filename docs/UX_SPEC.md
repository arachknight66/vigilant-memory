# User Experience & Interface Specification (`docs/UX_SPEC.md`)

## 1. Design Philosophy & Visual Direction

**Vigilant Memory** is designed as a tactile, distraction-free reading instrument inspired by physical print typography, e-ink ergonomics, and high-craft editorial interfaces.

1. **Zero Chrome During Reading**: While actively reading, 95%+ of the viewport is dedicated to the book text. Top and bottom reader bars auto-hide upon page turn and reappear only on center-zone tap/click, top/bottom edge hover, or keyboard shortcut (`Escape` / `M`).
2. **Synchronized Surface & Reader Themes (`ADR-012`)**:
   - Switching themes simultaneously updates the React application chrome and the sandboxed iframe's CSS variables so there are never jarring white flashes or mismatched borders during chapter transitions.

### 1.1 Color Palette & Theme Tokens

| Token | Light (Paper) | Sepia (Warm Editorial) | Dark (Slate Night) | OLED Black (Pure Dark) |
| :--- | :--- | :--- | :--- | :--- |
| `--bg-surface` | `#FAF8F5` | `#F4ECD8` | `#16181D` | `#000000` |
| `--bg-elevated` | `#FFFFFF` | `#EFE4CA` | `#1E2128` | `#0D0E11` |
| `--text-primary` | `#1C1B18` | `#2C221E` | `#E4E2DD` | `#D8D6D0` |
| `--text-secondary` | `#66625B` | `#6E5D4F` | `#9CA0AB` | `#888B94` |
| `--border-subtle` | `#E6E2DA` | `#DFD2B5` | `#2B2F3A` | `#1C1E24` |
| `--accent-primary` | `#9A3412` (Terracotta) | `#854D0E` (Amber Umber) | `#F59E0B` (Warm Gold) | `#F59E0B` (Warm Gold) |
| **WCAG Contrast** | `14.8 : 1` (AAA) | `12.6 : 1` (AAA) | `12.4 : 1` (AAA) | `14.5 : 1` (AAA) |

### 1.2 Highlight Semantic Swatches (Theme-Adaptive Opacity)
- **Yellow (`yellow`)**: `rgba(250, 204, 21, 0.36)` (Light/Sepia) / `rgba(250, 204, 21, 0.28)` (Dark/OLED) — *Core Idea / General*
- **Green (`green`)**: `rgba(74, 222, 128, 0.34)` / `rgba(74, 222, 128, 0.25)` — *Definition / Evidence*
- **Blue (`blue`)**: `rgba(96, 165, 250, 0.34)` / `rgba(96, 165, 250, 0.26)` — *Quote / Reference*
- **Pink (`pink`)**: `rgba(244, 114, 182, 0.34)` / `rgba(244, 114, 182, 0.26)` — *Question / Critique*
- **Purple (`purple`)**: `rgba(192, 132, 252, 0.34)` / `rgba(192, 132, 252, 0.26)` — *Vocabulary / Action*

---

## 2. Navigation Architecture & Screen Inventory

```mermaid
flowchart LR
    Shell["App Shell Navigation\n(Sidebar on Desktop / Bottom Bar on Mobile)"]
    Shell --> Lib["1. Library View\n(Grid/List, Collections, Filters, Dropzone)"]
    Shell --> Vocab["2. Vocabulary View\n(Contextual Cards, Cloze Flashcard Quiz, Anki Export)"]
    Shell --> Stats["3. Analytics & Streaks View\n(Streak Calendar, Daily Goal, WPM, Sessions)"]
    Shell --> Set["4. Settings & Sync View\n(Supabase Auth, Storage Quota, Offline Dictionary Pack, JSON/ZIP Backup)"]
    Lib -->|"Open Book"| Reader["5. Immersive Reader View\n(Sandboxed Viewport, TOC, Typography, Search, Annotations, Footnotes)"]
```

---

## 3. Detailed Reader Interaction & Gesture Specification

### 3.1 Viewport Touch & Click Zones (Paginated Mode)
To prevent accidental page turns while selecting text or tapping links, the reader viewport divides pointer taps (`pointerdown` to `pointerup` with $< 10\text{px}$ movement and $< 250\text{ms}$ duration, when no text selection is active) into 3 vertical zones:

```text
+-------------------------------------------------------+
|           |                               |           |
|           |                               |           |
|   LEFT    |            CENTER             |   RIGHT   |
|   25%     |             50%               |    25%    |
|           |                               |           |
| Previous  |      Toggle Top & Bottom      |   Next    |
|   Page    |         Reader Chrome         |   Page    |
|           |                               |           |
+-------------------------------------------------------+
```

- **Precedence Order on Tap/Click inside Iframe**:
  1. **Active Text Selection**: If `iframeWindow.getSelection()` is non-empty, clicking once dismisses the selection toolbar and clears selection without turning the page.
  2. **Footnote / Hyperlink (`<a href>`)**: If the event target is inside an `<a>` tag:
     - If classified as a Footnote/Endnote reference (`ADR-012`), opens the **Inline Footnote Popover** anchored above/below the link rect.
     - If an internal chapter anchor, pushes the current `TextAnchor` onto the **Navigation Back-Stack** and navigates to the target chapter/element.
     - If an external `http(s)://` link, prompts confirmation before opening in a new tab.
  3. **Existing Highlight Hit-Test**: If the click coordinates `(clientX, clientY)` intersect any active highlight's `getClientRects()` bounding box on the current page, opens the **Highlight Edit Popover** (change color, edit Markdown note, copy, delete).
  4. **Zone Tap**: Left 25% turns to previous page; Right 25% turns to next page; Center 50% toggles the Reader Chrome bars.
- **Horizontal Swipe Gesture (Mobile Touch)**:
  - Horizontal touch drag (`|\Delta X| > 45\text{px}` and `|\Delta X| > 2 \cdot |\Delta Y|`) turns to the next/previous page.

### 3.2 Keyboard Shortcuts (Desktop & Hardware Keyboards)

| Key Binding | Action |
| :--- | :--- |
| `ArrowRight` / `PageDown` / `Space` | Next Page (Paginated Mode) |
| `ArrowLeft` / `PageUp` / `Shift+Space` | Previous Page (Paginated Mode) |
| `B` | Toggle Bookmark on current page |
| `T` | Toggle Table of Contents Drawer |
| `A` | Toggle Typography & Theme Drawer |
| `N` | Toggle Annotations & Bookmarks Drawer |
| `F` / `Ctrl+F` / `Cmd+F` | Open In-Book Full-Text Search Drawer |
| `Backspace` / `Alt+ArrowLeft` | Pop Navigation Back-Stack (return to previous location) |
| `Escape` | Close active popover/drawer or return to Library |

---

## 4. Core User Flows & Component Specifications

### 4.1 Reader Header & Footer Chrome
- **Top Bar (Auto-Hiding)**:
  - **Left**: `[← Library]` back button, Book Title, and current Chapter Title breadcrumb.
  - **Right**:
    - `[Sync Status Pill]` (shows green checkmark when synced, spinner during sync, or offline badge)
    - `[🔍 Search (F)]`
    - `[Aa Typography (A)]`
    - `[📑 Annotations (N)]`
    - `[☰ TOC (T)]`
    - `[🔖 Bookmark Ribbon (B)]` (filled accent color if current page range contains a bookmark)
- **Bottom Bar (Always-Visible Minimal Status Line + Expandable Scrubber)**:
  - **Minimal Status Line (24px height, always visible at 65% opacity)**:
    - Left: `Chapter Title • Page 4 of 18`
    - Right: `Loc 412 of 3,210 • 12.8%`
  - **Expanded Footer Bar (when Chrome is toggled open)**:
    - Interactive Global Location Slider (`1 .. totalLocations`) with chapter tick marks. Dragging previews the target chapter title and Global Location; releasing pushes the origin position to the **Navigation Back-Stack** and jumps to the target location.
    - **Navigation Back-Stack Pill**: Whenever the Back-Stack is non-empty, displays `[↩ Back to Loc 412 (Ch. 3)]` and `[Forward ↪]`.

### 4.2 Non-Destructive Whispersync Conflict Banner (`ADR-008`)
When `device_reading_states` contains a newer remote device state differing by $> 1$ Global Location:
- Renders a floating, high-contrast card below the top bar:
  > **Continue from your Phone?**
  > Last read on *iPhone • Safari* at **Location 845 (34.2% — Chapter 7)** • *12 minutes ago*
  > `[Jump to Location 845]`   `[Stay at Location 412]`
- Clicking **[Jump to Location 845]** pushes `Location 412` onto the Back-Stack and navigates to the remote `TextAnchor`.

### 4.3 Text Selection Toolbar & Dictionary Popover (`ADR-010`, `ADR-012`)
When the user selects text inside the chapter (`selectionchange` + `pointerup`):
1. Compute the selection's bounding rectangle in parent coordinates (`iframeRect.left + rangeRect.left`, `iframeRect.top + rangeRect.top`).
2. Render the **Floating Selection Toolbar** (`12px` above the selection, flipping below if near top viewport edge):
   - Row 1: 5 circular color swatches (`Yellow`, `Green`, `Blue`, `Pink`, `Purple`) + `[📝 Note]` + `[📖 Define]` + `[📋 Copy]`.
3. If the user selects a single word (or up to 3 words) and clicks **`[📖 Define]`** (or double-taps/clicks a word when Quick-Define is enabled):
   - Opens the **Dictionary Popover**:
     - Shows Surface Word, Lemmatized Headword (`lemma`), IPA Phonetics, Audio Pronunciation Play button (when online/cached), Part of Speech tabs, and numbered Definitions with examples.
     - Displays the auto-extracted `contextSentence` from the current book paragraph.
     - Primary Action: **`[+ Save to Vocabulary Deck]`** (saves word + definition + `contextSentence` + `TextAnchor` in 1 tap and optionally highlights the word in `purple`).

### 4.4 Responsive Breakpoints & Safe-Area Handling
- **Mobile (`< 768px`)**:
  - Bottom navigation bar in Library/Vocabulary/Analytics/Settings (`env(safe-area-inset-bottom)` padded for iOS home indicator).
  - Drawers (TOC, Typography, Annotations, Search) open as swipeable **Bottom Sheets** (`max-height: 82vh`).
  - Reader defaults to `typography.mobile` (`1-column`, `18px`, `20px` horizontal margins).
- **Tablet & Desktop (`>= 768px`)**:
  - Collapsible left navigation rail in Library view.
  - Reader drawers open as slide-over **Right Side Panels (`380px` width)** that can remain pinned open alongside the reading viewport.
  - Reader defaults to `typography.desktop` (`2-column spread` when viewport $\ge 900\text{px}$, `20px` font size, `56px` horizontal margins).
