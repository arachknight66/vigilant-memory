import type { ThemeName } from '../../types/domain';

export const looks = {
  classic: { label: 'Classic', shelf: 'walnut', accent: 'rose', paper: 'sepia' },
  garden: { label: 'Garden', shelf: 'oak', accent: 'fern', paper: 'light' },
  midnight: { label: 'Midnight', shelf: 'ebony', accent: 'brass', paper: 'dark' },
} as const;

export const shelves = { walnut: 'Walnut', oak: 'Light oak', ebony: 'Dark wood' } as const;
export const accents = { rose: 'Dusty rose', fern: 'Fern', brass: 'Brass' } as const;
export const papers = { light: 'Paper', sepia: 'Warm paper', dark: 'Night', oled: 'Midnight' } satisfies Record<ThemeName, string>;

export interface Appearance {
  preset: keyof typeof looks;
  shelf: keyof typeof shelves;
  accent: keyof typeof accents;
}

export function readAppearance(userId: string): Appearance {
  const fallback: Appearance = { preset: 'classic', shelf: 'walnut', accent: 'rose' };
  try {
    const saved = JSON.parse(localStorage.getItem(`dogear-look:${userId}`) ?? 'null');
    if (saved && Object.hasOwn(looks, saved.preset) && Object.hasOwn(shelves, saved.shelf) &&
      Object.hasOwn(accents, saved.accent)) return saved;
  } catch {
    // Use the default when stored preferences are unavailable.
  }
  return fallback;
}
