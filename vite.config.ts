import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { remoteBridge } from './src/plugins/builtin/remote-api/server/bridge';
import { aiProxy } from './src/plugins/builtin/ai-assistant/server/proxy';

/** Where the app is served from: `/` by default, a sub path for the demo on GitHub Pages (pages.yml sets BASE_PATH). */
const BASE = process.env.BASE_PATH ?? '/';

export default defineConfig(() => ({
  base: BASE,
  plugins: [vue(), tailwindcss(), remoteBridge(), aiProxy()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  define: {
    __VUE_I18N_FULL_INSTALL__: true,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
}));
