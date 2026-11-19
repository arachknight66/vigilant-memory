# Threat Model & Security Architecture (`docs/SECURITY.md`)

## 1. Threat Model & Attack Surface Analysis

An EPUB file is an untrusted ZIP container holding arbitrary XHTML, SVG, CSS, font binaries, and XML manifests downloaded from the internet. Rendering untrusted EPUB archives inside a web application with cloud credentials and local IndexedDB access introduces five primary threat categories:

| Threat ID | Threat Category | Attack Vector | Severity | Mitigation Control |
| :--- | :--- | :--- | :--- | :--- |
| **THR-01** | **Stored Cross-Site Scripting (XSS) via EPUB Markup** | Malicious `<script>`, `<svg onload>`, `<img onerror>`, `javascript:` hrefs, `<iframe srcdoc>`, or MathML/XHTML namespace confusion inside book chapters attempting to steal Supabase JWTs or read IndexedDB. | **Critical** | **Dual-Layer Defense (`ADR-002`, `ADR-004`)**: Import-time strict `DOMPurify` XHTML/SVG sanitization + runtime rendering inside `<iframe sandbox="allow-same-origin">` (which disables all script execution at the browser C++ engine level). |
| **THR-02** | **Decompression Bomb (ZIP Bomb) & Memory Denial-of-Service** | A 500KB `.epub` archive containing highly compressed entries that expand to 10GB in memory, crashing the browser tab or exhausting IndexedDB quota. | **High** | Streaming `fflate` decompression in `epub-import.worker.ts` enforcing strict byte, ratio, and entry-count circuit breakers before allocation. |
| **THR-03** | **Path Traversal (Zip-Slip) & Virtual URL Poisoning** | Archive entries with paths like `../../index.html` or `/epub-res/other-book/chapter.xhtml` attempting to overwrite or read outside the book's namespace. | **High** | Strict POSIX path canonicalization during unpacking; reject any entry resolving above the archive root (`..`) or containing null bytes. |
| **THR-04** | **Privacy Leakage & Tracking Beacons Inside EPUBs (SSRF / Web Bugs)** | Chapter HTML or CSS referencing external tracking pixels (`<img src="https://tracker.example/pixel.gif">`, `@import url("https://...")`, `<link rel="dns-prefetch">`) that leak the user's IP address and reading habits every time they open a chapter. | **High** | Import-time sanitizer strips all external `http://` and `https://` sub-resource URLs (`src`, `href` on `<link>`, `background-image`, `@import`), plus Service Worker `/epub-res/` CSP blocks external network loads inside the iframe. |
| **THR-05** | **Cross-Tenant Cloud Data or Storage Access (IDOR)** | Unauthorized access to another user's rows in PostgreSQL or `.epub`/`.webp` objects in Supabase Storage. | **Critical** | Mandatory Row-Level Security (`(SELECT auth.uid()) = user_id`) on every PostgreSQL table and private Supabase Storage buckets scoped to `{auth.uid()}/{book_id}.*`. |

---

## 2. EPUB Archive Validation & Decompression Limits (`src/engine/unpacker.ts`)

Every file passed to `epub-import.worker.ts` must pass these sequential gates before DOM parsing begins:

1. **Magic Byte Verification**:
   - First 4 bytes must equal `50 4B 03 04` (standard ZIP local file header).
2. **Archive Size & Entry Circuit Breakers**:
   - **Max Compressed File Size**: `200 MB` (`209,715,200` bytes).
   - **Max Total Uncompressed Size**: `250 MB` (`262,144,000` bytes) tracked cumulatively across all unpacked entries.
   - **Max Single Entry Uncompressed Size**: `50 MB` (`52,428,800` bytes).
   - **Max Compression Ratio per Entry**: `100 : 1` (for any entry with uncompressed size $> 64\text{KB}$).
   - **Max Total Archive Entries**: `5,000` files.
   - If any threshold is exceeded, the worker immediately terminates decompression and throws `EpubZipBombDetectedError`.
3. **Path Normalization & Zip-Slip Rejection**:
   - All ZIP entry filenames are normalized using POSIX forward slashes, URL-decoded once, stripped of leading slashes, and resolved segment-by-segment.
   - Any entry containing `\0`, control characters, or resolving with a leading `..` segment is rejected immediately.
4. **XML Entity Expansion (XXE / Billion Laughs) Prevention**:
   - Before passing `container.xml`, `.opf`, `.ncx`, or `.xhtml` files to `DOMParser`, scan the raw string for `<!ENTITY` declarations. Any archive declaring custom XML entities (`<!DOCTYPE ... [ <!ENTITY ... ]>`) is rejected to prevent exponential entity expansion attacks.

---

## 3. Canonical XHTML, SVG & CSS Sanitization Specification (`src/engine/sanitizer.ts`)

### 3.1 `DOMPurify` Hardened Configuration
During import in `epub-import.worker.ts` (or using `linkedom` / worker-safe DOM parser + `DOMPurify`), every XHTML and SVG document is sanitized with the following strict allowlist policy:

