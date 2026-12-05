import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

/**
 * The plugin portal (`npm run portal`, `npm run portal:build`): a page of its own next to the app, built into
 * `dist-portal/` with the app's tools. The release workflow puts it on GitHub Pages under `/<repository>/portal/`,
 * beside the app. `base: './'` keeps every path relative. Its data comes from `scripts/plugin-catalog.mjs`.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  plugins: [
    vue(),
    {
      name: 'security-policy',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY }, injectTo: 'head-prepend' },
      ],
    },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  build: { outDir: fileURLToPath(new URL('../dist-portal', import.meta.url)), emptyOutDir: true },
  server: { port: 5296 },
});
