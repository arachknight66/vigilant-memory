import { db } from '../db/database';
import type { TextAnchor } from '../types/domain';
import { resolveArchiveHref } from './paths';

export interface FootnoteContent {
  id: string;
  title: string;
  html: string;
  text: string;
  targetHref: string;
}

export interface BackStackEntry {
  anchor: TextAnchor;
  label: string;
  chapterTitle: string;
}

export class NavigationBackStack {
  private backStack: BackStackEntry[] = [];
  private forwardStack: BackStackEntry[] = [];
  private maxDepth: number = 50;

  public push(entry: BackStackEntry): void {
    this.backStack.push(entry);
    if (this.backStack.length > this.maxDepth) {
      this.backStack.shift();
    }
    this.forwardStack = [];
  }

  public canGoBack(): boolean {
    return this.backStack.length > 0;
  }

  public canGoForward(): boolean {
    return this.forwardStack.length > 0;
  }

  public popBack(currentEntry: BackStackEntry): BackStackEntry | null {
    const prev = this.backStack.pop();
    if (prev) {
      this.forwardStack.push(currentEntry);
      return prev;
    }
    return null;
  }

  public popForward(currentEntry: BackStackEntry): BackStackEntry | null {
    const next = this.forwardStack.pop();
    if (next) {
      this.backStack.push(currentEntry);
      return next;
    }
    return null;
  }

  public peek(): BackStackEntry | null {
    return this.backStack[this.backStack.length - 1] ?? null;
  }

  public clear(): void {
    this.backStack = [];
    this.forwardStack = [];
  }
}

/**
 * Checks whether an <a> element represents a footnote or endnote reference.
 */
export function isFootnoteLink(anchorEl: HTMLAnchorElement): boolean {
  const epubType = anchorEl.getAttribute('epub:type') || '';
  const role = anchorEl.getAttribute('role') || '';
  const className = anchorEl.className || '';
  const id = anchorEl.id || '';
  const rel = anchorEl.getAttribute('rel') || '';

  if (epubType.split(/\s+/).includes('noteref') || role === 'doc-noteref') {
    return true;
  }

  const pattern = /(?:footnote|endnote|noteref|^fn\b|rearnote)/i;
  return pattern.test(className) || pattern.test(id) || pattern.test(rel);
}

/**
 * Extracts the footnote content from the target chapter element without navigating away.
 */
export async function extractFootnoteContent(
  bookId: string,
  currentChapterPath: string,
  rawHref: string,
): Promise<FootnoteContent | null> {
  const resolved = resolveArchiveHref(currentChapterPath, rawHref);
  if (!resolved || !resolved.fragment) return null;

  const targetPath = resolved.path;
  const targetId = resolved.fragment;

  const resource = await db.book_resources.get([bookId, targetPath]);
  if (!resource) return null;

  const html = new TextDecoder('utf-8').decode(resource.data);
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const targetEl = doc.getElementById(targetId);
  if (!targetEl) return null;

  // Clone and remove back-links (e.g. "↩", "Return")
  const clone = targetEl.cloneNode(true) as HTMLElement;
  const backLinks = clone.querySelectorAll('a');
  for (const a of Array.from(backLinks)) {
    const text = a.textContent?.trim() || '';
    if (text === '↩' || text.toLowerCase() === 'return' || text.toLowerCase() === 'back') {
      a.remove();
    }
  }

  return {
    id: targetId,
    title: `Note [${targetId}]`,
    html: clone.innerHTML,
    text: clone.textContent?.trim() || '',
    targetHref: rawHref,
  };
}
