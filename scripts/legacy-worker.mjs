import { build } from 'esbuild';
import { transformAsync } from '@babel/core';
import transformDestructuring from '@babel/plugin-transform-destructuring';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function buildLegacyWorker(entry, outfile, define = {}) {
  const output = await build({
    entryPoints: [entry], outfile, bundle: true, format: 'iife',
    target: ['chrome90', 'safari14'], platform: 'browser', minify: true, write: false,
    // Safari 14 has a destructuring bug. esbuild cannot lower it; Babel does the final pass.
    supported: { destructuring: true }, define,
  });
  const result = await transformAsync(output.outputFiles[0].text, {
    babelrc: false, configFile: false, plugins: [transformDestructuring], compact: true, comments: false,
  });
  await mkdir(dirname(outfile), { recursive: true });
  await writeFile(outfile, result.code);
  console.log(`Built ${outfile}: ${Math.round(Buffer.byteLength(result.code) / 1024)} KiB`);
}
