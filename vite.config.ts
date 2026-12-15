/// <reference types="vitest/config" />
import { createReadStream, existsSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

// PDF.js loads what some PDFs need on demand: character maps (Japanese text), standard fonts,
// colour profiles and image decoders. They are copied next to the app as pdfjs/… (and served
// from node_modules while developing). Its engine for scripts inside PDFs isn't used: left out.
const PDFJS = resolve('node_modules/pdfjs-dist');
const PDFJS_DIRS = ['cmaps', 'standard_fonts', 'iccs', 'wasm'];
const skip = (file: string) => /quickjs/i.test(file);

function pdfjsAssets(): Plugin {
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url?.match(/\/pdfjs\/([a-z_]+)\/([^?#]+)/);
        if (!m || !PDFJS_DIRS.includes(m[1])) return next();
        const dir = join(PDFJS, m[1]);
        const file = resolve(dir, decodeURIComponent(m[2]));
        if (!file.startsWith(dir + sep) || skip(file) || !existsSync(file)) return next();
        if (file.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
        createReadStream(file).pipe(res);
      });
    },
    async writeBundle(options) {
      const out = options.dir ?? resolve('dist');
      for (const d of PDFJS_DIRS) await cp(join(PDFJS, d), join(out, 'pdfjs', d), { recursive: true, filter: (src) => !skip(src) });
    },
  };
}

// Relative base so the build works at https://<user>.github.io/study-app/
// (and anywhere else) without hard-coding the repo name.
export default defineConfig({
  base: './',
  plugins: [
    svelte(),
    pdfjsAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Study Log',
        short_name: 'Study',
        description: 'Study for exams and qualifications: questions, notes and handwriting.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#e8e9ea',
        theme_color: '#34495a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        // .mjs: the PDF reader's worker, so PDFs open offline too. Its other files load when needed.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,webmanifest}'],
        globIgnores: ['pdfjs/**'],
        navigateFallback: 'index.html',
        // Font files are kept once used, so a chosen font works offline.
        runtimeCaching: [
          { urlPattern: /\.woff2$/, handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 80 } } },
          { urlPattern: /\/pdfjs\//, handler: 'CacheFirst', options: { cacheName: 'pdfjs', expiration: { maxEntries: 300 } } },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // The Markdown reader for notes gets a file of its own: it rarely changes, so app updates
        // don't download it again.
        manualChunks(id) {
          if (/[\\/]node_modules[\\/](markdown-it|mdurl|entities|uc\.micro|linkify-it|punycode\.js)[\\/]/.test(id)) return 'markdown';
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
