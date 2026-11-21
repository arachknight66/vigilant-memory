import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Download, Feather, RefreshCw } from 'lucide-react';
import './landing.css';

interface LandingPageProps {
  isAuthenticated?: boolean;
  onSignOut?: () => void;
}

interface ClassicBook {
  id: string;
  title: string;
  author: string;
  year: string;
  cloth: 'plum' | 'burgundy' | 'leather' | 'navy' | 'forest' | 'espresso';
  dropCap: string;
  chapter: string;
  leftPage: string;
  rightPage: string;
}

const CLASSIC_BOOKS: ClassicBook[] = [
  {
    id: 'treasure-island',
    title: 'Treasure Island',
    author: 'Robert Louis Stevenson',
    year: '1883',
    cloth: 'plum',
    dropCap: 'S',
    chapter: 'Chapter I · The Old Sea-dog at the Admiral Benbow',
    leftPage:
      'quire Trelawney, Dr. Livesey, and the rest of these gentlemen having asked me to write down the whole particulars about Treasure Island, from the beginning to the end, keeping nothing back but the bearings of the island, and that only because there is still treasure not yet lifted, I take up my pen in the year of grace 17__ and go back to the time when my father kept the Admiral Benbow inn and the brown old seaman with the sabre cut first took up his lodging under our roof.',
    rightPage:
      'I remember him as if it were yesterday, as he came plodding to the inn door, his sea-chest following behind him in a hand-barrow—a tall, strong, heavy, nut-brown man, his tarry pigtail falling over the shoulder of his soiled blue coat, his hands ragged and scarred, with black, broken nails, and the sabre cut across one cheek, a dirty, livid white.',
  },
  {
    id: 'pride-prejudice',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    year: '1813',
    cloth: 'navy',
    dropCap: 'I',
    chapter: 'Chapter I · Netherfield Park',
    leftPage:
      't is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.',
    rightPage:
      '“My dear Mr. Bennet,” said his lady to him one day, “have you heard that Netherfield Park is let at last?” Mr. Bennet replied that he had not. “But it is,” returned she; “for Mrs. Long has just been here, and she told me all about it.” Mr. Bennet made no answer. “Do you not want to know who has taken it?” cried his wife impatiently.',
  },
  {
    id: 'wuthering-heights',
    title: 'Wuthering Heights',
    author: 'Emily Brontë',
    year: '1847',
    cloth: 'leather',
    dropCap: '1',
    chapter: 'Chapter I · A Visit to Heathcliff',
    leftPage:
      '801.—I have just returned from a visit to my landlord—the solitary neighbour that I shall be troubled with. This is certainly a beautiful country! In all England, I do not believe that I could have fixed on a situation so completely removed from the stir of society. A perfect misanthropist’s heaven.',
    rightPage:
      'Mr. Heathcliff and I are such a suitable pair to divide the desolation between us. A capital fellow! He little imagined how my heart warmed towards him when I beheld his black eyes withdraw so suspiciously under their brows, as I rode up, and when his fingers sheltered themselves, with a jealous resolution, still further in his waistcoat.',
  },
  {
    id: 'frankenstein',
    title: 'Frankenstein',
    author: 'Mary Shelley',
    year: '1818',
    cloth: 'forest',
    dropCap: 'Y',
    chapter: 'Letter I · To Mrs. Saville, England',
    leftPage:
      'ou will rejoice to hear that no disaster has accompanied the commencement of an enterprise which you have regarded with such evil forebodings. I arrived here yesterday, and my first task is to assure my dear sister of my welfare and increasing confidence in the success of my undertaking.',
    rightPage:
      'I am already far north of London, and as I walk in the streets of Petersburgh, I feel a cold northern breeze play upon my cheeks, which braces my nerves and fills me with delight. Do you understand this feeling? This breeze, which has travelled from the regions towards which I am advancing, gives me a foretaste of those icy climes.',
  },
  {
    id: 'great-gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    year: '1925',
    cloth: 'burgundy',
    dropCap: 'I',
    chapter: 'Chapter I · In My Younger and More Vulnerable Years',
    leftPage:
      'n my younger and more vulnerable years my father gave me some advice that I’ve been turning over in my mind ever since. “Whenever you feel like criticizing any one,” he told me, “just remember that all the people in this world haven’t had the advantages that you’ve had.”',
    rightPage:
      'He didn’t say any more, but we’ve always been unusually communicative in a reserved way, and I understood that he meant a great deal more than that. In consequence, I’m inclined to reserve all judgements, a habit that has opened up many curious natures to me and also made me the victim of not a few veteran bores.',
  },
  {
    id: 'sherlock-holmes',
    title: 'Sherlock Holmes',
    author: 'Arthur Conan Doyle',
    year: '1892',
    cloth: 'espresso',
    dropCap: 'T',
    chapter: 'A Scandal in Bohemia',
    leftPage:
      'o Sherlock Holmes she is always the woman. I have seldom heard him mention her under any other name. In his eyes she eclipses and predominates the whole of her sex. It was not that he felt any emotion akin to love for Irene Adler. All emotions, and that one particularly, were abhorrent to his cold, precise but admirably balanced mind.',
    rightPage:
      'He was, I take it, the most perfect reasoning and observing machine that the world has seen, but as a lover he would have placed himself in a false position. He never spoke of the softer passions, save with a gibe and a sneer. They were admirable things for the observer—excellent for drawing the veil from men’s motives and actions.',
  },
];

