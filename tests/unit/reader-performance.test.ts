import { afterEach, describe, it, expect, vi } from 'vitest';
import { getChapterTextIndex, invalidateChapterTextIndex, rangeToTextAnchor } from '../../src/engine/cfi';
import { syncChapterHighlights } from '../../src/engine/highlights';
import { ResourceLoader } from '../../src/engine/resource-loader';
import { db } from '../../src/db/database';
import type { AnnotationRecord } from '../../src/types/domain';

describe('reader chapter caches and fallback', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  it('reuses canonical text node references until explicitly invalidated', () => {
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = '<p>hello <b>world</b></p>';
    const walk = vi.spyOn(doc, 'createTreeWalker');
    expect(getChapterTextIndex(doc.body).text).toBe('hello world');
    expect(getChapterTextIndex(doc.body).nodes).toBe(getChapterTextIndex(doc.body).nodes);
    expect(walk).toHaveBeenCalledTimes(1);
    invalidateChapterTextIndex(doc.body);
    getChapterTextIndex(doc.body);
    expect(walk).toHaveBeenCalledTimes(2);
  });

  it('paints visible highlights and search without changing canonical text in older browsers', () => {
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = '<p>hello world</p>';
    const range = doc.createRange();
    range.selectNodeContents(doc.body.firstChild!.firstChild!);
    const anchor = rangeToTextAnchor(doc, range, 0, 'chapter');
    const rect = { left: 2, top: 4, right: 32, bottom: 14, width: 30, height: 10 };
    const resolvedText: string[] = [];
    Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: vi.fn(function (this: Range) { resolvedText.push(this.toString()); return [rect]; }) });
    const win = { innerWidth: 100, innerHeight: 100 } as Window;
    const annotation = { id: 'a', type: 'highlight', color: 'yellow', anchor } as AnnotationRecord;
    syncChapterHighlights(win, doc, [annotation], anchor);
    expect(doc.querySelectorAll('#__vm_highlight_overlay rect')).toHaveLength(2);
    expect(doc.body.textContent).toBe('hello world');
    expect(doc.querySelector('mark, span')).toBeNull();
    const createRange = vi.spyOn(doc, 'createRange');
    syncChapterHighlights(win, doc, [annotation], anchor);
    expect(createRange).not.toHaveBeenCalled();
    const changed = { ...annotation, anchor: { ...anchor, cfi: 'invalid', startCharOffset: 6, endCharOffset: 11, quote: { exact: 'world', prefix: 'hello ', suffix: '' } } };
    const hits = syncChapterHighlights(win, doc, [changed]);
    expect(hits.get('a')?.annotation.anchor.quote.exact).toBe('world');
    expect(resolvedText.at(-1)).toBe('world');
    expect(createRange).toHaveBeenCalled();
    Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: vi.fn(() => [{ ...rect, left: 200, right: 230 }]) });
    syncChapterHighlights(win, doc, [changed], anchor);
    expect(doc.querySelectorAll('#__vm_highlight_overlay rect')).toHaveLength(0);
    vi.restoreAllMocks();
  });
  it('falls through collapsed search CFIs to the canonical nonempty match', () => {
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = '<p>Alice followed the rabbit through the garden.</p>';
    const source = doc.body.textContent!;
    const offset = source.indexOf('rabbit');
    const anchor = {
      cfi: 'epubcfi(/6/2!/4/2:0)', spineIndex: 0,
      startCharOffset: offset, endCharOffset: offset + 6,
      quote: { exact: 'rabbit', prefix: 'Alice followed the ', suffix: ' through the garden.' },
    };
    const measured: string[] = [];
    Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: function (this: Range) {
      measured.push(this.toString());
      return this.collapsed ? [] : [{ left: 10, right: 60, top: 20, bottom: 40, width: 50, height: 20 }];
    } });
    syncChapterHighlights({ innerWidth: 100, innerHeight: 100 } as Window, doc, [], anchor);
    expect(measured).toEqual(['rabbit']);
    expect(doc.querySelectorAll('#__vm_highlight_overlay rect')).toHaveLength(1);
  });

  it('releases chapter object URLs and refuses work after disposal', async () => {
    const chapter = new TextEncoder().encode('<html><body><img src="cover.png" /></body></html>');
    const image = new Uint8Array([1, 2, 3]);
    await db.book_resources.bulkPut([
      { bookId: 'book', path: 'chapter.xhtml', mediaType: 'application/xhtml+xml', data: chapter, byteLength: chapter.length },
      { bookId: 'book', path: 'cover.png', mediaType: 'image/png', data: image, byteLength: image.length },
    ]);
    const revoke = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => 'blob:chapter-asset');
      static revokeObjectURL = revoke;
    });
    const loader = new ResourceLoader();
    const source = await loader.loadChapterSource('book', 'chapter.xhtml');
    expect(source.type).toBe('srcdoc');
    expect(source.value).toContain('blob:chapter-asset');
    loader.revokeAll();
    expect(revoke).toHaveBeenCalledWith('blob:chapter-asset');
    await expect(loader.loadChapterSource('book', 'chapter.xhtml')).rejects.toMatchObject({ name: 'AbortError' });
  });

});
