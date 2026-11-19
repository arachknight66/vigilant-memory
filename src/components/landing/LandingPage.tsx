import React, { useState } from 'react';
import {
  BookOpen,
  Sparkles,
  ArrowRight,
  Type,
  Sun,
  Moon,
  Coffee,
  Lock,
  LogOut,
  Shield,
  Layers,
  Database,
} from 'lucide-react';
import { ProgressiveBlur } from '@/components/ui/progressive-blur';
import { TextRoll } from '@/components/ui/text-roll';
import { AnimatedCounter } from '@/components/ui/animated-counter';
import { SpotlightCard } from '@/components/ui/spotlight-card';
import { ScrollProgress } from '@/components/ui/scroll-progress';

interface LandingPageProps {
  onEnterApp: () => void;
  onOpenAuth: (isSignUp?: boolean) => void;
  isAuthenticated?: boolean;
  onSignOut?: () => void;
}

interface SampleBook {
  id: string;
  title: string;
  author: string;
  year: string;
  coverBg: string;
  borderColor: string;
  titleColor: string;
  ribbon: { text: string; color: string };
  dropCap: string;
  excerpt: {
    lead: string;
    body: string;
    quote: string;
  };
}

const SAMPLE_BOOKS: SampleBook[] = [
  {
    id: 'treasure-island',
    title: 'Treasure Island',
    author: 'Robert Louis Stevenson',
    year: '1883',
    coverBg: 'radial-gradient(ellipse at 50% 35%, #46224e 0%, #2b1132 75%, #18071c 100%)',
    borderColor: 'rgba(242, 222, 174, 0.75)',
    titleColor: '#faf3e6',
    ribbon: { text: 'NEW', color: 'bg-blue-600' },
    dropCap: 'S',
    excerpt: {
      lead: 'quire Trelawney, Dr. Livesey, and the rest of these gentlemen having asked me to write down the whole particulars about Treasure Island, from the beginning to the end, keeping nothing back but the bearings of the island, and that only because there is still treasure not yet lifted...',
      body: 'I remember him as if it were yesterday, as he came plodding to the inn door, his sea-chest following behind him in a hand-barrow—a tall, strong, heavy, nut-brown man, his tarry pigtail falling over the shoulder of his soiled blue coat, his hands ragged and scarred, with black, broken nails, and the sabre cut across one cheek.',
      quote: 'Fifteen men on the dead man’s chest—Yo-ho-ho, and a bottle of rum! Drink and the devil had done for the rest—Yo-ho-ho, and a bottle of rum!',
    },
  },
  {
    id: 'wuthering-heights',
    title: 'Wuthering Heights',
    author: 'Emily Brontë',
    year: '1847',
    coverBg: 'radial-gradient(ellipse at 50% 35%, #56331b 0%, #381c0c 75%, #200d04 100%)',
    borderColor: 'rgba(245, 225, 175, 0.8)',
    titleColor: '#fbf4e8',
    ribbon: { text: 'CLASSIC', color: 'bg-amber-600' },
    dropCap: '1',
    excerpt: {
      lead: '801.—I have just returned from a visit to my landlord—the solitary neighbour that I shall be troubled with. This is certainly a beautiful country! In all England, I do not believe that I could have fixed on a situation so completely removed from the stir of society.',
      body: 'A perfect misanthropist’s heaven: and Mr. Heathcliff and I are such a suitable pair to divide the desolation between us. A capital fellow! He little imagined how my heart warmed towards him when I beheld his black eyes withdraw so suspiciously under their brows.',
      quote: 'Whatever our souls are made of, his and mine are the same; and Linton’s is as different as a moonbeam from lightning, or frost from fire.',
    },
  },
  {
    id: 'pride-prejudice',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    year: '1813',
    coverBg: 'radial-gradient(ellipse at 50% 35%, #1d3150 0%, #0f1c30 75%, #060b14 100%)',
    borderColor: 'rgba(240, 220, 170, 0.75)',
    titleColor: '#f5efe4',
    ribbon: { text: 'FINISHED', color: 'bg-emerald-600' },
    dropCap: 'I',
    excerpt: {
      lead: 't is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
      body: 'However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.',
      quote: 'My dear Mr. Bennet, said his lady to him one day, have you heard that Netherfield Park is let at last?',
    },
  },
];

