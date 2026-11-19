import { db } from '../db/database';
import { encodeArchivePath, resolveArchiveHref } from './paths';

export class ResourceLoader {
  private activeBlobUrls: Set<string> = new Set();

  /**
   * Cleans up all active Object URLs created for blob fallback.
   */
  public revokeAll(): void {
    for (const url of this.activeBlobUrls) {
      URL.revokeObjectURL(url);
    }
    this.activeBlobUrls.clear();
  }

  /**
   * Returns a URL or srcdoc content for rendering a chapter.
   * If Service Worker is active, uses virtual URL /epub-res/{bookId}/{path}.
   * Otherwise, rewrites sub-resources to blob URLs and returns srcdoc.
   */
  public async loadChapterSource(
    bookId: string,
    chapterPath: string,
  ): Promise<{ type: 'url' | 'srcdoc'; value: string }> {
    const isSwControlling =
      typeof navigator !== 'undefined' &&
      navigator.serviceWorker &&
      Boolean(navigator.serviceWorker.controller);

    if (isSwControlling) {
      const url = `/epub-res/${encodeURIComponent(bookId)}/${encodeArchivePath(chapterPath)}`;
      return { type: 'url', value: url };
    }

    // Fallback: Rewrite relative assets to Object URLs
    this.revokeAll();

    const chapterRes = await db.book_resources.get([bookId, chapterPath]);
    if (!chapterRes) {
      throw new Error(`Chapter resource not found: ${chapterPath}`);
    }

    const htmlText = new TextDecoder('utf-8').decode(chapterRes.data);
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlText, 'text/html');

    // Rewrite relative sub-resources (<link rel="stylesheet">, <img src>, <image href>)
    const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'));
    for (const link of links) {
      const href = link.getAttribute('href');
      if (href) {
        const resolved = resolveArchiveHref(chapterPath, href);
        if (resolved) {
          const blobUrl = await this.getOrCreateBlobUrl(bookId, resolved.path);
          if (blobUrl) link.setAttribute('href', blobUrl);
        }
      }
    }

    const imgs = Array.from(doc.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src');
      if (src) {
        const resolved = resolveArchiveHref(chapterPath, src);
        if (resolved) {
          const blobUrl = await this.getOrCreateBlobUrl(bookId, resolved.path);
          if (blobUrl) img.setAttribute('src', blobUrl);
        }
      }
    }

    return { type: 'srcdoc', value: doc.documentElement.outerHTML };
  }

  private async getOrCreateBlobUrl(bookId: string, assetPath: string): Promise<string | null> {
    const res = await db.book_resources.get([bookId, assetPath]);
    if (!res) return null;

    const blob = new Blob([res.data as BlobPart], { type: res.mediaType });
    const url = URL.createObjectURL(blob);
    this.activeBlobUrls.add(url);
    return url;
  }
}
