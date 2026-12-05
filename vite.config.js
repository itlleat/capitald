import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [
    {
      name: 'clearpath-service-worker',
      apply: 'build',
      async writeBundle(options, bundle) {
        const outDir = resolve(options.dir || 'dist');
        const assets = Object.keys(bundle).filter(file => file.startsWith('assets/') && /\.(js|css)$/.test(file));
        const files = ['index.html', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', ...assets].sort();
        const hash = createHash('sha256');
        for (const file of files) {
          hash.update(file);
          hash.update(await readFile(resolve(outDir, file)));
        }
        const worker = await readFile(resolve('src', 'service-worker.js'), 'utf8');
        hash.update(worker);
        const config = `const CACHE_NAME = ${JSON.stringify(`clearpath-static-${hash.digest('hex').slice(0, 16)}`)};\nconst PRECACHE_URLS = ${JSON.stringify(files.map(file => `/${file}`))};\n`;
        await writeFile(resolve(outDir, 'sw.js'), config + worker);
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } },
  },
});
