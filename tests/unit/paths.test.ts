import { describe, expect, it } from 'vitest';
import {
  dirname,
  guessMediaType,
  normalizeArchivePath,
  relativeHref,
  resolveArchiveHref,
} from '../../src/engine/paths';
import { EpubImportError } from '../../src/engine/errors';

describe('Archive Path & Href Utilities', () => {
  it('normalizes valid archive paths', () => {
    expect(normalizeArchivePath('OEBPS/Text/ch1.xhtml')).toBe('OEBPS/Text/ch1.xhtml');
    expect(normalizeArchivePath('OEBPS/./Text/../Text/ch1.xhtml')).toBe('OEBPS/Text/ch1.xhtml');
    expect(normalizeArchivePath('\\OEBPS\\Text\\ch1.xhtml')).toBe('OEBPS/Text/ch1.xhtml');
  });

  it('rejects path traversal (Zip-Slip)', () => {
    expect(() => normalizeArchivePath('../../etc/passwd')).toThrow(EpubImportError);
    expect(() => normalizeArchivePath('OEBPS/../../secret.txt')).toThrow(EpubImportError);
    expect(() => normalizeArchivePath('ch\u0000.xhtml')).toThrow(EpubImportError);
  });

  it('computes dirname correctly', () => {
    expect(dirname('OEBPS/Text/ch1.xhtml')).toBe('OEBPS/Text');
    expect(dirname('mimetype')).toBe('');
    expect(dirname('OEBPS/content.opf')).toBe('OEBPS');
  });

  it('resolves relative archive hrefs with fragment parsing', () => {
    const res1 = resolveArchiveHref('OEBPS/Text/ch1.xhtml', '../Styles/main.css');
    expect(res1).toEqual({ path: 'OEBPS/Styles/main.css', fragment: null });

    const res2 = resolveArchiveHref('OEBPS/Text/ch1.xhtml', 'ch2.xhtml#section-1');
    expect(res2).toEqual({ path: 'OEBPS/Text/ch2.xhtml', fragment: 'section-1' });

    const res3 = resolveArchiveHref('OEBPS/Text/ch1.xhtml', '#local-fn');
    expect(res3).toEqual({ path: 'OEBPS/Text/ch1.xhtml', fragment: 'local-fn' });

    // External and absolute paths return null
    expect(resolveArchiveHref('OEBPS/Text/ch1.xhtml', 'https://example.com/fig.png')).toBeNull();
    expect(resolveArchiveHref('OEBPS/Text/ch1.xhtml', '/absolute/path')).toBeNull();
  });

  it('computes relative href between documents', () => {
    expect(relativeHref('OEBPS/Text/ch1.xhtml', 'OEBPS/Styles/main.css')).toBe('../Styles/main.css');
    expect(relativeHref('OEBPS/Text/ch1.xhtml', 'OEBPS/Text/ch2.xhtml')).toBe('ch2.xhtml');
  });

  it('guesses media types accurately', () => {
    expect(guessMediaType('ch.xhtml')).toBe('application/xhtml+xml');
    expect(guessMediaType('ch.html')).toBe('application/xhtml+xml');
    expect(guessMediaType('style.css')).toBe('text/css');
    expect(guessMediaType('cover.jpg')).toBe('image/jpeg');
    expect(guessMediaType('font.woff2')).toBe('font/woff2');
  });
});