```ts
export const EPUB_DOMPURIFY_CONFIG = {
  WHOLE_DOCUMENT: true,
  RETURN_DOM: true,
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: true,
  FORBID_TAGS: [
    'script', 'noscript', 'iframe', 'frame', 'frameset', 'object', 'embed',
    'applet', 'form', 'input', 'button', 'select', 'textarea', 'option',
    'base', 'meta', 'audio', 'video', 'canvas', 'portal', 'slot', 'template'
  ],
  FORBID_ATTR: [
    'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur',
    'onsubmit', 'onkeydown', 'onkeyup', 'onpointerdown', 'onpointerup',
    'srcdoc', 'formaction', 'xlink:actuate', ' ping'
  ],
  ADD_ATTR: ['epub:type', 'xml:lang', 'xmlns', 'xmlns:epub', 'viewBox', 'preserveAspectRatio'],
};
```

### 3.2 Post-Sanitization AST Hooks
1. **External Sub-Resource Stripping (Anti-Beacon Hook)**:
   - For every `<img src>`, `<image href>`, `<image xlink:href>`, and `<link href>`:
     - If the URL starts with `http://`, `https://`, `//`, `javascript:`, `vbscript:`, or `data:text/html`, remove the attribute and replace external images with an offline placeholder icon attribute (`data-blocked-external-src`).
     - Only relative archive paths (resolved against the chapter's directory inside `/epub-res/{bookId}/`) and safe `data:image/(png|jpeg|webp|gif|svg+xml)` URIs are permitted.
2. **Hyperlink (`<a href>`) Sanitization**:
   - `javascript:`, `data:`, `vbscript:`, and `file:` URIs are stripped (`removeAttribute('href')`).
   - External `http://` and `https://` links are marked with `data-external-link="true" rel="noopener noreferrer" target="_blank"` and intercepted by the reader controller to ask user confirmation before opening outside the PWA.
3. **Stylesheet (`<style>` and `.css`) Sanitization**:
   - Strip `@import` rules pointing to external `http(s)://` origins.
   - Strip `url(...)` functions pointing to external `http(s)://` origins.
   - Strip `position: fixed` rules from publisher CSS so publisher elements cannot break out of CSS multi-column pagination geometry.

---

## 4. Sandboxed Iframe & Content Security Policy (CSP)

### 4.1 Iframe Sandbox Contract (`ADR-002`)
The reader mounts chapters inside:
```html
<iframe
  title="Book Reader Viewport"
  sandbox="allow-same-origin"
  referrerpolicy="no-referrer"
/>
```
- Because `allow-scripts` is **omitted**, the browser kernel disables JavaScript execution inside the iframe completely—even inline event handlers (`onload`, `onerror`), `<script>` blocks, and `javascript:` URIs cannot execute.
- Because `allow-same-origin` is **included**, the parent React controller (`src/engine/viewport.ts`) can synchronously read `iframe.contentDocument`, construct DOM `Range` objects, register `CSS.highlights`, and attach pointer/selection listeners from the parent execution context.
- Because `allow-top-navigation`, `allow-popups`, `allow-forms`, and `allow-modals` are **omitted**, the chapter content cannot navigate the top window, spawn popups, submit forms, or trigger native alert dialogs.

### 4.2 Service Worker Virtual Resource Response Headers (`src/sw.ts`)
Every response served by `/epub-res/{bookId}/{path}` includes:
```http
Content-Security-Policy: default-src 'none'; style-src 'self' 'unsafe-inline' blob: data:; img-src 'self' blob: data:; font-src 'self' blob: data:; media-src 'none'; script-src 'none'; connect-src 'none'; frame-ancestors 'self';
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cache-Control: private, no-store
```

### 4.3 Application Shell HTTP Security Headers
For the static SPA host (`_headers` / `vercel.json` / `nginx.conf`):
```http
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://*.supabase.co; font-src 'self' blob: data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.dictionaryapi.dev; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self';
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
```

---

## 5. Authentication, Session Lifecycle & Shared-Device Privacy (`ADR-013`)

1. **Zero-Telemetry Privacy Guarantee**:
   - No third-party analytics, crash trackers, or advertising SDKs are included.
   - The only external network endpoints contacted by the application are the user's configured Supabase project URL (when signed in) and `https://api.dictionaryapi.dev` (when looking up a word online).
2. **Markdown Note Sanitization**:
   - User-authored Markdown notes attached to highlights are rendered using safe React components (`react-markdown` without `rehype-raw`, or sanitized via `DOMPurify` before rendering) so imported backup JSON files or synced notes cannot trigger Self-XSS.
3. **Secure Sign-Out & Shared-Computer Wipe**:
   - Signing out presents an explicit modal:
     - **Option 1 — Sign Out & Keep Local Library**: Clears Supabase JWT tokens from `localStorage`, converts local records back to `userId = 'local'`, and stops cloud sync.
     - **Option 2 — Sign Out & Wipe Device Data**: Calls `await db.delete()`, deletes all Workbox runtime caches, unregisters the Service Worker, and clears `localStorage` / `sessionStorage`.
