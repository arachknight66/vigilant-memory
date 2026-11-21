import { db } from '../db/database';
import { getDefaultHlc } from '../sync/hlc';
import type { LocalBookRecord, BookResourceRecord, SpineItem, TocItem, SpineLocationEntry } from '../types/domain';

interface ClassicDef {
  title: string;
  author: string;
  readingStatus: 'unread' | 'reading' | 'completed';
  progressPercentage: number;
  chapters: { title: string; content: string }[];
}

const CLASSIC_BOOKS: ClassicDef[] = [
  {
    title: 'Treasure Island',
    author: 'Robert Louis Stevenson',
    readingStatus: 'unread',
    progressPercentage: 0,
    chapters: [
      {
        title: 'The Old Sea-dog at the Admiral Benbow',
        content: `<h1>Part One: The Old Buccaneer</h1>
<h2>Chapter 1: The Old Sea-dog at the Admiral Benbow</h2>
<p>Squire Trelawney, Dr. Livesey, and the rest of these gentlemen having asked me to write down the whole particulars about Treasure Island, from the beginning to the end, keeping nothing back but the bearings of the island, and that only because there is still treasure not yet lifted, I take up my pen in the year of grace 17__ and go back to the time when my father kept the Admiral Benbow inn and the brown old seaman with the sabre cut first took up his lodging under our roof.</p>
<p>I remember him as if it were yesterday, as he came plodding to the inn door, his sea-chest following behind him in a hand-barrow—a tall, strong, heavy, nut-brown man, his tarry pigtail falling over the shoulder of his soiled blue coat, his hands ragged and scarred, with black, broken nails, and the sabre cut across one cheek, a dirty, livid white.</p>
<p>I remember him looking round the cove and whistling to himself as he did so, and then breaking out in that old sea-song that he sang so often afterwards:</p>
<blockquote>'Fifteen men on the dead man's chest—<br/>Yo-ho-ho, and a bottle of rum!'</blockquote>`,
      },
      {
        title: 'Black Dog Appears and Disappears',
        content: `<h2>Chapter 2: Black Dog Appears and Disappears</h2>
<p>It was not very long after this that there occurred the first of the mysterious events that rid us at last of the captain, though not, as you will see, of his affairs. It was a bitter cold winter, with long, hard frosts and heavy gales; and it was plain from the first that my poor father was little likely to see the spring.</p>
<p>He sank daily, and my mother and I had all the inn upon our hands, and were kept so busy that we had little time to spend on our unamiable guest.</p>`,
      },
    ],
  },
  {
    title: 'Great Expectations',
    author: 'Charles Dickens',
    readingStatus: 'reading',
    progressPercentage: 35,
    chapters: [
      {
        title: 'Chapter 1',
        content: `<h1>Great Expectations</h1>
<h2>Chapter 1</h2>
<p>My father's family name being Pirrip, and my christian name Philip, my infant tongue could make of both names nothing longer or more explicit than Pip. So, I called myself Pip, and came to be called Pip.</p>
<p>I give Pirrip as my father's family name, on the authority of his tombstone and my sister—Mrs. Joe Gargery, who married the blacksmith. As I never saw my father or my mother, and never saw any likeness of either of them (for their days were long before the days of photographs), my first fancies regarding what they were like were unreasonably derived from their tombstones.</p>
<p>Ours was the marsh country, down by the river, within, as the river wound, twenty miles of the sea. My first most vivid and broad impression of the identity of things seems to me to have been gained on a memorable raw afternoon towards evening.</p>`,
      },
    ],
  },
  {
    title: 'Wuthering Heights',
    author: 'Emily Brontë',
    readingStatus: 'unread',
    progressPercentage: 0,
    chapters: [
      {
        title: 'Chapter 1',
        content: `<h1>Wuthering Heights</h1>
<h2>Chapter 1</h2>
<p>1801.—I have just returned from a visit to my landlord—the solitary neighbour that I shall be troubled with. This is certainly a beautiful country! In all England, I do not believe that I could have fixed on a situation so completely removed from the stir of society.</p>
<p>A perfect misanthropist’s heaven: and Mr. Heathcliff and I are such a suitable pair to divide the desolation between us. A capital fellow! He little imagined how my heart warmed towards him when I beheld his black eyes withdraw so suspiciously under their brows, as I rode up, and when his fingers sheltered themselves, with a jealous resolution, still further in his waistcoat, as I announced my name.</p>`,
      },
    ],
  },
  {
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    readingStatus: 'completed',
    progressPercentage: 100,
    chapters: [
      {
        title: 'Chapter 1',
        content: `<h1>Pride and Prejudice</h1>
<h2>Chapter 1</h2>
<p>It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.</p>
<p>However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.</p>
<p>'My dear Mr. Bennet,' said his lady to him one day, 'have you heard that Netherfield Park is let at last?'</p>`,
      },
    ],
  },
  {
    title: 'Little Women',
    author: 'Louisa May Alcott',
    readingStatus: 'unread',
    progressPercentage: 0,
    chapters: [
      {
        title: 'Playing Pilgrims',
        content: `<h1>Little Women</h1>
<h2>Chapter 1: Playing Pilgrims</h2>
<p>'Christmas won't be Christmas without any presents,' grumbled Jo, lying on the rug.</p>
<p>'It's so dreadful to be poor!' sighed Meg, looking down at her old dress.</p>
<p>'I don't think it's fair for some girls to have plenty of pretty things, and other girls nothing at all,' added little Amy, with an injured sniff.</p>
<p>'We've got Father and Mother, and each other,' said Beth contentedly from her corner.</p>`,
      },
    ],
  },
  {
    title: "Alice's Adventures in Wonderland",
    author: 'Lewis Carroll',
    readingStatus: 'reading',
    progressPercentage: 62,
    chapters: [
      {
        title: 'Down the Rabbit-Hole',
        content: `<h1>Alice's Adventures in Wonderland</h1>
<h2>Chapter 1: Down the Rabbit-Hole</h2>
<p>Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, 'and what is the use of a book,' thought Alice 'without pictures or conversation?'</p>
<p>So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.</p>`,
      },
    ],
  },
  {
    title: "Gulliver's Travels",
    author: 'Jonathan Swift',
    readingStatus: 'unread',
    progressPercentage: 0,
    chapters: [
      {
        title: 'A Voyage to Lilliput',
        content: `<h1>Gulliver's Travels</h1>
<h2>Part I: A Voyage to Lilliput</h2>
<p>My father had a small estate in Nottinghamshire: I was the third of five sons. He sent me to Emanuel College in Cambridge, at fourteen years old, where I resided three years, and applied myself close to my studies; but the charge of maintaining me, being too great for a narrow fortune, I was bound apprentice to Mr. James Bates, an eminent surgeon in London, with whom I continued four years.</p>`,
      },
    ],
  },
];

