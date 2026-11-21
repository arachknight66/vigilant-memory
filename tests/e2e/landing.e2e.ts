import { expect, test } from '@playwright/test';

test('landing links and reader samples remain usable on a narrow display', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => {
    localStorage.setItem('vigilant_supabase_url', 'https://vm-landing-test.supabase.co');
    localStorage.setItem('vigilant_supabase_anon_key', 'fixture-key');
  });
  await page.goto('/#bookshelf');
  const shelf = page.locator('#bookshelf');
  await expect(shelf.getByRole('heading')).toHaveText('Sample bookshelf');
  await expect.poll(async () => (await shelf.boundingBox())?.y).toBeLessThan(160);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByRole('button', { name: 'Read a sample of Frankenstein' }).press('Enter');
  const sample = page.getByRole('article', { name: 'Reading sample' });
  await expect(sample.getByText('Frankenstein', { exact: true })).toBeVisible();
  await expect(sample.getByText('Page 1 of 2')).toBeVisible();
  await sample.getByRole('button', { name: 'Next sample page' }).click();
  await expect(sample.getByText('Page 2 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Night', exact: true }).click();
  await expect(page.locator('.vm-landing-book')).toHaveAttribute('data-paper', 'midnight');

  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Features' }).click();
  await expect(page).toHaveURL(/#principles$/);
  await page.getByRole('navigation', { name: 'Account and library' }).getByRole('link', { name: 'Create an account' }).click();
  await expect(page).toHaveURL(/#signup$/);
  await expect(page.getByRole('heading', { name: 'Create Cloud Account' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
