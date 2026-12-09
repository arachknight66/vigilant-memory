import React, { useEffect, useState } from 'react';
import { ArrowRight, Flame } from 'lucide-react';
import './landing.css';

interface LandingPageProps {
  isAuthenticated?: boolean;
  onSignOut?: () => void;
}

const SPINES = [
  ['#6e2a2a', 34, 200, 'Emma', 'Jane Austen, 1815', 'A matchmaker who cannot see her own heart.'],
  ['#2f4a3a', 42, 236, 'Middlemarch', 'George Eliot, 1871', 'A whole town, and every quiet ambition in it.'],
  ['#7a5a2e', 28, 180, 'Odes', 'John Keats, 1819', 'Nightingales, urns and the ache of autumn.'],
  ['#3b3456', 46, 250, 'Jane Eyre', 'Charlotte Brontë, 1847', 'A governess, a locked attic, a fierce will.'],
  ['#8a3f1e', 36, 214, 'Little Women', 'Louisa May Alcott, 1868', 'Four sisters, one hearth, a long winter.'],
  ['#4d2e1e', 30, 196, 'Walden', 'Henry David Thoreau, 1854', 'Two years in a cabin by a pond.'],
  ['#2e3f55', 44, 240, 'Moby-Dick', 'Herman Melville, 1851', 'Call him Ishmael. Then hold on.'],
  ['#6b4a5a', 32, 206, 'Persuasion', 'Jane Austen, 1817', 'A second chance, eight years late.'],
  ['#5c6b3a', 38, 226, 'Kidnapped', 'Robert Louis Stevenson, 1886', 'Heather, outlaws and a long walk home.'],
  ['#7e2f3a', 40, 232, 'Dracula', 'Bram Stoker, 1897', 'Letters and diaries from a very bad trip.'],
  ['#3f2a1c', 30, 190, 'Poems', 'Emily Dickinson, 1890', 'Small verses with enormous rooms inside.'],
] as const;

const STEPS = [
  { n: 'I.', title: 'Bring a book home', description: 'Drop in any DRM-free EPUB. It settles onto your shelf, cover and all.' },
  { n: 'II.', title: 'Light the lamp', description: 'Choose paper, sepia or night pages, and a typeface that suits the hour.' },
  { n: 'III.', title: 'Leave a ribbon', description: 'Close the book anywhere. Your place is kept warm on every device.' },
];

const COMFORTS = [
  { title: 'Read by lamplight, offline', description: 'Your books live on your shelf. No signal needed on a stormy night.' },
  { title: 'Pencil in the margins', description: 'Underline a line you love and tuck a note beside it.' },
  { title: 'Your place, kept warm', description: 'Pick up on another device right where you left off.' },
  { title: 'Private, like a diary', description: 'Your books and notes are yours. No feeds, no sharing.' },
];

