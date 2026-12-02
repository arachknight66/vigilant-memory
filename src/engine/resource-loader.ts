import { db } from '../db/database';
import { encodeArchivePath, resolveArchiveHref } from './paths';

export class ResourceLoader {
  private urls = new Map<string, string>();
  private disposed = false;

  public revokeAll(): void {
    this.disposed = true;
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
  }

  public async loadChapterSource(
    bookId: string,
    chapterPath: string,
    signal?: AbortSignal,
  ): Promise<{ type: 'url' | 'srcdoc'; value: string }> {
    const assertActive = () => {
      if (this.disposed || signal?.aborted) throw new DOMException('Chapter load aborted', 'AbortError');
    };
    assertActive();
    if (navigator.serviceWorker?.controller) {
      const url = `/epub-res/${encodeURIComponent(bookId)}/${encodeArchivePath(chapterPath)}`;
      try {
        const response = await fetch(url, { signal });
        const type = response.headers.get('content-type') ?? '';
        await response.body?.cancel();
        if (response.ok && type.includes('html')) return { type: 'url', value: url };
      } catch {
        assertActive();
      }
    }

    const chapter = await db.book_resources.get([bookId, chapterPath]);
    assertActive();
    if (!chapter) throw new Error('This chapter is unavailable on this device.');

    const doc = new DOMParser().parseFromString(new TextDecoder().decode(chapter.data), 'text/html');
    const policy = doc.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "default-src 'none'; style-src 'unsafe-inline' blob:; img-src blob: data:; font-src blob: data:";
    doc.head.prepend(policy);

    for (const element of doc.querySelectorAll('link[rel="stylesheet"], img, image, source')) {
      const attribute = element.matches('link') ? 'href' : element.matches('image')
        ? (element.hasAttribute('href') ? 'href' : 'xlink:href') : 'src';
      const destination = element.getAttribute(attribute);
      element.removeAttribute('srcset');
      if (!destination || destination.startsWith('data:image/')) continue;
      const url = await this.assetUrl(bookId, chapterPath, destination, new Set());
      if (url) element.setAttribute(attribute, url);
      else element.removeAttribute(attribute);
    }
    for (const element of doc.querySelectorAll('style, [style]')) {
      if (element.matches('style')) {
        element.textContent = await this.rewriteCss(bookId, chapterPath, element.textContent ?? '', new Set());
      }
      if (element.hasAttribute('style')) {
        element.setAttribute('style', await this.rewriteCss(bookId, chapterPath, element.getAttribute('style') ?? '', new Set()));
      }
    }
    assertActive();
    return { type: 'srcdoc', value: '<!doctype html>' + doc.documentElement.outerHTML };
  }

  private async rewriteCss(bookId: string, path: string, css: string, parents: Set<string>): Promise<string> {
    const matches = css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)|(@import\s+)(?:"([^"]*)"|'([^']*)')/gi);
    let result = '';
    let end = 0;
    for (const match of matches) {
      const href = (match[1] ?? match[2] ?? match[3] ?? match[5] ?? match[6]).trim();
      const url = href.startsWith('#') || /^data:(?:image|font)\//i.test(href)
        ? href : await this.assetUrl(bookId, path, href, parents);
      result += css.slice(end, match.index) + (match[4] ?? '') + `url(${JSON.stringify(url ?? 'about:blank')})`;
      end = match.index + match[0].length;
    }
    return result + css.slice(end);
  }

  private async assetUrl(bookId: string, path: string, href: string, parents: Set<string>): Promise<string | null> {
    const destination = resolveArchiveHref(path, href);
    if (!destination || parents.has(destination.path) || this.disposed) return null;
    let url = this.urls.get(destination.path);
    if (!url) {
      const resource = await db.book_resources.get([bookId, destination.path]);
      if (!resource) return null;
      const content = resource.mediaType === 'text/css'
        ? await this.rewriteCss(bookId, destination.path, new TextDecoder().decode(resource.data), new Set([...parents, destination.path]))
        : resource.data as BlobPart;
      if (this.disposed) return null;
      url = URL.createObjectURL(new Blob([content], { type: resource.mediaType }));
      this.urls.set(destination.path, url);
    }
    return url + (destination.fragment ? '#' + encodeURIComponent(destination.fragment) : '');
  }
}
