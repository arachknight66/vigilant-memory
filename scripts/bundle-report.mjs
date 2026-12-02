import { readFile, readdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const files = [];
async function walk(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isDirectory()) await walk(path);
    else if (/\.(js|css)$/.test(path)) {
      const bytes = await readFile(path);
      files.push({ path: path.replace(/^out/, ''), bytes: bytes.length, gzipBytes: gzipSync(bytes).length });
    }
  }
}
await walk('out/_next/static');
const report = {
  generatedAt: new Date().toISOString(),
  budgetGzipBytes: 180 * 1024,
  note: 'All chunks listed; startup transfer is measured by the performance browser test, including dynamic library chunks.',
  totalGzipBytes: files.reduce((total, file) => total + file.gzipBytes, 0),
  files: files.sort((a, b) => b.gzipBytes - a.gzipBytes),
};
await writeFile('out/bundle-report.json', JSON.stringify(report, null, 2));
console.log(`Bundle report: ${files.length} JS/CSS assets; ${Math.round(report.totalGzipBytes / 1024)} KiB gzip across all optional screens.`);