export function LandingPage({ isAuthenticated = false, onSignOut }: LandingPageProps) {
  const [pulled, setPulled] = useState<string | null>(null);
  const pulledBook = SPINES.find((spine) => spine[3] === pulled);
  const libraryHref = isAuthenticated ? '#library' : '#auth';
  const joinHref = isAuthenticated ? '#library' : '#signup';

  useEffect(() => {
    // The static shell can resolve a fragment before the landing page mounts.
    const id = window.location.hash.slice(1).toLowerCase();
    if (!['home', 'bookshelf', 'principles', 'evening'].includes(id)) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="vm-landing" id="home">
      <a className="vm-landing-skip" href="#bookshelf">Skip to the shelf</a>
      <header className="vm-landing-header">
        <div className="vm-landing-header-inner">
          <a className="vm-landing-brand" href="#home">
            <Flame size={24} strokeWidth={1.8} aria-hidden="true" />
            Inglenook
          </a>
          <nav aria-label="On this page" className="vm-landing-nav">
            <a href="#evening">An evening in</a>
            <a href="#bookshelf">The old shelf</a>
            <a href="#principles">Small comforts</a>
          </nav>
          <a className="vm-landing-pill vm-landing-pill-light" href={libraryHref}>
            {isAuthenticated ? 'My library' : 'Sign in'}
          </a>
        </div>
      </header>

      <main>
        <section className="vm-landing-hero" aria-labelledby="vm-landing-heading">
          <div className="vm-landing-shell vm-landing-hero-inner">
            <div className="vm-landing-intro">
              <p className="vm-landing-eyebrow">A warm corner for your books</p>
              <h1 id="vm-landing-heading">Pull up a chair.<br /><em>Stay a while.</em></h1>
              <p className="vm-landing-lede">A quiet reading nook for your DRM-free EPUBs. Read offline by lamplight, pencil notes in the margins, and find your place waiting on any device.</p>
              <div className="vm-landing-actions">
                <a className="vm-landing-pill vm-landing-pill-dark" href={joinHref}>
                  {isAuthenticated ? 'Back to my shelf' : 'Claim your corner'} <ArrowRight size={18} aria-hidden="true" />
                </a>
                <a className="vm-landing-text-link" href="#bookshelf">Browse the old shelf</a>
              </div>
            </div>
            <figure id="bookshelf" className="vm-landing-bookcase" aria-label="The old shelf">
              <div className="vm-landing-cubby" role="group" aria-label="Books on the shelf">
                {SPINES.map(([color, width, height, title]) => (
                  <button
                    key={title}
                    type="button"
                    aria-label={`Take down ${title}`}
                    aria-pressed={pulled === title}
                    style={{ background: color, width, height }}
                    onClick={() => setPulled(pulled === title ? null : title)}
                  >
                    <i aria-hidden="true">{title}</i>
                  </button>
                ))}
              </div>
              <div className="vm-landing-board" />
              <figcaption className="vm-landing-shelf-note" aria-live="polite">
                {pulledBook ? (
                  <span key={pulledBook[3]}><strong>{pulledBook[3]} · {pulledBook[4]}</strong>{pulledBook[5]}</span>
                ) : (
                  <span>Your shelf, warm and waiting. Take a book down.</span>
                )}
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="evening" className="vm-landing-evening" aria-labelledby="vm-landing-evening-title">
          <div className="vm-landing-shell">
            <h2 id="vm-landing-evening-title">How an evening goes</h2>
            <ol>
              {STEPS.map(step => (
                <li key={step.n}>
                  <span>{step.n}</span>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>


        <aside className="vm-landing-quote" aria-label="A thought for the evening">
          <blockquote>
            <p>“A room without books is like a body without a soul.”</p>
            <cite>Marcus Tullius Cicero</cite>
          </blockquote>
        </aside>

        <section id="principles" className="vm-landing-comforts" aria-labelledby="vm-landing-features-title">
          <div className="vm-landing-shell">
            <div>
              <h2 id="vm-landing-features-title">Small comforts, kept simple.</h2>
              <p>No feeds, no streaks, no noise. Just you, a good book, and something warm to drink.</p>
            </div>
            <ul>
              {COMFORTS.map(({ title, description }) => (
                <li key={title}><h3>{title}</h3><p>{description}</p></li>
              ))}
            </ul>
          </div>
        </section>

        <section className="vm-landing-invite" aria-labelledby="vm-landing-invite-title">
          <div className="vm-landing-shell">
            <h2 id="vm-landing-invite-title">The kettle’s on. Your chair is free.</h2>
            <p>Make an account, bring your EPUBs, and settle in. It takes a minute.</p>
            <a className="vm-landing-pill vm-landing-pill-light" href={joinHref}>
              {isAuthenticated ? 'Open my library' : 'Get started'}
            </a>
          </div>
        </section>
      </main>

      <footer className="vm-landing-footer">
        <div className="vm-landing-shell">
          <p><a className="vm-landing-brand" href="#home">Inglenook</a> <span>· Made for slow evenings and long chapters.</span></p>
          <nav aria-label="Account and library">
            <a href={libraryHref}>{isAuthenticated ? 'My library' : 'Sign in'}</a>
            <a href={isAuthenticated ? '#settings' : '#signup'}>{isAuthenticated ? 'Settings' : 'Create an account'}</a>
            {isAuthenticated && <button type="button" onClick={onSignOut}>Sign out</button>}
          </nav>
        </div>
      </footer>
    </div>
  );
}