const CLOTH_GRADIENTS: Record<string, string> = {
  plum: 'radial-gradient(ellipse at 50% 35%, #46224e 0%, #2b1132 75%, #18071c 100%)',
  burgundy: 'radial-gradient(ellipse at 50% 35%, #6a1b24 0%, #440c13 75%, #240407 100%)',
  leather: 'radial-gradient(ellipse at 50% 35%, #56331b 0%, #381c0c 75%, #200d04 100%)',
  navy: 'radial-gradient(ellipse at 50% 35%, #1d3150 0%, #0f1c30 75%, #060b14 100%)',
  forest: 'radial-gradient(ellipse at 50% 35%, #1a422a 0%, #0d2617 75%, #05130a 100%)',
  espresso: 'radial-gradient(ellipse at 50% 35%, #3c2319 0%, #24130c 75%, #130805 100%)',
};

type PaperTone = 'vellum' | 'sepia' | 'midnight';

const TONES = [
  ['vellum', 'Paper'],
  ['sepia', 'Sepia'],
  ['midnight', 'Night'],
] as const;

const FEATURES = [
  { icon: Download, title: 'Read offline', description: 'Download a book before you go and read without a connection.' },
  { icon: Feather, title: 'Mark a passage', description: 'Keep highlights, notes, and bookmarks beside the words that matter.' },
  { icon: RefreshCw, title: 'Pick up where you left off', description: 'Sign in on your devices to sync your reading progress and keep a private cloud copy of your books.' },
];