export async function seedClassicLibrary(userId = 'local'): Promise<number> {
  const now = new Date().toISOString();
  const hlc = getDefaultHlc().now();
  let count = 0;

  for (const def of CLASSIC_BOOKS) {
    const bookId = `classic-${def.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    
    // Check if already exists
    const existing = await db.books.get(bookId);
    if (existing && !existing.deletedAt) continue;

    const spine: SpineItem[] = [];
    const toc: TocItem[] = [];
    const locationMap: SpineLocationEntry[] = [];
    const resources: BookResourceRecord[] = [];
    let cumulativeChars = 0;

    def.chapters.forEach((chap, idx) => {
      const href = `chapter_${idx + 1}.xhtml`;
      const idref = `ch_${idx + 1}`;
      const charLength = chap.content.replace(/<[^>]+>/g, '').length;
      const startLocation = Math.floor(cumulativeChars / 1500) + 1;
      const endLocation = Math.floor((cumulativeChars + charLength) / 1500) + 1;

      spine.push({
        index: idx,
        idref,
        href,
        mediaType: 'application/xhtml+xml',
        linear: true,
      });

      toc.push({
        id: `toc_${idx + 1}`,
        label: chap.title,
        href,
        spineIndex: idx,
        fragment: null,
        children: [],
      });

      locationMap.push({
        spineIndex: idx,
        idref,
        href,
        charLength,
        cumulativeStartChar: cumulativeChars,
        startLocation,
        endLocation,
      });

      const fullHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>${chap.title}</title>
  <style>
    body { font-family: "Georgia", serif; line-height: 1.6; margin: 2rem 1.5rem; color: #2d241e; }
    h1 { font-size: 1.6rem; text-align: center; margin-bottom: 0.5rem; }
    h2 { font-size: 1.2rem; text-align: center; color: #6e4522; margin-bottom: 1.5rem; }
    p { margin-bottom: 1rem; text-indent: 1.5em; }
    blockquote { font-style: italic; margin: 1.5rem 2rem; color: #5a3c22; }
  </style>
</head>
<body>
${chap.content}
</body>
</html>`;

      resources.push({
        bookId,
        path: href,
        mediaType: 'application/xhtml+xml',
        data: new TextEncoder().encode(fullHtml),
        byteLength: fullHtml.length,
      });

      cumulativeChars += charLength;
    });

    const bookRecord: LocalBookRecord = {
      id: bookId,
      userId,
      fileHash: `hash-${bookId}`,
      fileSize: 1024 * 32,
      opfIdentifier: `urn:classic:${bookId}`,
      title: def.title,
      author: def.author,
      language: 'en',
      publisher: 'Classic Books Press',
      description: `Classic masterpiece by ${def.author}`,
      publishedDate: '1900',
      series: null,
      seriesIndex: null,
      metadataOverrides: {},
      readingStatus: def.readingStatus,
      totalChars: cumulativeChars,
      totalLocations: Math.ceil(cumulativeChars / 1500) || 1,
      spine,
      toc,
      locationMap,
      canonicalPosition: {
        anchor: {
          cfi: '/6/2[chapter_1.xhtml]!/4/2/1:0',
          spineIndex: 0,
          startCharOffset: 0,
          endCharOffset: 10,
          quote: { exact: '', prefix: '', suffix: '' },
        },
        globalLocation: 1,
        progressPercentage: def.progressPercentage,
        chapterTitle: def.chapters[0].title,
        deviceId: 'browser',
        deviceName: 'Web Browser',
        updatedAt: now,
        hlc,
      },
      coverThumbnail: null,
      coverStoragePath: null,
      epubStoragePath: null,
      isDownloaded: true,
      cloudSyncStatus: 'local_only',
      lastReadAt: def.readingStatus === 'reading' ? now : null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      hlc,
    };

    await db.transaction('rw', [db.books, db.book_resources], async () => {
      await db.books.put(bookRecord);
      for (const res of resources) {
        await db.book_resources.put(res);
      }
    });

    count++;
  }

  return count;
}
