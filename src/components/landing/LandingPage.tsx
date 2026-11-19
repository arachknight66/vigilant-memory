import React, { useState } from 'react';
import {
  BookOpen,
  ArrowRight,
  Sun,
  Moon,
  Coffee,
  Lock,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Feather,
  Compass,
} from 'lucide-react';

interface LandingPageProps {
  onEnterApp: () => void;
  onOpenAuth: (isSignUp?: boolean) => void;
  isAuthenticated?: boolean;
  onSignOut?: () => void;
}

interface ClassicBook {
  id: string;
  title: string;
  author: string;
  year: string;
  cloth: 'plum' | 'burgundy' | 'leather' | 'navy' | 'forest' | 'espresso';
  ribbon: { text: string; colorClass: string };
  dropCap: string;
  chapter: string;
  leftPage: string;
  rightPage: string;
  quote: string;
}

const CLASSIC_BOOKS: ClassicBook[] = [
  {
    id: 'treasure-island',
    title: 'Treasure Island',
    author: 'Robert Louis Stevenson',
    year: '1883',
    cloth: 'plum',
    ribbon: { text: '68%', colorClass: 'ibooks-ribbon-red' },
    dropCap: 'S',
    chapter: 'Chapter I · The Old Sea-dog at the Admiral Benbow',
    leftPage:
      'quire Trelawney, Dr. Livesey, and the rest of these gentlemen having asked me to write down the whole particulars about Treasure Island, from the beginning to the end, keeping nothing back but the bearings of the island, and that only because there is still treasure not yet lifted, I take up my pen in the year of grace 17__ and go back to the time when my father kept the Admiral Benbow inn and the brown old seaman with the sabre cut first took up his lodging under our roof.',
    rightPage:
      'I remember him as if it were yesterday, as he came plodding to the inn door, his sea-chest following behind him in a hand-barrow—a tall, strong, heavy, nut-brown man, his tarry pigtail falling over the shoulder of his soiled blue coat, his hands ragged and scarred, with black, broken nails, and the sabre cut across one cheek, a dirty, livid white.',
    quote: 'Fifteen men on the dead man’s chest—Yo-ho-ho, and a bottle of rum!',
  },
  {
    id: 'pride-prejudice',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    year: '1813',
    cloth: 'navy',
    ribbon: { text: 'DONE', colorClass: 'ibooks-ribbon-green' },
    dropCap: 'I',
    chapter: 'Chapter I · Netherfield Park',
    leftPage:
      't is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.',
    rightPage:
      '“My dear Mr. Bennet,” said his lady to him one day, “have you heard that Netherfield Park is let at last?” Mr. Bennet replied that he had not. “But it is,” returned she; “for Mrs. Long has just been here, and she told me all about it.” Mr. Bennet made no answer. “Do you not want to know who has taken it?” cried his wife impatiently.',
    quote: 'You must allow me to tell you how ardently I admire and love you.',
  },
  {
    id: 'wuthering-heights',
    title: 'Wuthering Heights',
    author: 'Emily Brontë',
    year: '1847',
    cloth: 'leather',
    ribbon: { text: 'NEW', colorClass: 'ibooks-ribbon-blue' },
    dropCap: '1',
    chapter: 'Chapter I · A Visit to Heathcliff',
    leftPage:
      '801.—I have just returned from a visit to my landlord—the solitary neighbour that I shall be troubled with. This is certainly a beautiful country! In all England, I do not believe that I could have fixed on a situation so completely removed from the stir of society. A perfect misanthropist’s heaven.',
    rightPage:
      'Mr. Heathcliff and I are such a suitable pair to divide the desolation between us. A capital fellow! He little imagined how my heart warmed towards him when I beheld his black eyes withdraw so suspiciously under their brows, as I rode up, and when his fingers sheltered themselves, with a jealous resolution, still further in his waistcoat.',
    quote: 'Whatever our souls are made of, his and mine are the same.',
  },
  {
    id: 'frankenstein',
    title: 'Frankenstein',
    author: 'Mary Shelley',
    year: '1818',
    cloth: 'forest',
    ribbon: { text: '24%', colorClass: 'ibooks-ribbon-red' },
    dropCap: 'Y',
    chapter: 'Letter I · To Mrs. Saville, England',
    leftPage:
      'ou will rejoice to hear that no disaster has accompanied the commencement of an enterprise which you have regarded with such evil forebodings. I arrived here yesterday, and my first task is to assure my dear sister of my welfare and increasing confidence in the success of my undertaking.',
    rightPage:
      'I am already far north of London, and as I walk in the streets of Petersburgh, I feel a cold northern breeze play upon my cheeks, which braces my nerves and fills me with delight. Do you understand this feeling? This breeze, which has travelled from the regions towards which I am advancing, gives me a foretaste of those icy climes.',
    quote: 'Beware; for I am fearless, and therefore powerful.',
  },
  {
    id: 'great-gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    year: '1925',
    cloth: 'burgundy',
    ribbon: { text: 'NEW', colorClass: 'ibooks-ribbon-blue' },
    dropCap: 'I',
    chapter: 'Chapter I · In My Younger and More Vulnerable Years',
    leftPage:
      'n my younger and more vulnerable years my father gave me some advice that I’ve been turning over in my mind ever since. “Whenever you feel like criticizing any one,” he told me, “just remember that all the people in this world haven’t had the advantages that you’ve had.”',
    rightPage:
      'He didn’t say any more, but we’ve always been unusually communicative in a reserved way, and I understood that he meant a great deal more than that. In consequence, I’m inclined to reserve all judgements, a habit that has opened up many curious natures to me and also made me the victim of not a few veteran bores.',
    quote: 'So we beat on, boats against the current, borne back ceaselessly into the past.',
  },
  {
    id: 'sherlock-holmes',
    title: 'Sherlock Holmes',
    author: 'Arthur Conan Doyle',
    year: '1892',
    cloth: 'espresso',
    ribbon: { text: 'DONE', colorClass: 'ibooks-ribbon-green' },
    dropCap: 'T',
    chapter: 'A Scandal in Bohemia',
    leftPage:
      'o Sherlock Holmes she is always the woman. I have seldom heard him mention her under any other name. In his eyes she eclipses and predominates the whole of her sex. It was not that he felt any emotion akin to love for Irene Adler. All emotions, and that one particularly, were abhorrent to his cold, precise but admirably balanced mind.',
    rightPage:
      'He was, I take it, the most perfect reasoning and observing machine that the world has seen, but as a lover he would have placed himself in a false position. He never spoke of the softer passions, save with a gibe and a sneer. They were admirable things for the observer—excellent for drawing the veil from men’s motives and actions.',
    quote: 'It is a capital mistake to theorize before one has data.',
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

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterApp,
  onOpenAuth,
  isAuthenticated = false,
  onSignOut,
}) => {
  const [selectedBook, setSelectedBook] = useState<ClassicBook>(CLASSIC_BOOKS[0]);
  const [paperTone, setPaperTone] = useState<PaperTone>('sepia');
  const [isHighlighted, setIsHighlighted] = useState(true);

  const handleSelectBook = (book: ClassicBook, scroll: boolean = false) => {
    setSelectedBook(book);
    if (scroll) {
      const desk = document.getElementById('desk');
      if (desk) {
        desk.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const PAPER_STYLES: Record<PaperTone, { bg: string; text: string; sub: string; border: string }> = {
    vellum: {
      bg: '#FAF7F0',
      text: '#2A241E',
      sub: '#6D5F53',
      border: '#E8DFCD',
    },
    sepia: {
      bg: '#F4ECD8',
      text: '#2C221E',
      sub: '#6E5D4F',
      border: '#DFD2B5',
    },
    midnight: {
      bg: '#18191C',
      text: '#E5E3DD',
      sub: '#9699A2',
      border: '#2C2F38',
    },
  };

  const currentPaper = PAPER_STYLES[paperTone];

  return (
    <div className="min-h-screen w-full flex flex-col select-none bg-[#241307] text-[#FAF5EB] font-sans">
      {/* Classic Steve Jobs / Scott Forstall iBooks Wooden Navigation Header */}
      <header className="sticky top-0 z-50 ibooks-header px-4 sm:px-8 py-2.5 flex items-center justify-between">
        {/* Left: Brand Emblem */}
        <div
          onClick={onEnterApp}
          className="flex items-center gap-2 cursor-pointer group"
          title="Open Library"
        >
          <div className="w-7 h-7 rounded-lg bg-linear-to-b from-amber-600 to-amber-900 border border-amber-950 flex items-center justify-center text-amber-100 shadow-sm">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="ibooks-title font-serif font-bold text-base sm:text-lg tracking-tight">
            Vigilant Memory
          </span>
        </div>

        {/* Center: Recessed Brass Navigation Links */}
        <nav className="hidden md:flex items-center gap-2">
          <a
            href="#bookshelf"
            className="ibooks-btn px-3 py-1 rounded-md text-xs font-semibold"
          >
            The Bookshelf
          </a>
          <a
            href="#desk"
            className="ibooks-btn px-3 py-1 rounded-md text-xs font-semibold"
          >
            Reading Desk
          </a>
          <a
            href="#principles"
            className="ibooks-btn px-3 py-1 rounded-md text-xs font-semibold"
          >
            Craft &amp; Principles
          </a>
        </nav>

        {/* Right: Direct Actions */}
        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <>
              <button
                onClick={onSignOut}
                className="ibooks-btn px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 text-red-950"
              >
                <LogOut className="w-3.5 h-3.5 text-red-800" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
              <button
                onClick={onEnterApp}
                className="ibooks-btn px-3.5 sm:px-4 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 ibooks-btn-active"
              >
                <span>My Library</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => onOpenAuth(false)}
                className="ibooks-btn px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1"
              >
                <Lock className="w-3.5 h-3.5 text-stone-800" />
                <span>Sign In</span>
              </button>
              <button
                onClick={onEnterApp}
                className="ibooks-btn px-3.5 sm:px-4 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 ibooks-btn-active"
              >
                <span>Open Library</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Reading Desk & Opened Hardcover Centerpiece */}
      <section id="desk" className="ibooks-desk py-12 sm:py-16 px-4 sm:px-8 flex flex-col items-center justify-center">
        {/* Literary Title Statement */}
        <div className="max-w-3xl text-center space-y-3 mb-8">
          <span className="ibooks-brass-plate px-3 py-0.5 rounded text-[11px] font-bold uppercase tracking-widest inline-block shadow-sm">
            Personal EPUB Reading Instrument
          </span>
          <h1 className="font-serif font-bold text-3xl sm:text-5xl text-[#FDF9F0] tracking-tight leading-tight text-shadow-md">
            Your library, bound in wood and paper.
          </h1>
          <p className="text-sm sm:text-base text-[#D4BC9B] font-serif max-w-xl mx-auto leading-relaxed">
            Distraction-free, offline-first reading inspired by the warmth of physical books and the quiet craft of classic Apple software.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onEnterApp}
              className="ibooks-btn ibooks-btn-active px-5 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 shadow-md active:scale-98 transition"
            >
              <BookOpen className="w-4 h-4 text-amber-200" />
              <span>Enter The Bookshelf</span>
            </button>
            <a
              href="#bookshelf"
              className="ibooks-btn px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-98 transition text-stone-900"
            >
              <span>Explore Masterpieces</span>
            </a>
          </div>
        </div>

        {/* The Opened Hardcover Folio (Skeuomorphic Dual-Page Spread) */}
        <div className="max-w-4xl w-full relative mt-4">
          <div className="ibooks-opened-book p-3 sm:p-5">
            {/* Hardcover Casing Edge */}
            <div className="ibooks-hardcover-casing" />

            {/* Silk Ribbon Bookmark */}
            <div className="ibooks-silk-ribbon" />

            {/* Dual Page Paper Surface */}
            <div
              className="ibooks-page-spread p-5 sm:p-10 rounded-sm relative z-1 transition-colors duration-200"
              style={{
                backgroundColor: currentPaper.bg,
                color: currentPaper.text,
              }}
            >
              {/* Header Folio */}
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#000000]/10 text-[11px] font-serif italic text-stone-600 dark:text-stone-400">
                <span>{selectedBook.title}</span>
                <span className="hidden sm:inline font-sans not-italic text-[10px] tracking-wider uppercase opacity-70">
                  {selectedBook.chapter}
                </span>
                <span>{selectedBook.author}</span>
              </div>

              {/* Spread: Left & Right Pages */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 font-serif text-[14px] sm:text-[15px] leading-relaxed">
                {/* Left Page */}
                <div className="space-y-4">
                  <p className="indent-0">
                    <span
                      className="float-left text-4xl sm:text-5xl font-bold leading-none pr-2.5 pt-1 font-serif text-[#854D0E] dark:text-[#F59E0B]"
                      style={{ fontFamily: 'Georgia, serif' }}
                    >
                      {selectedBook.dropCap}
                    </span>
                    {selectedBook.leftPage}
                  </p>
                </div>

                {/* Right Page */}
                <div className="space-y-4">
                  <p>{selectedBook.rightPage}</p>

                  {/* Tactile Margin Highlight */}
                  <blockquote
                    onClick={() => setIsHighlighted(!isHighlighted)}
                    className={`p-3 rounded border-l-2 cursor-pointer transition-all duration-150 ${
                      paperTone === 'midnight'
                        ? isHighlighted
                          ? 'bg-amber-500/20 border-amber-500 text-[#E5E3DD] font-medium'
                          : 'border-stone-700/60 text-stone-400 italic'
                        : isHighlighted
                          ? 'bg-[#FDE68A]/60 border-amber-700 text-[#2C1810] font-medium'
                          : 'border-stone-400/40 text-[#4A2D1B] italic'
                    }`}
                    title="Click to toggle non-mutating marginal highlight"
                  >
                    “{selectedBook.quote}”
                    <span
                      className={`block text-[10px] font-sans font-bold uppercase tracking-wider not-italic mt-1.5 ${
                        paperTone === 'midnight' ? 'text-amber-300' : 'text-amber-900'
                      }`}
                    >
                      ✎ Marginal Bookmark · Tap to highlight
                    </span>
                  </blockquote>
                </div>
              </div>

              {/* Footer Folio: Page Numbers & Turn Controls */}
              <div className="mt-8 pt-4 border-t border-[#000000]/10 flex items-center justify-between text-xs font-serif text-stone-500">
                <span className="tabular-nums">14</span>

                {/* Book Switcher Pills */}
                <div className="flex items-center gap-1 overflow-x-auto py-1 px-2">
                  {CLASSIC_BOOKS.map((b) => (
                    <button
                      key={b.id}
                      onClick={() => handleSelectBook(b, false)}
                      className={`px-2 py-0.5 rounded text-[11px] font-sans font-medium transition ${
                        selectedBook.id === b.id
                          ? 'bg-amber-800 text-white font-bold shadow-2xs'
                          : 'hover:bg-black/10 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {b.title}
                    </button>
                  ))}
                </div>

                <span className="tabular-nums">15</span>
              </div>
            </div>
          </div>

          {/* Reading Desk Controls Strip */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="ibooks-brass-plate px-2.5 py-1 rounded text-[10px] font-bold uppercase">
                Paper Tone:
              </span>
              <button
                onClick={() => setPaperTone('vellum')}
                className={`px-2.5 py-1 rounded font-medium flex items-center gap-1.5 transition ${
                  paperTone === 'vellum'
                    ? 'bg-[#FAF7F0] text-stone-900 ring-2 ring-amber-400 font-bold'
                    : 'bg-stone-900/40 text-stone-300 hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>Vellum</span>
              </button>
              <button
                onClick={() => setPaperTone('sepia')}
                className={`px-2.5 py-1 rounded font-medium flex items-center gap-1.5 transition ${
                  paperTone === 'sepia'
                    ? 'bg-[#F4ECD8] text-[#2C221E] ring-2 ring-amber-400 font-bold'
                    : 'bg-stone-900/40 text-stone-300 hover:text-white'
                }`}
              >
                <Coffee className="w-3.5 h-3.5 text-amber-700" />
                <span>Sepia</span>
              </button>
              <button
                onClick={() => setPaperTone('midnight')}
                className={`px-2.5 py-1 rounded font-medium flex items-center gap-1.5 transition ${
                  paperTone === 'midnight'
                    ? 'bg-[#18191C] text-[#E5E3DD] ring-2 ring-amber-400 font-bold'
                    : 'bg-stone-900/40 text-stone-300 hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-blue-400" />
                <span>Midnight</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#C9A983] font-serif">
                Open any book in your own collection:
              </span>
              <button
                onClick={onEnterApp}
                className="ibooks-btn px-3 py-1 rounded text-xs font-semibold flex items-center gap-1 text-stone-900 shadow-xs"
              >
                <span>Open Library</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* The Multi-Tier Solid Oak Wooden Bookshelf */}
      <section
        id="bookshelf"
        aria-label="Classic Bookshelf Showcase"
        className="ibooks-bookshelf-container w-full py-16 px-4 sm:px-12 relative flex flex-col justify-start"
      >
        {/* Vertical Cabinet Stile Pillars */}
        <div className="ibooks-stile-left" />
        <div className="ibooks-stile-right" />

        {/* Shelf Plaque Header */}
        <div className="max-w-4xl mx-auto text-center space-y-2 mb-10 z-10">
          <span className="ibooks-brass-plate px-4 py-1 rounded text-xs font-bold uppercase tracking-widest inline-block shadow-md">
            The Personal Bookshelf
          </span>
          <h2 className="font-serif font-bold text-2xl sm:text-4xl text-[#381903] text-shadow-sm">
            Hardcover bindings. Physical shelf depth.
          </h2>
          <p className="text-xs sm:text-sm text-[#4E2A0E] font-serif max-w-lg mx-auto">
            Each volume stands upright on carved wood shelves with cloth cover textures, 3D spine creases, and ribbon markers.
          </p>
        </div>

        {/* Shelf Tier 1 */}
        <div className="w-full max-w-5xl mx-auto relative flex flex-col justify-end pt-6 pb-0 z-10">
          {/* Books Row standing on shelf 1 */}
          <div className="flex items-end justify-around px-4 sm:px-8 z-10 min-h-[220px] sm:min-h-[260px]">
            {CLASSIC_BOOKS.slice(0, 3).map((book) => (
              <div
                key={book.id}
                onClick={() => handleSelectBook(book, true)}
                className="group relative flex flex-col items-center justify-end select-none cursor-pointer"
              >
                {/* Physical Book Item */}
                <div
                  className="ibooks-book-item relative w-28 sm:w-36 md:w-42 aspect-[2/3] rounded-[3px] ibooks-book-shadow active:scale-[0.98]"
                  style={{
                    background: CLOTH_GRADIENTS[book.cloth],
                  }}
                >
                  {/* Left Spine Crease */}
                  <div className="ibooks-book-spine" />

                  {/* Right Edge Layered Paper */}
                  <div className="ibooks-book-pages" />

                  {/* Ribbon Tag */}
                  <div className="ibooks-ribbon-wrap">
                    <div className={`ibooks-ribbon-tag ${book.ribbon.colorClass}`}>
                      {book.ribbon.text}
                    </div>
                  </div>

                  {/* Embossed Book Cover Details */}
                  <div className="absolute inset-0 p-3 sm:p-4 flex flex-col justify-between text-center">
                    {/* Embossed Border */}
                    <div className="ibooks-cloth-frame" />

                    <div className="pt-2 z-1">
                      <span className="text-[8px] sm:text-[9px] uppercase tracking-wider text-[#E8D4B0] font-mono opacity-80 block">
                        {book.year}
                      </span>
                      <h3
                        className="font-serif font-bold text-xs sm:text-sm md:text-base leading-tight mt-1 text-[#FDF8EC]"
                        style={{
                          textShadow: '0 1px 2px rgba(0,0,0,0.8), 0 0 1px rgba(255,230,180,0.3)',
                        }}
                      >
                        {book.title}
                      </h3>
                    </div>

                    <div className="pb-1 z-1">
                      <p className="text-[9px] sm:text-[10px] text-[#DAC6A8] font-serif italic truncate">
                        {book.author}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Wooden Shelf Planks */}
          <div className="ibooks-shelf-surface" />
          <div className="ibooks-shelf-ledge" />
        </div>

        {/* Shelf Tier 2 */}
        <div className="w-full max-w-5xl mx-auto relative flex flex-col justify-end pt-12 pb-0 z-10">
          {/* Books Row standing on shelf 2 */}
          <div className="flex items-end justify-around px-4 sm:px-8 z-10 min-h-[220px] sm:min-h-[260px]">
            {CLASSIC_BOOKS.slice(3, 6).map((book) => (
              <div
                key={book.id}
                onClick={() => handleSelectBook(book, true)}
                className="group relative flex flex-col items-center justify-end select-none cursor-pointer"
              >
                {/* Physical Book Item */}
                <div
                  className="ibooks-book-item relative w-28 sm:w-36 md:w-42 aspect-[2/3] rounded-[3px] ibooks-book-shadow active:scale-[0.98]"
                  style={{
                    background: CLOTH_GRADIENTS[book.cloth],
                  }}
                >
                  {/* Left Spine Crease */}
                  <div className="ibooks-book-spine" />

                  {/* Right Edge Layered Paper */}
                  <div className="ibooks-book-pages" />

                  {/* Ribbon Tag */}
                  <div className="ibooks-ribbon-wrap">
                    <div className={`ibooks-ribbon-tag ${book.ribbon.colorClass}`}>
                      {book.ribbon.text}
                    </div>
                  </div>

                  {/* Embossed Book Cover Details */}
                  <div className="absolute inset-0 p-3 sm:p-4 flex flex-col justify-between text-center">
                    <div className="ibooks-cloth-frame" />

                    <div className="pt-2 z-1">
                      <span className="text-[8px] sm:text-[9px] uppercase tracking-wider text-[#E8D4B0] font-mono opacity-80 block">
                        {book.year}
                      </span>
                      <h3
                        className="font-serif font-bold text-xs sm:text-sm md:text-base leading-tight mt-1 text-[#FDF8EC]"
                        style={{
                          textShadow: '0 1px 2px rgba(0,0,0,0.8), 0 0 1px rgba(255,230,180,0.3)',
                        }}
                      >
                        {book.title}
                      </h3>
                    </div>

                    <div className="pb-1 z-1">
                      <p className="text-[9px] sm:text-[10px] text-[#DAC6A8] font-serif italic truncate">
                        {book.author}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Wooden Shelf Planks */}
          <div className="ibooks-shelf-surface" />
          <div className="ibooks-shelf-ledge" />
        </div>
      </section>

      {/* Craft & Three Literary Tenets (Quiet, Dignified, Zero Developer Slop) */}
      <section id="principles" className="ibooks-parchment py-16 px-4 sm:px-8 border-t border-[#361902]">
        <div className="max-w-4xl mx-auto space-y-12">
          <div className="text-center space-y-2 max-w-xl mx-auto">
            <span className="ibooks-brass-plate px-3 py-0.5 rounded text-[11px] font-bold uppercase tracking-widest inline-block shadow-xs">
              Built on Three Tenets
            </span>
            <h2 className="font-serif font-bold text-2xl sm:text-4xl text-[#381903]">
              Crafted for those who cherish books.
            </h2>
            <p className="text-xs sm:text-sm text-[#664223] font-serif">
              Every detail is engineered to honor the printed word, protecting your library against data loss and cloud obsolescence.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-[#382415]">
            {/* Tenet 1 */}
            <div className="p-6 rounded-xl bg-white/70 border border-[#D8C7B0] shadow-sm space-y-3">
              <div className="w-8 h-8 rounded-lg bg-[#532608] text-[#F5ECD7] flex items-center justify-center shadow-xs">
                <Feather className="w-4 h-4" />
              </div>
              <h3 className="font-serif font-bold text-lg text-[#381903]">
                Pencil in the Margins
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed text-[#5C3D21] font-serif">
                Never mutate the book’s text nodes. Annotations live gracefully in the margins via the CSS Highlight API, preserving the original typesetting and reading position forever.
              </p>
            </div>

            {/* Tenet 2 */}
            <div className="p-6 rounded-xl bg-white/70 border border-[#D8C7B0] shadow-sm space-y-3">
              <div className="w-8 h-8 rounded-lg bg-[#532608] text-[#F5ECD7] flex items-center justify-center shadow-xs">
                <Bookmark className="w-4 h-4" />
              </div>
              <h3 className="font-serif font-bold text-lg text-[#381903]">
                The Bookmark Ribbon
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed text-[#5C3D21] font-serif">
                Whispersync synchronization that respects your pace. When you read on another device, a gentle ribbon banner invites you to resume without ever silently overwriting your place.
              </p>
            </div>

            {/* Tenet 3 */}
            <div className="p-6 rounded-xl bg-white/70 border border-[#D8C7B0] shadow-sm space-y-3">
              <div className="w-8 h-8 rounded-lg bg-[#532608] text-[#F5ECD7] flex items-center justify-center shadow-xs">
                <Compass className="w-4 h-4" />
              </div>
              <h3 className="font-serif font-bold text-lg text-[#381903]">
                Your Private Study
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed text-[#5C3D21] font-serif">
                Complete local sovereignty. Every EPUB volume, margin note, and reading record is stored in your device’s on-board database. Read in airplanes, mountains, or subways with zero cloud enclosure.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Classic Wood & Parchment Footer */}
      <footer className="ibooks-header py-8 px-4 text-center text-xs text-[#E8D0AA] space-y-3">
        <div className="flex items-center justify-center gap-4 text-xs font-semibold">
          <button onClick={onEnterApp} className="hover:text-white transition">
            Bookshelf
          </button>
          <span>·</span>
          <button onClick={() => onOpenAuth(false)} className="hover:text-white transition">
            Sync Account
          </button>
          <span>·</span>
          <a href="#desk" className="hover:text-white transition">
            Reading Desk
          </a>
        </div>
        <p className="text-[11px] text-[#C9A983] font-serif">
          Vigilant Memory · Personal Offline-First EPUB Reading Instrument
        </p>
      </footer>
    </div>
  );
};