export function LandingPage({ isAuthenticated = false, onSignOut }: LandingPageProps) {
  const [book, setBook] = useState(CLASSIC_BOOKS[0]);
  const [page, setPage] = useState(0);
  const [tone, setTone] = useState<PaperTone>('sepia');
  const [bookmark, setBookmark] = useState(false);
  const libraryHref = isAuthenticated ? '#library' : '#auth';

  useEffect(() => {
    // The static shell can resolve a fragment before the landing page mounts.
    const id = window.location.hash.slice(1).toLowerCase();
    if (!['home', 'desk', 'bookshelf', 'principles'].includes(id)) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="vm-landing" id="home">
      <a className="vm-landing-skip" href="#desk">Skip to reading sample</a>
      <header className="vm-landing-header">
        <div className="vm-landing-header-inner">
          <a className="vm-landing-brand" href="#home">
            <span><BookOpen size={17} aria-hidden="true" /></span>
            Dogear
          </a>
          <nav aria-label="On this page" className="vm-landing-nav">
            <a href="#desk">Reading desk</a>
            <a href="#bookshelf">Sample books</a>
            <a href="#principles">Features</a>
          </nav>
          <a className="vm-landing-button vm-landing-button-small" href={libraryHref}>
            {isAuthenticated ? 'My library' : 'Sign in'}
          </a>
        </div>
      </header>

      <main>
        <section id="desk" tabIndex={-1} className="vm-landing-desk" aria-labelledby="vm-landing-heading">
          <div className="vm-landing-shell vm-landing-hero">
            <div className="vm-landing-intro">
              <h1 id="vm-landing-heading">A good place to read.</h1>
              <p>Bring your own DRM-free EPUBs. Read offline, make notes in the margins, and pick up where you left off on another device.</p>
              <div className="vm-landing-actions">
                <a className="vm-landing-button" href={isAuthenticated ? '#library' : '#signup'}>
                  {isAuthenticated ? 'Open my library' : 'Create an account'} <ArrowRight size={17} aria-hidden="true" />
                </a>
                <a className="vm-landing-text-link" href="#bookshelf">Browse sample books</a>
              </div>
            </div>

            <div className="vm-landing-demo">
              <div className="vm-landing-book" data-paper={tone}>
                <div className="vm-landing-verso" aria-hidden="true">
                  <BookOpen size={34} strokeWidth={1.2} />
                  <span>{book.title}</span>
                  <em>{book.author}</em>
                </div>
                <article className="vm-landing-recto" aria-label="Reading sample">
                  <button
                    className="vm-landing-ribbon"
                    type="button"
                    aria-label="Bookmark sample"
                    aria-pressed={bookmark}
                    onClick={() => setBookmark(!bookmark)}
                  />
                  <div className="vm-landing-excerpt" aria-live="polite">
                    <p className="vm-landing-book-title"><span>{book.title}</span><em>{book.author}</em></p>
                    <h2>{book.chapter}</h2>
                    <p className={page === 0 ? 'vm-landing-drop-cap' : ''}>
                      {page === 0 ? book.dropCap + book.leftPage : book.rightPage}
                    </p>
                  </div>
                  <div className="vm-landing-folio" aria-label="Sample page navigation">
                    <button type="button" aria-label="Previous sample page" disabled={page === 0} onClick={() => setPage(0)}>
                      <ChevronLeft size={19} aria-hidden="true" />
                    </button>
                    <span>Page {page + 1} of 2</span>
                    <button type="button" aria-label="Next sample page" disabled={page === 1} onClick={() => setPage(1)}>
                      <ChevronRight size={19} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              </div>
              <div className="vm-landing-demo-bar">
                <span>Reading sample</span>
                <div className="vm-landing-tones" role="group" aria-label="Sample paper tone">
                  {TONES.map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={tone === value} onClick={() => setTone(value)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="bookshelf" className="vm-landing-shelf-section" aria-labelledby="vm-landing-shelf-title">
          <div className="vm-landing-shell">
            <div className="vm-landing-section-heading">
              <h2 id="vm-landing-shelf-title">Sample bookshelf</h2>
              <p>Choose a classic to read an excerpt at the desk.</p>
            </div>
            <ul className="vm-landing-shelf">
              {CLASSIC_BOOKS.map((sample) => (
                <li key={sample.id}>
                  <button
                    type="button"
                    aria-label={`Read a sample of ${sample.title}`}
                    aria-pressed={sample.id === book.id}
                    className="vm-landing-cover"
                    style={{ backgroundImage: CLOTH_GRADIENTS[sample.cloth] }}
                    onClick={() => {
                      setBook(sample);
                      setPage(0);
                      setBookmark(false);
                      const desk = document.getElementById('desk');
                      desk?.focus({ preventScroll: true });
                      desk?.scrollIntoView({ behavior: 'instant' });
                    }}
                  >
                    <small>{sample.year}</small>
                    <strong>{sample.title}</strong>
                    <em>{sample.author}</em>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="principles" className="vm-landing-benefits" aria-labelledby="vm-landing-features-title">
          <div className="vm-landing-shell">
            <h2 id="vm-landing-features-title">The essentials for reading.</h2>
            <ul>
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <li key={title}>
                  <Icon aria-hidden="true" size={23} strokeWidth={1.55} />
                  <div><h3>{title}</h3><p>{description}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="vm-landing-footer">
        <div className="vm-landing-shell">
          <a className="vm-landing-brand" href="#home">Dogear</a>
          <nav aria-label="Account and library">
            <a href={libraryHref}>{isAuthenticated ? 'My library' : 'Sign in'}</a>
            <a href={isAuthenticated ? '#settings' : '#signup'}>{isAuthenticated ? 'Sync settings' : 'Create an account'}</a>
            {isAuthenticated && <button type="button" onClick={onSignOut}>Sign out</button>}
          </nav>
        </div>
      </footer>
    </div>
  );
}
