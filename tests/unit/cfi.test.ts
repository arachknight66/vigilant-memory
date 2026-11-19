import { describe, expect, it } from 'vitest';
import {
  escapeCfiAssertion,
  rangeToTextAnchor,
  textAnchorToRange,
  unescapeCfiAssertion,
} from '../../src/engine/cfi';

describe('Dual-Anchor EPUB CFI Engine (ADR-004)', () => {
  it('escapes and unescapes CFI assertion special characters', () => {
    const raw = 'chapter[1],part(2);special^chars';
    const escaped = escapeCfiAssertion(raw);
    expect(escaped).toBe('chapter^[1^]^,part^(2^)^;special^^chars');
    expect(unescapeCfiAssertion(escaped)).toBe(raw);
  });

  function setupTestDocument(): Document {
    const html = `<!DOCTYPE html>
<html>
<head><title>Test Chapter</title></head>
<body>
  <div id="intro">
    <h1>Chapter 1: Down the Rabbit Hole</h1>
    <p id="p1">Alice was beginning to get very tired of sitting by her sister on the bank.</p>
    <p id="p2">So she was considering in her own mind, whether the pleasure of making a daisy-chain would be worth the trouble.</p>
  </div>
</body>
</html>`;
    return new DOMParser().parseFromString(html, 'text/html');
  }

  it('generates canonical CFI and round-trips Range perfectly (Tier 1)', () => {
    const doc = setupTestDocument();
    const p1 = doc.getElementById('p1')!;
    const textNode = p1.firstChild!;

    // Select "beginning to get very tired"
    const range = doc.createRange();
    range.setStart(textNode, 10);
    range.setEnd(textNode, 37);

    const anchor = rangeToTextAnchor(doc, range, 0, 'ch1');
    expect(anchor.cfi).toContain('/6/2[ch1]!');
    expect(anchor.quote.exact).toBe('beginning to get very tired');
    expect(anchor.startCharOffset).toBeGreaterThan(0);
    expect(anchor.endCharOffset).toBe(anchor.startCharOffset + 27);

    const resolved = textAnchorToRange(doc, anchor);
    expect(resolved).not.toBeNull();
    expect(resolved!.toString()).toBe('beginning to get very tired');
    expect(resolved!.startContainer).toBe(textNode);
    expect(resolved!.startOffset).toBe(10);
    expect(resolved!.endOffset).toBe(37);
  });

  it('resolves collapsed point anchors (reading position markers)', () => {
    const doc = setupTestDocument();
    const p2 = doc.getElementById('p2')!;
    const textNode = p2.firstChild!;

    const range = doc.createRange();
    range.setStart(textNode, 7);
    range.setEnd(textNode, 7);

    const anchor = rangeToTextAnchor(doc, range, 0, 'ch1');
    expect(anchor.cfi).toMatch(/^epubcfi\(/);
    expect(anchor.startCharOffset).toBe(anchor.endCharOffset);
    expect(anchor.quote.exact.length).toBeGreaterThan(0);

    const resolved = textAnchorToRange(doc, anchor);
    expect(resolved).not.toBeNull();
    expect(resolved!.collapsed).toBe(true);
    expect(resolved!.startOffset).toBe(7);
  });

  it('Tier 2 fallback: resolves via character offsets when CFI is corrupted', () => {
    const doc = setupTestDocument();
    const p1 = doc.getElementById('p1')!;
    const textNode = p1.firstChild!;

    const range = doc.createRange();
    range.setStart(textNode, 0);
    range.setEnd(textNode, 5); // "Alice"

    const anchor = rangeToTextAnchor(doc, range, 0, 'ch1');
    // Corrupt CFI path
    anchor.cfi = 'epubcfi(/6/2[ch1]!/99/99:0)';

    const resolved = textAnchorToRange(doc, anchor);
    expect(resolved).not.toBeNull();
    expect(resolved!.toString()).toBe('Alice');
  });

  it('Tier 3 fallback: resolves via quote context when CFI and offsets are shifted', () => {
    const doc = setupTestDocument();

    const anchor = {
      cfi: 'epubcfi(/6/2[ch1]!/99/99:0)',
      spineIndex: 0,
      startCharOffset: 9999, // wrong offset
      endCharOffset: 10011,
      quote: {
        exact: 'daisy-chain',
        prefix: 'pleasure of making a ',
        suffix: ' would be worth',
      },
    };

    const resolved = textAnchorToRange(doc, anchor);
    expect(resolved).not.toBeNull();
    expect(resolved!.toString()).toBe('daisy-chain');
  });
});
