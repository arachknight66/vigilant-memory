import { expect, test } from '@playwright/test';

test('landing links and the shelf remain usable on a narrow display', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => {
    localStorage.setItem('vigilant_supabase_url', 'https://vm-landing-test.supabase.co');
    localStorage.setItem('vigilant_supabase_anon_key', 'fixture-key');
  });
  await page.goto('/#bookshelf');
  const shelf = page.getByRole('figure', { name: 'The old shelf' });
  await expect(shelf).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  const emma = shelf.getByRole('button', { name: 'Take down Emma' });
  await emma.press('Enter');
  await expect(emma).toHaveAttribute('aria-pressed', 'true');
  await expect(shelf.getByText('Emma · Jane Austen, 1815')).toBeVisible();
  await emma.click();
  await expect(emma).toHaveAttribute('aria-pressed', 'false');
  await expect(shelf.getByText(/Take a book down/)).toBeVisible();

  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Small comforts' }).click();
  await expect(page).toHaveURL(/#principles$/);
  await page.getByRole('navigation', { name: 'Account and library' }).getByRole('link', { name: 'Create an account' }).click();
  await expect(page).toHaveURL(/#signup$/);
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
