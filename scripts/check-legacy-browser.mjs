import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
const require = createRequire(import.meta.url);
// An older Playwright runner may be supplied: current locator helpers require newer DOM APIs.
const { chromium } = require(process.env.LEGACY_PLAYWRIGHT_MODULE || '@playwright/test');
const root = resolve('out');
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep)) throw new Error('Bad path');
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    response.end(await readFile(file));
  } catch { response.writeHead(404); response.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.LEGACY_CHROMIUM_PATH, headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error('Browser error:', error.message); });
  await page.addInitScript(() => {
    const userId = '55555555-5555-4555-8555-555555555555';
    localStorage.setItem('vigilant_supabase_url', 'https://vm-legacy.supabase.co');
    localStorage.setItem('vigilant_supabase_anon_key', 'fixture-key');
    localStorage.setItem(`dogear-setup:${userId}`, 'done');
    localStorage.setItem('sb-vm-legacy-auth-token', JSON.stringify({ access_token: 'fixture', refresh_token: 'fixture', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: userId, email: 'reader@example.test' } }));
  });
  await page.route('https://vm-legacy.supabase.co/**', route => route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  const url = `http://127.0.0.1:${server.address().port}`;
  await page.goto(url + '/#library');
  await page.waitForFunction(() => Boolean(document.querySelector('[title="Search Library"]')));
  await page.evaluate(() => document.querySelector('[title="Add a book"]').click());
  await page.waitForFunction(() => Boolean(document.querySelector('dialog[open]')));
  await page.keyboard.press('Escape');
  const epub = await readFile('public/recommendations/the-great-gatsby.epub');
  await page.evaluate(bytes => new Promise((resolve, reject) => {
    const worker = new Worker('/workers/epub-import.worker.js');
    worker.onerror = () => { worker.terminate(); reject(new Error('Import worker failed')); };
    worker.onmessage = ({ data }) => {
      if (data.type === 'IMPORT_SUCCESS') { worker.terminate(); resolve(data.bookId); }
      if (data.type === 'IMPORT_ERROR') { worker.terminate(); reject(new Error(data.message)); }
    };
    const buffer = Uint8Array.from(bytes).buffer;
    worker.postMessage({ type: 'IMPORT_EPUB_BUFFER', requestId: 'legacy', userId: '55555555-5555-4555-8555-555555555555', fileName: 'gatsby.epub', buffer }, [buffer]);
  }), Array.from(epub));
  await page.waitForFunction(() => Boolean(document.querySelector('.ibooks-book-item')));
  await page.evaluate(() => document.querySelector('.ibooks-book-item').click());
  await page.waitForFunction(() => (document.querySelector('iframe')?.contentDocument?.body?.children.length || 0) > 0);
  await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true })));
  await page.waitForFunction(() => Boolean(document.querySelector('input[placeholder="Search words, phrases..."]')));
  await page.fill('input[placeholder="Search words, phrases..."]', 'Gatsby');
  await page.waitForFunction(() => /occurrences found/.test(document.body.textContent));
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.context().setOffline(true);
  await page.goto(url + '/#library');
  await page.reload();
  await page.waitForFunction(() => Boolean(document.querySelector('.ibooks-book-item')));
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(JSON.stringify({ browser: await browser.version(), passed: ['library', 'import dialog', 'classic EPUB worker', 'reader', 'worker search', 'offline reload'] }));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