type DeskTheme = 'vellum' | 'sepia' | 'midnight';
type HighlightColor = 'amber' | 'rose' | 'emerald' | 'iris' | null;

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterApp,
  onOpenAuth,
  isAuthenticated = false,
  onSignOut,
}) => {
  // Interactive desk state
  const [selectedBook, setSelectedBook] = useState<SampleBook>(SAMPLE_BOOKS[0]);
  const [deskTheme, setDeskTheme] = useState<DeskTheme>('vellum');
  const [fontSize, setFontSize] = useState<number>(18);
  const [isSerif, setIsSerif] = useState<boolean>(true);
  const [activeHighlight, setActiveHighlight] = useState<HighlightColor>('amber');
  const [highlightLead, setHighlightLead] = useState<boolean>(true);
  const [highlightQuote, setHighlightQuote] = useState<boolean>(false);

  const THEME_STYLES: Record<DeskTheme, { bg: string; text: string; subtext: string; border: string; quoteBg: string }> = {
    vellum: {
      bg: 'bg-[#faf7f0]',
      text: 'text-[#2a241e]',
      subtext: 'text-[#6d5f53]',
      border: 'border-[#e6decb]',
      quoteBg: 'bg-[#f0ebe0]/70',
    },
    sepia: {
      bg: 'bg-[#f4ecd8]',
      text: 'text-[#2e231d]',
      subtext: 'text-[#6e5d4e]',
      border: 'border-[#decda7]',
      quoteBg: 'bg-[#ebdcb9]/70',
    },
    midnight: {
      bg: 'bg-[#18191c]',
      text: 'text-[#e5e3dd]',
      subtext: 'text-[#9699a2]',
      border: 'border-[#2c2f38]',
      quoteBg: 'bg-[#22242a]',
    },
  };

  const getHighlightClass = (color: HighlightColor) => {
    if (!color) return '';
    if (deskTheme === 'midnight') {
      const darkMap: Record<string, string> = {
        amber: 'bg-amber-400/35 text-amber-100 rounded-xs px-0.5',
        rose: 'bg-rose-400/35 text-rose-100 rounded-xs px-0.5',
        emerald: 'bg-emerald-400/35 text-emerald-100 rounded-xs px-0.5',
        iris: 'bg-indigo-400/35 text-indigo-100 rounded-xs px-0.5',
      };
      return darkMap[color] || '';
    } else {
      const lightMap: Record<string, string> = {
        amber: 'bg-amber-300/75 text-amber-950 font-medium rounded-xs px-0.5',
        rose: 'bg-rose-300/75 text-rose-950 font-medium rounded-xs px-0.5',
        emerald: 'bg-emerald-300/75 text-emerald-950 font-medium rounded-xs px-0.5',
        iris: 'bg-indigo-300/75 text-indigo-950 font-medium rounded-xs px-0.5',
      };
      return lightMap[color] || '';
    }
  };

  const currentTheme = THEME_STYLES[deskTheme];

  return (
    <div className="min-h-screen bg-[#fcfbf9] dark:bg-[#121316] text-[#24211e] dark:text-[#edeae4] font-sans selection:bg-[#d49942] selection:text-white transition-colors duration-300">
      {/* Floating Translucent Navigation Bar */}
      <header className="fixed top-0 inset-x-0 z-50 apple-glass">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          {/* Brand Emblem */}
          <div
            onClick={onEnterApp}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-xl bg-[#9a541b] flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform duration-200">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <span className="font-serif font-bold text-base tracking-tight text-[#24211e] dark:text-[#edeae4]">
                Vigilant Memory
              </span>
            </div>
          </div>

          {/* Navigation Links with Skiper UI TextRoll */}
          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[#655d54] dark:text-[#a6a096]">
            <a href="#desk" className="hover:text-[#9a541b] dark:hover:text-[#e09953] transition">
              <TextRoll>The Reading Desk</TextRoll>
            </a>
            <a href="#principles" className="hover:text-[#9a541b] dark:hover:text-[#e09953] transition">
              <TextRoll>Core Principles</TextRoll>
            </a>
            <a href="#bookshelf" className="hover:text-[#9a541b] dark:hover:text-[#e09953] transition">
              <TextRoll>The Bookshelf</TextRoll>
            </a>
          </nav>

          {/* Direct Actions */}
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <button
                  onClick={onSignOut}
                  className="text-xs font-semibold px-3 py-1.5 text-[#5e564d] dark:text-[#b0a99f] hover:text-red-500 transition press-feedback flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
                <button
                  onClick={onEnterApp}
                  className="text-xs font-semibold px-4 py-2 bg-[#9a541b] hover:bg-[#834513] text-white rounded-xl shadow-xs transition press-feedback flex items-center gap-1.5"
                >
                  <span>Open Library</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onOpenAuth(false)}
                  className="text-xs font-semibold px-3 py-1.5 text-[#5e564d] dark:text-[#b0a99f] hover:text-[#24211e] dark:hover:text-white transition press-feedback"
                >
                  Sign In
                </button>
                <button
                  onClick={() => onOpenAuth(true)}
                  className="text-xs font-semibold px-4 py-2 bg-[#9a541b] hover:bg-[#834513] text-white rounded-xl shadow-xs transition press-feedback flex items-center gap-1.5"
                >
                  <span>Create Account</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Skiper UI Progressive Blur below header */}
      <ProgressiveBlur position="top" height="72px" blurAmount="6px" className="fixed top-16 z-40" />

      {/* Hero Opening Thesis */}
      <section className="pt-32 pb-14 sm:pt-40 sm:pb-18 max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6">
        <h1 className="font-serif font-bold text-4xl sm:text-6xl text-[#1e1b18] dark:text-[#f7f5f0] tracking-tight leading-[1.12]">
          The tactile dignity of physical books. The quiet sovereignty of local code.
        </h1>
        <p className="text-base sm:text-lg text-[#61594f] dark:text-[#a8a196] max-w-2xl mx-auto leading-relaxed font-normal">
          An offline-first EPUB instrument inspired by Steve Jobs' iconic iBooks bookshelf.
          Engineered with a custom TypeScript renderer, non-mutating highlights, and zero cloud enclosure.
        </p>

        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={isAuthenticated ? onEnterApp : () => onOpenAuth(false)}
            className="px-6 py-3 bg-[#9a541b] hover:bg-[#834513] text-white rounded-xl font-semibold text-xs shadow-md transition press-feedback flex items-center gap-2"
          >
            {isAuthenticated ? <BookOpen className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>{isAuthenticated ? 'Open Your Bookshelf' : 'Sign In to Access Bookshelf'}</span>
          </button>
          {!isAuthenticated ? (
            <button
              onClick={() => onOpenAuth(true)}
              className="px-5 py-3 bg-[#ede7dc] hover:bg-[#e4ddce] dark:bg-[#202227] dark:hover:bg-[#272a31] text-[#3d372f] dark:text-[#dcd8ce] rounded-xl font-semibold text-xs transition press-feedback border border-[#d8cfbe] dark:border-[#343842]"
            >
              Create Account
            </button>
          ) : (
            <button
              onClick={onSignOut}
              className="px-5 py-3 bg-[#ede7dc] hover:bg-[#e4ddce] dark:bg-[#202227] dark:hover:bg-[#272a31] text-[#3d372f] dark:text-[#dcd8ce] rounded-xl font-semibold text-xs transition press-feedback border border-[#d8cfbe] dark:border-[#343842]"
            >
              Sign Out
            </button>
          )}
        </div>

        {/* Skiper UI Live Metrics Counter Strip */}
        <div className="pt-8 max-w-3xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-center">
          <div className="p-4 rounded-2xl bg-[#ede7dc]/60 dark:bg-[#1f2127]/60 border border-[#d8cfbe]/60 dark:border-[#343842]/60 shadow-xs hover:border-[#9a541b]/30 transition-colors">
            <div className="text-2xl font-serif font-bold text-[#9a541b] dark:text-[#e09953]">
              <AnimatedCounter value={100} suffix="%" />
            </div>
            <span className="text-[11px] font-medium text-[#655d54] dark:text-[#a6a096]">Offline Sovereignty</span>
          </div>
          <div className="p-4 rounded-2xl bg-[#ede7dc]/60 dark:bg-[#1f2127]/60 border border-[#d8cfbe]/60 dark:border-[#343842]/60 shadow-xs hover:border-[#9a541b]/30 transition-colors">
            <div className="text-2xl font-serif font-bold text-[#9a541b] dark:text-[#e09953]">
              <AnimatedCounter value={0} suffix=" ms" />
            </div>
            <span className="text-[11px] font-medium text-[#655d54] dark:text-[#a6a096]">DOM Mutation Delay</span>
          </div>
          <div className="p-4 rounded-2xl bg-[#ede7dc]/60 dark:bg-[#1f2127]/60 border border-[#d8cfbe]/60 dark:border-[#343842]/60 shadow-xs hover:border-[#9a541b]/30 transition-colors">
            <div className="text-2xl font-serif font-bold text-[#9a541b] dark:text-[#e09953]">
              <AnimatedCounter value={3} prefix="Tier " />
            </div>
            <span className="text-[11px] font-medium text-[#655d54] dark:text-[#a6a096]">Anchor Cascade</span>
          </div>
          <div className="p-4 rounded-2xl bg-[#ede7dc]/60 dark:bg-[#1f2127]/60 border border-[#d8cfbe]/60 dark:border-[#343842]/60 shadow-xs hover:border-[#9a541b]/30 transition-colors">
            <div className="text-2xl font-serif font-bold text-[#9a541b] dark:text-[#e09953]">
              <AnimatedCounter value={14} suffix=" ADRs" />
            </div>
            <span className="text-[11px] font-medium text-[#655d54] dark:text-[#a6a096]">Audited Standards</span>
          </div>
        </div>
      </section>

      {/* The Reading Desk (Interactive Centerpiece) */}
      <section id="desk" className="max-w-5xl mx-auto px-4 sm:px-6 pb-24">
        <div className="rounded-3xl p-6 sm:p-8 bg-[#f3efe6] dark:bg-[#1a1b1f] border border-[#e2d8c5] dark:border-[#2d3039] shadow-xl space-y-6">
          {/* Desk Header & Interactive Controls Bar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 pb-6 border-b border-[#e2d8c5] dark:border-[#2d3039]">
            {/* Shelf Book Selection Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
              <span className="text-[11px] font-semibold text-[#82776a] dark:text-[#888c97] mr-1 shrink-0">
                Folio:
              </span>
              {SAMPLE_BOOKS.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setSelectedBook(b)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-serif font-medium whitespace-nowrap transition press-feedback ${
                    selectedBook.id === b.id
                      ? 'bg-[#9a541b] text-white shadow-xs'
                      : 'bg-[#e7dfce] dark:bg-[#252830] text-[#554d42] dark:text-[#a6abb5] hover:text-[#1e1b18]'
                  }`}
                >
                  {b.title}
                </button>
              ))}
            </div>

            {/* Live Atmosphere & Typography Tooling */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {/* Paper Warmth Controls */}
              <div className="flex items-center rounded-lg bg-[#e7dfce] dark:bg-[#252830] p-1 gap-1 border border-[#dacfb9] dark:border-[#353945]">
                <button
                  onClick={() => setDeskTheme('vellum')}
                  title="Antique Vellum"
                  className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                    deskTheme === 'vellum' ? 'bg-white shadow-xs text-stone-900' : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 inline mr-1" />
                  Vellum
                </button>
                <button
                  onClick={() => setDeskTheme('sepia')}
                  title="Honey Sepia"
                  className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                    deskTheme === 'sepia' ? 'bg-[#f4ecd8] shadow-xs text-amber-950' : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Coffee className="w-3.5 h-3.5 inline mr-1" />
                  Sepia
                </button>
                <button
                  onClick={() => setDeskTheme('midnight')}
                  title="Midnight Velvet"
                  className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                    deskTheme === 'midnight' ? 'bg-[#18191c] shadow-xs text-white' : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 inline mr-1" />
                  Midnight
                </button>
              </div>

              {/* Font Sizer */}
              <div className="flex items-center rounded-lg bg-[#e7dfce] dark:bg-[#252830] p-1 border border-[#dacfb9] dark:border-[#353945]">
                <button
                  onClick={() => setFontSize(Math.max(15, fontSize - 1))}
                  className="px-2 py-0.5 text-xs font-serif font-bold text-stone-700 dark:text-stone-300 hover:text-stone-900"
                  title="Decrease Type Size"
                >
                  A-
                </button>
                <span className="px-1.5 text-[11px] font-mono text-stone-500">{fontSize}px</span>
                <button
                  onClick={() => setFontSize(Math.min(24, fontSize + 1))}
                  className="px-2 py-0.5 text-xs font-serif font-bold text-stone-700 dark:text-stone-300 hover:text-stone-900"
                  title="Increase Type Size"
                >
                  A+
                </button>
              </div>

              {/* Serif Toggle */}
              <button
                onClick={() => setIsSerif(!isSerif)}
                className="px-2.5 py-1.5 rounded-lg bg-[#e7dfce] dark:bg-[#252830] border border-[#dacfb9] dark:border-[#353945] text-[11px] font-medium text-stone-700 dark:text-stone-300 flex items-center gap-1.5"
                title="Toggle Typeface"
              >
                <Type className="w-3.5 h-3.5" />
                <span>{isSerif ? 'Serif' : 'Modern'}</span>
              </button>
            </div>
          </div>

          {/* Live Interactive Reading Folio */}
          <div className="relative grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            {/* Left: Physical Hardcover Specimen */}
            <div className="md:col-span-4 flex flex-col items-center space-y-4">
              <div
                className="w-44 aspect-[2/3] rounded-[3px] ibooks-book-item ibooks-book-shadow p-4 flex flex-col justify-between items-center text-center cursor-pointer select-none transition-transform"
                style={{ background: selectedBook.coverBg }}
              >
                <div className="ibooks-book-spine" />
                <div className="ibooks-book-pages" />
                <div className="ibooks-cloth-frame" style={{ borderColor: selectedBook.borderColor }} />

                <div className="ibooks-ribbon-wrap">
                  <div className={`ibooks-ribbon-tag ${selectedBook.ribbon.color}`}>
                    {selectedBook.ribbon.text}
                  </div>
                </div>

                <div className="my-auto z-1 px-1">
                  <h3
                    className="font-serif font-bold text-sm tracking-wide leading-snug line-clamp-3"
                    style={{ color: selectedBook.titleColor }}
                  >
                    {selectedBook.title}
                  </h3>
                </div>

                <p
                  className="font-serif italic text-xs z-1 truncate"
                  style={{ color: selectedBook.titleColor, opacity: 0.85 }}
                >
                  {selectedBook.author}
                </p>
              </div>

              <div className="text-center space-y-1">
                <span className="text-[11px] font-serif text-[#786c5f] dark:text-[#9195a1]">
                  Published {selectedBook.year} · Pure XHTML
                </span>
                <div>
                  <button
                    onClick={onEnterApp}
                    className="text-xs font-semibold text-[#9a541b] dark:text-[#e09953] hover:underline flex items-center gap-1 mx-auto"
                  >
                    <span>Read complete book</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right: The Live Open Folio Page */}
            <div
              className={`md:col-span-8 p-6 sm:p-8 rounded-2xl ${currentTheme.bg} border ${currentTheme.border} shadow-md space-y-5 transition-colors duration-200`}
              style={{
                fontFamily: isSerif ? 'Georgia, Baskerville, "Hoefler Text", serif' : 'system-ui, sans-serif',
                fontSize: `${fontSize}px`,
                lineHeight: '1.65',
              }}
            >
              {/* Folio Chapter Title */}
              <div className="text-center pb-2 border-b border-[#000000]/10 dark:border-[#ffffff]/10">
                <span className={`text-[10px] uppercase font-mono tracking-widest ${currentTheme.subtext}`}>
                  Chapter I · Opening Passage
                </span>
                <h2 className={`font-serif font-bold text-lg ${currentTheme.text} mt-1`}>
                  {selectedBook.title}
                </h2>
              </div>

              {/* Text with Interactive Highlighting */}
              <div className={`space-y-4 ${currentTheme.text}`}>
                <p>
                  <span className="float-left text-4xl sm:text-5xl font-serif font-bold leading-none pr-2 pt-1 text-[#9a541b] dark:text-[#e09953]">
                    {selectedBook.dropCap}
                  </span>
                  <span
                    onClick={() => setHighlightLead(!highlightLead)}
                    className={`cursor-pointer transition-colors ${
                      highlightLead && activeHighlight ? getHighlightClass(activeHighlight) : ''
                    }`}
                    title="Click to toggle highlight"
                  >
                    {selectedBook.excerpt.lead}
                  </span>
                </p>

                <p className="text-justify text-[0.95em]">
                  {selectedBook.excerpt.body}
                </p>

                {/* Blockquote with Second Highlight Trigger */}
                <blockquote
                  onClick={() => setHighlightQuote(!highlightQuote)}
                  className={`p-3.5 rounded-xl ${currentTheme.quoteBg} border-l-4 border-[#9a541b] dark:border-[#e09953] italic text-[0.92em] cursor-pointer transition-colors ${
                    highlightQuote && activeHighlight ? getHighlightClass(activeHighlight) : ''
                  }`}
                  title="Click to toggle highlight on passage"
                >
                  "{selectedBook.excerpt.quote}"
                </blockquote>
              </div>

              {/* Interactive Highlighter Controls */}
              <div className="pt-3 border-t border-[#000000]/10 dark:border-[#ffffff]/10 flex flex-wrap items-center justify-between gap-3 text-xs not-italic font-sans">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#73675a] dark:text-[#8a8f9c]">
                    CSS Custom Highlight API:
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(['amber', 'rose', 'emerald', 'iris'] as HighlightColor[]).map((c) => (
                      <button
                        key={c}
                        onClick={() => {
                          setActiveHighlight(c);
                          setHighlightLead(true);
                        }}
                        className={`w-5 h-5 rounded-full border transition-transform ${
                          c === 'amber'
                            ? 'bg-amber-400 border-amber-500'
                            : c === 'rose'
                            ? 'bg-rose-400 border-rose-500'
                            : c === 'emerald'
                            ? 'bg-emerald-400 border-emerald-500'
                            : 'bg-indigo-400 border-indigo-500'
                        } ${activeHighlight === c ? 'scale-125 ring-2 ring-stone-800 dark:ring-white' : 'hover:scale-110'}`}
                        title={`Select ${c} highlight`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-[#73675a] dark:text-[#8a8f9c]">
                  <span>DOM Mutated:</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded">
                    0 nodes
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* The Three Non-Negotiable Tenets */}
      <section id="principles" className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-16">
        <div className="text-center space-y-3 max-w-xl mx-auto">
          <h2 className="font-serif font-bold text-3xl sm:text-4xl text-[#1e1b18] dark:text-[#f7f5f0] tracking-tight">
            Built on Three Non-Negotiable Tenets.
          </h2>
          <p className="text-xs sm:text-sm text-[#61594f] dark:text-[#a8a196]">
            Every architectural decision was audited against data loss, DOM corruption, and cloud obsolescence.
          </p>
        </div>

        {/* Tenet 1: Non-Mutating Highlighting */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="text-xs font-mono font-bold text-[#9a541b] dark:text-[#e09953] uppercase tracking-wider">
              Tenet I · Dual-Anchor Highlighting
            </span>
            <h3 className="font-serif font-bold text-2xl text-[#1e1b18] dark:text-[#f7f5f0]">
              Never mutate the DOM at runtime.
            </h3>
            <p className="text-xs sm:text-sm text-[#61594f] dark:text-[#a8a196] leading-relaxed">
              Traditional web readers wrap text in <code>&lt;mark&gt;</code> tags, which breaks underlying text nodes,
              invalidates layout measurements, and causes reading position drift.
            </p>
            <p className="text-xs sm:text-sm text-[#61594f] dark:text-[#a8a196] leading-relaxed">
              Vigilant Memory renders highlights via the <strong>CSS Custom Highlight API</strong> (<code>CSS.highlights</code>).
              Annotations persist through a resilient three-tier resolution cascade:
              <strong> CFI → Character Offsets → TextQuote</strong>. Even if the XHTML layout recalibrates, your highlights never vanish.
            </p>
          </div>

          <SpotlightCard className="lg:col-span-6 p-5 font-mono text-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#000000]/10 dark:border-[#ffffff]/10">
              <span className="text-[11px] font-sans font-semibold text-[#665e53] dark:text-[#9498a5]">
                Anchor Resolution Cascade
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                ADR-004
              </span>
            </div>
            <div className="space-y-2 text-[11px]">
              <div className="p-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                <span className="text-amber-600 dark:text-amber-400 font-bold">1. EPUB Canonical CFI:</span>
                <p className="text-stone-600 dark:text-stone-400 truncate">/6/4[chapter1.xhtml]!/4/2/10:14</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                <span className="text-blue-600 dark:text-blue-400 font-bold">2. Char Offsets:</span>
                <p className="text-stone-600 dark:text-stone-400">startCharOffset: 1240, endCharOffset: 1385</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                <span className="text-purple-600 dark:text-purple-400 font-bold">3. TextQuote Fallback:</span>
                <p className="text-stone-600 dark:text-stone-400 italic truncate">"Fifteen men on the dead man's chest..."</p>
              </div>
            </div>
          </SpotlightCard>
        </div>

        {/* Tenet 2: Whispersync Without Clock Drift */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-6">
          <div className="lg:col-span-6 lg:order-2 space-y-4">
            <span className="text-xs font-mono font-bold text-[#9a541b] dark:text-[#e09953] uppercase tracking-wider">
              Tenet II · Whispersync Protocol
            </span>
            <h3 className="font-serif font-bold text-2xl text-[#1e1b18] dark:text-[#f7f5f0]">
              Monotonic synchronization without clock drift.
            </h3>
            <p className="text-xs sm:text-sm text-[#61594f] dark:text-[#a8a196] leading-relaxed">
              Standard synchronization protocols use client wall-clock timestamps (<code>updated_at &gt; last_sync</code>).
              If your laptop clock is ahead by 3 minutes, your phone's position will be silently overwritten.
            </p>
            <p className="text-xs sm:text-sm text-[#61594f] dark:text-[#a8a196] leading-relaxed">
              We sync deltas via PostgreSQL's <strong>monotonic sequence cursor</strong> and client
              <strong> Hybrid Logical Clocks (HLC)</strong>. Jumps never occur silently: if another device advances,
              a non-destructive Whispersync banner notifies you with a reversible navigation back-stack.
            </p>
          </div>

          <SpotlightCard className="lg:col-span-6 lg:order-1 p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#000000]/10 dark:border-[#ffffff]/10">
              <span className="text-[11px] font-sans font-semibold text-[#665e53] dark:text-[#9498a5]">
                Whispersync Banner (Simulated)
              </span>
              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                ADR-008
              </span>
            </div>

            {/* Live Banner Sample */}
            <div className="p-3.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between shadow-xs">
              <div className="space-y-0.5">
                <p className="font-semibold">Reading progress on MacBook Air: Page 42 (68%)</p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">Jump to remote position or stay here?</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => alert('Whispersync jump simulated: position pushed to Navigation Back-Stack.')}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold text-[11px] transition shadow-2xs"
                >
                  Jump
                </button>
              </div>
            </div>

            <p className="text-[10px] text-stone-500 dark:text-stone-400">
              Jumps automatically record a return anchor. Pressing Back instantly restores your previous reading location.
            </p>
          </SpotlightCard>
        </div>

        {/* Tenet 3: Absolute Local Sovereignty */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-6">
          <div className="lg:col-span-6 space-y-4">
            <span className="text-xs font-mono font-bold text-[#9a541b] dark:text-[#e09953] uppercase tracking-wider">
              Tenet III · Offline-First Sovereignty
            </span>
            <h3 className="font-serif font-bold text-2xl text-[#1e1b18] dark:text-[#f7f5f0]">
              You own your library. Zero cloud enclosure.
            </h3>
            <p className="text-xs sm:text-sm text-[#61594f] dark:text-[#a8a196] leading-relaxed">
              Every book, highlight, vocabulary card, and session is stored in your device's IndexedDB via Dexie.js.
              You can read on airplanes, remote mountains, or subways with sub-millisecond local queries.
            </p>
            <p className="text-xs sm:text-sm text-[#61594f] dark:text-[#a8a196] leading-relaxed">
              Cloud synchronization is optional. Connect to Supabase when you want multi-device continuity,
              or export complete JSON and ZIP archives whenever you wish.
            </p>
          </div>

          <SpotlightCard className="lg:col-span-6 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-[#000000]/10 dark:border-[#ffffff]/10">
              <span className="text-[11px] font-sans font-semibold text-[#665e53] dark:text-[#9498a5]">
                Local IndexedDB Schema (`vigilant_memory_db`)
              </span>
              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">
                ADR-013
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
              <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                <span className="text-amber-700 dark:text-amber-400 font-bold">db.books</span>
                <p className="text-[10px] text-stone-500">Content-addressed UUID v5</p>
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">db.annotations</span>
                <p className="text-[10px] text-stone-500">Dual-Anchor CFI + Quotes</p>
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                <span className="text-purple-700 dark:text-purple-400 font-bold">db.vocabulary</span>
                <p className="text-[10px] text-stone-500">Lemmatized cloze cards</p>
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                <span className="text-blue-700 dark:text-blue-400 font-bold">db.sync_outbox</span>
                <p className="text-[10px] text-stone-500">ACID HLC transaction log</p>
              </div>
            </div>
          </SpotlightCard>
        </div>
      </section>

      {/* The Bookshelf Showcase Gallery */}
      <section id="bookshelf" className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="text-xs font-mono font-bold text-[#9a541b] dark:text-[#e09953] uppercase tracking-wider">
                The Bookshelf
              </span>
              <h2 className="font-serif font-bold text-3xl sm:text-4xl text-[#1e1b18] dark:text-[#f7f5f0] tracking-tight">
                Crafted in the spirit of classic iBooks.
              </h2>
            </div>
            <button
              onClick={onEnterApp}
              className="text-xs font-semibold text-[#9a541b] dark:text-[#e09953] hover:underline flex items-center gap-1.5 self-start sm:self-auto"
            >
              <span>Explore your library</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Wooden Shelf Mockup */}
          <div className="rounded-3xl overflow-hidden shadow-2xl border-4 border-[#522908]">
            <div className="ibooks-header px-6 py-3 flex items-center justify-between">
              <div className="ibooks-btn px-3 py-1 rounded-lg text-xs font-semibold">Collections ▾</div>
              <div className="ibooks-title text-xl font-bold tracking-tight">Books</div>
              <div className="ibooks-btn px-3 py-1 rounded-lg text-xs font-semibold">Edit</div>
            </div>

            <div className="ibooks-bookshelf-container py-8 px-8 sm:px-16 flex flex-col gap-6">
              <div className="ibooks-stile-left" />
              <div className="ibooks-stile-right" />

              <div className="flex items-end justify-around gap-4 z-10 pt-4">
                {SAMPLE_BOOKS.map((b) => (
                  <div
                    key={b.id}
                    onClick={onEnterApp}
                    className="w-28 sm:w-36 aspect-[2/3] rounded-[3px] ibooks-book-item ibooks-book-shadow p-3 flex flex-col justify-between items-center text-center cursor-pointer select-none transition-transform"
                    style={{ background: b.coverBg }}
                  >
                    <div className="ibooks-book-spine" />
                    <div className="ibooks-book-pages" />
                    <div className="ibooks-cloth-frame" style={{ borderColor: b.borderColor }} />
                    <div className="ibooks-ribbon-wrap">
                      <div className={`ibooks-ribbon-tag ${b.ribbon.color}`}>{b.ribbon.text}</div>
                    </div>
                    <div className="my-auto z-1 px-1">
                      <h4 className="font-serif font-bold text-xs sm:text-sm leading-tight" style={{ color: b.titleColor }}>
                        {b.title}
                      </h4>
                    </div>
                    <p className="font-serif italic text-[10px] z-1 truncate" style={{ color: b.titleColor, opacity: 0.85 }}>
                      {b.author}
                    </p>
                  </div>
                ))}
              </div>

              <div className="w-full">
                <div className="ibooks-shelf-surface" />
                <div className="ibooks-shelf-ledge" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Direct Invitation Call to Action */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center space-y-6">
        <div className="p-8 sm:p-12 rounded-3xl bg-[#f0ebd9] dark:bg-[#1a1c21] border border-[#ded3be] dark:border-[#313540] shadow-xl space-y-4">
          <h2 className="font-serif font-bold text-3xl sm:text-4xl text-[#1e1b18] dark:text-[#f7f5f0] tracking-tight">
            Step Into Your Personal Reading Salon.
          </h2>
          <p className="text-xs sm:text-sm text-[#61594f] dark:text-[#a8a196] max-w-lg mx-auto leading-relaxed">
            Drag and drop your favorite EPUBs or explore our built-in classic library.
            No mandatory registration, no subscription, and no telemetry.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            {isAuthenticated ? (
              <button
                onClick={onEnterApp}
                className="px-7 py-3.5 bg-[#9a541b] hover:bg-[#834513] text-white rounded-xl font-semibold text-xs shadow-md transition press-feedback flex items-center justify-center gap-2"
              >
                <BookOpen className="w-4 h-4" />
                <span>Open Your Bookshelf</span>
              </button>
            ) : (
              <>
                <button
                  onClick={() => onOpenAuth(false)}
                  className="px-7 py-3.5 bg-[#9a541b] hover:bg-[#834513] text-white rounded-xl font-semibold text-xs shadow-md transition press-feedback flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>Sign In to Access Library</span>
                </button>
                <button
                  onClick={() => onOpenAuth(true)}
                  className="px-6 py-3.5 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 rounded-xl font-semibold text-xs transition press-feedback border border-stone-300 dark:border-stone-700"
                >
                  Create Account
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#e2d8c5] dark:border-[#2d3039] py-10 text-center text-xs text-[#7d7265] dark:text-[#888c96] space-y-3">
        <div className="flex items-center justify-center gap-4">
          <button onClick={onEnterApp} className="hover:text-[#9a541b] transition">
            Bookshelf
          </button>
          <span>·</span>
          <button onClick={() => onOpenAuth(false)} className="hover:text-[#9a541b] transition">
            Cloud Sync
          </button>
          <span>·</span>
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#9a541b] transition"
          >
            Specification
          </a>
        </div>
        <p className="text-[11px] text-[#9c9183] dark:text-[#6e727c]">
          Vigilant Memory · Personal Offline-First EPUB Reading Instrument
        </p>
      </footer>
      {/* Floating Skiper UI Reading Scroll Progress on Desktop */}
      <div className="fixed bottom-6 right-6 z-40 hidden sm:flex items-center justify-center p-1 rounded-full bg-[#fcfbf9]/90 dark:bg-[#1a1b1f]/90 backdrop-blur-md border border-[#e2d8c5] dark:border-[#2d3039] shadow-md hover:scale-105 transition-transform">
        <ScrollProgress size={38} strokeWidth={3} />
      </div>
    </div>
  );
};
