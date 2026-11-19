import { describe, expect, it } from 'vitest';
import { extractSearchBlocks, indexSpineChapter, offsetToGlobalLocation } from '../../src/engine/indexer';
import { parseXml } from '../../src/engine/xml';
import type { SpineItem } from '../../src/types/domain';

describe('Global Location & Search Chunker Indexer', () => {
  const spineItem: SpineItem = {
    index: 0,
    idref: 'ch1',
    href: 'Text/ch1.xhtml',
    mediaType: 'application/xhtml+xml',
    linear: true,
  };

  it('extracts search blocks with accurate character offsets relative to body.textContent', () => {
    const xhtml = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <h1>The Hobbit</h1>
  <p>In a hole in the ground there lived a hobbit.</p>
  <p>Not a nasty, dirty, wet hole, filled with the ends of worms and an oozy smell.</p>
</body>
</html>`;

    const doc = parseXml(xhtml);
    const body = doc.getElementsByTagName('body')[0];
    const fullText = body.textContent ?? '';

    const blocks = extractSearchBlocks(body);
    expect(blocks.length).toBe(3);

    expect(blocks[0].text).toBe('The Hobbit');
    expect(fullText.slice(blocks[0].startCharOffset, blocks[0].endCharOffset)).toBe('The Hobbit');

    expect(blocks[1].text).toBe('In a hole in the ground there lived a hobbit.');
    expect(fullText.slice(blocks[1].startCharOffset, blocks[1].endCharOffset)).toBe(
      'In a hole in the ground there lived a hobbit.',
    );

    expect(blocks[2].text).toBe(
      'Not a nasty, dirty, wet hole, filled with the ends of worms and an oozy smell.',
    );
    expect(fullText.slice(blocks[2].startCharOffset, blocks[2].endCharOffset)).toBe(
      'Not a nasty, dirty, wet hole, filled with the ends of worms and an oozy smell.',
    );
  });

  it('computes 1,500-char Global Location intervals', () => {
    const xhtml = `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><body><p>${'A'.repeat(3200)}</p></body></html>`;

    const doc = parseXml(xhtml);
    const res = indexSpineChapter(doc, spineItem, 0, 'book-1', 'Chapter 1');

    expect(res.charLength).toBe(3200);
    expect(res.locationEntry.startLocation).toBe(1);
    // 3200 chars starting at 0: 0..1499 is Loc 1, 1500..2999 is Loc 2, 3000..3199 is Loc 3
    expect(res.locationEntry.endLocation).toBe(3);
  });

  it('converts character offset to global location and percentage', () => {
    const locationMap = [
      {
        spineIndex: 0,
        idref: 'ch1',
        href: 'ch1.xhtml',
        charLength: 1500,
        cumulativeStartChar: 0,
        startLocation: 1,
        endLocation: 1,
      },
      {
        spineIndex: 1,
        idref: 'ch2',
        href: 'ch2.xhtml',
        charLength: 1500,
        cumulativeStartChar: 1500,
        startLocation: 2,
        endLocation: 2,
      },
    ];

    const p1 = offsetToGlobalLocation(0, 0, locationMap);
    expect(p1.globalLocation).toBe(1);
    expect(p1.progressPercentage).toBe(0);

    const p2 = offsetToGlobalLocation(1, 0, locationMap);
    expect(p2.globalLocation).toBe(2);
    expect(p2.progressPercentage).toBe(50);

    const p3 = offsetToGlobalLocation(1, 1500, locationMap);
    expect(p3.globalLocation).toBe(3);
    expect(p3.progressPercentage).toBe(100);
  });
});
