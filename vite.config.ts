import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { remoteBridge } from './src/plugins/builtin/remote-api/server/bridge';
import { aiProxy } from './src/plugins/builtin/ai-assistant/server/proxy';

/** Where the app is served from: `/` by default, a sub path for the demo on GitHub Pages (pages.yml sets BASE_PATH). */
const BASE = process.env.BASE_PATH ?? '/';

/** The Ovaro server (`npm run server`) behind the dev server and `vite preview`: its API, sign-in and webhooks. */
const SERVER = process.env.OVARO_SERVER_URL ?? 'http://localhost:8787';
const proxy = Object.fromEntries(['/api', '/auth', '/hooks'].map((path) => [path, { target: SERVER, changeOrigin: false }]));

export default defineConfig(({ mode }) => ({
  base: BASE,
  // `npm run dev:mine` and the demo may run side by side: each keeps its own prepared dependencies
  cacheDir: mode === 'mine' ? 'node_modules/.vite-mine' : undefined,
  plugins: [vue(), tailwindcss(), remoteBridge(), aiProxy()],
  // 5290: the address of .env.example's OVARO_PUBLIC_URL (the sign-in returns there)
  server: { port: 5290, proxy },
  preview: { proxy },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  define: {
    __VUE_I18N_FULL_INSTALL__: true,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
}));
