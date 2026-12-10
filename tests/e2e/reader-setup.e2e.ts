import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { buildGoldenEpub2Alice, buildGoldenEpub3Scholar } from '../fixtures/build-golden-epubs';

const backend = 'https://vm-setup.supabase.co';
const userId = '22222222-2222-4222-8222-222222222222';
const otherUserId = '33333333-3333-4333-8333-333333333333';
const quotaError = 'Cloud storage is full. Delete a cloud book, then retry. This EPUB is still on your device.';

test('confirmation, setup, shelf order, appearance and recommendations work together', async ({ page }) => {
  const epub = Buffer.from(buildGoldenEpub2Alice());
  const session = {
    access_token: 'fixture-token',
    refresh_token: 'fixture-refresh',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: { id: userId, email: 'reader@example.test', aud: 'authenticated' },
  };
  await page.addInitScript(() => {
    localStorage.setItem('vigilant_supabase_url', 'https://vm-setup.supabase.co');
    localStorage.setItem('vigilant_supabase_anon_key', 'fixture-key');
  });
  let quotaRejections = 0;
  await page.route(`${backend}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const headers = { 'access-control-allow-origin': '*' };
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ headers: {
        ...headers,
        'access-control-allow-methods': 'GET, POST, OPTIONS, DELETE',
        'access-control-allow-headers': '*',
      } });
    } else if (path === '/auth/v1/signup') {
      await route.fulfill({ headers, json: session.user });
    } else if (path === '/auth/v1/token') {
      await route.fulfill({ headers, json: session });
    } else if (path === '/functions/v1/epub-storage' && route.request().postDataJSON().action === 'reserve') {
      quotaRejections++;
      await route.fulfill({ headers, json: { error: quotaError } });
    } else {
      await route.fulfill({ headers, json: [] });
    }
  });
  let epubDownloads = 0;
  await page.route('**/recommendations.json', (route) => route.fulfill({ json: [{
    title: 'Alice’s Adventures in Wonderland',
    author: 'Lewis Carroll',
    epub: '/recommendations/alice.epub',
    sha256: createHash('sha256').update(epub).digest('hex'),
  }] }));
  await page.route('**/recommendations/alice.epub', (route) => {
    epubDownloads++;
    return route.fulfill({ body: epub, contentType: 'application/epub+zip' });
  });

  await page.goto('/#library');
  await expect(page.getByRole('heading', { name: 'Sign In to Inglenook' })).toBeVisible();
  await page.goto('/#signup');
  await page.getByLabel('Email Address').fill('reader@example.test');
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.locator('form').getByRole('button', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(page.getByText('reader@example.test', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Go to sign in' }).click();
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.locator('form').getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByRole('heading', { name: 'Choose your look' })).toBeVisible();
  await page.getByRole('button', { name: 'Garden', exact: true }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Add your first book' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip for now' }).click();

  const shelf = page.getByRole('region', { name: 'Recommended by Inglenook' });
  const myBooks = page.getByRole('heading', { name: 'My books', exact: true });
  await expect(shelf).toBeVisible();
  await expect(myBooks).toBeVisible();
  expect((await shelf.boundingBox())!.y).toBeLessThan((await myBooks.boundingBox())!.y);
  await shelf.getByLabel('Recommendation shelf options').click();
  await shelf.getByRole('button', { name: 'Move to bottom' }).click();
  await page.reload();
  await expect(shelf).toBeVisible();
  expect((await shelf.boundingBox())!.y).toBeGreaterThan((await myBooks.boundingBox())!.y);

  await page.goto('/#settings');
  await expect(page.getByLabel('Shelf material')).toHaveValue('oak');
  await page.getByLabel('Shelf material').selectOption('ebony');
  await page.getByLabel('Accent color').selectOption('brass');
  await page.getByLabel('Reading paper').selectOption('oled');
  await expect(page.locator('.dogear-custom-preview')).toHaveAttribute('data-paper', 'oled');
  await page.reload();
  await expect(page.getByLabel('Shelf material')).toHaveValue('ebony');
  await expect(page.getByLabel('Accent color')).toHaveValue('brass');
  await expect(page.getByLabel('Reading paper')).toHaveValue('oled');
  await page.getByRole('button', { name: 'Reset to preset' }).click();
  await expect(page.getByLabel('Shelf material')).toHaveValue('oak');
  await expect(page.getByLabel('Reading paper')).toHaveValue('light');

  const upload = page.getByLabel('Upload custom background');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ba82a8';
    context.fillRect(0, 0, 16, 16);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await upload.setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByRole('button', { name: 'Remove background' })).toBeVisible();
  await page.getByText('Advanced settings', { exact: true }).click();
  await page.getByLabel('Upload slab image').setInputFiles({
    name: 'slab.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  });
  await page.getByLabel('Fit slab image').selectOption('tile');
  await page.goto('/#library');
  const library = page.getByLabel('Library Bookshelf');
  await expect(library).toHaveCSS('background-image', /blob:/);
  await page.reload();
  await expect(library).toHaveCSS('background-image', /blob:/);
  const ledge = library.locator('.ibooks-shelf-ledge').first();
  await expect(ledge).toHaveCSS('background-image', /blob:/);
  await expect(ledge).toHaveCSS('background-repeat', 'no-repeat, repeat-x');
  await page.getByRole('link', { name: 'Customize bookshelf' }).click();
  await page.getByRole('button', { name: 'Remove background' }).click();
  await expect(page.getByRole('button', { name: 'Remove background' })).toHaveCount(0);
  await page.getByText('Advanced settings', { exact: true }).click();
  await expect(page.getByLabel('Fit slab image')).toHaveValue('tile');
  await page.getByRole('button', { name: 'Remove slab image' }).click();
  await expect(page.getByLabel('Fit slab image')).toHaveCount(0);

  await page.goto('/#analytics');
  await expect(page).toHaveURL(/#reading-activity$/);
  const activity = page.getByRole('region', { name: 'Reading activity' });
  await expect(activity.getByRole('list', { name: 'This week' }).getByRole('listitem')).toHaveCount(7);
  const goalGroup = page.getByRole('group', { name: 'Daily goal' });
  await goalGroup.getByRole('button', { name: '15 min' }).click();
  await expect(goalGroup.getByRole('button', { name: '15 min' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('of 15 min')).toBeVisible();
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: viewport.height });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize(viewport);
  await activity.getByRole('button', { name: 'Share streak' }).click();
  const share = page.getByRole('region', { name: 'Share your streak' });
  await share.getByRole('button', { name: 'Post 1080 × 1350' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    share.getByRole('button', { name: 'Download image' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^inglenook-streak-\d+-days\.png$/);
  await expect(share.getByRole('status')).toHaveText('Image saved to your downloads.');

  await page.goto('/#library');
  await shelf.getByRole('button', { name: /Alice/ }).click();
  const chapter = page.frameLocator('iframe[title="EPUB Chapter Viewport"]');
  await expect(chapter.getByText('Chapter I: Down the Rabbit-Hole')).toBeVisible();
  await page.keyboard.press(']');
  await expect(chapter.getByText('Chapter II: The Pool of Tears')).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('vigilant_memory_db');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<number | undefined>((resolve, reject) => {
        const request = database.transaction('device_reading_states').objectStore('device_reading_states').getAll();
        request.onsuccess = () => resolve(request.result[0]?.anchor?.spineIndex);
        request.onerror = () => reject(request.error);
      });
    } finally {
      database.close();
    }
  })).toBe(1);
  await expect.poll(() => quotaRejections).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(page.getByText(/Cloud storage is full. Your book is still on this device/)).toBeVisible();
  await shelf.getByRole('button', { name: /Alice/ }).click();
  await expect(chapter.getByText('Chapter II: The Pool of Tears')).toBeVisible();
  expect(epubDownloads).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('img', { name: "Alice's Adventures in Wonderland" })).toHaveCount(1);
  await page.goto('/#profile');
  const journal = page.getByRole('region', { name: 'My reading journal' });
  await expect(journal.getByRole('button', { name: /Alice/ })).toBeVisible();
  await page.goto('/#library');

  await page.evaluate((otherSession) => {
    localStorage.setItem('sb-vm-setup-auth-token', JSON.stringify(otherSession));
  }, { ...session, user: { ...session.user, id: otherUserId, email: 'another@example.test' } });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Choose your look' })).toBeVisible();
  await page.getByRole('button', { name: 'Use Classic' }).click();
  await page.getByRole('button', { name: 'Choose EPUB', exact: true }).click();
  const importDialog = page.getByRole('dialog', { name: 'Add a book' });
  await importDialog.locator('input[type="file"]').setInputFiles({
    name: 'scholar.epub',
    mimeType: 'application/epub+zip',
    buffer: Buffer.from(await buildGoldenEpub3Scholar()),
  });
  await expect(importDialog).toBeHidden();
  await expect(myBooks).toBeVisible();
  await expect(page.getByRole('img', { name: "Alice's Adventures in Wonderland" })).toHaveCount(0);
  expect((await shelf.boundingBox())!.y).toBeLessThan((await myBooks.boundingBox())!.y);
});
