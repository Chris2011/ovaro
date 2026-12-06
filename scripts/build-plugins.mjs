#!/usr/bin/env node
/**
 * Builds the installable plugin packages in `plugins/<id>/` (`npm run plugins:build`; `npm run build` and the test
 * servers run it first). Each package becomes a plugin folder the app installs from:
 *
 *   public/plugins/<id>/manifest.json   from the package's package.json (`version` and its `ovaro` field)
 *   public/plugins/<id>/plugin.js       its src/index.ts as one ES module (Vite library build, Vue SFCs included)
 *   public/plugins/catalog.json         every package – the app's catalog (Plugins › Install) and the portal's
 *
 * `vue`, `vue-i18n`, `vue-router`, `@/shared/ui` and `@/plugin-api` are not bundled: they become the app's own, which
 * it hands to installed plugins as `globalThis.Ovaro` (`{ vue, i18n, router, ui, api, apiVersion }`) – one Vue, so
 * reactivity and components are shared, and `useI18n`/`useRoute` find the app's instances.
 * Any other `@/…` import of the app fails the build. All of public/plugins/ is generated (not in git).
 *
 *   node scripts/build-plugins.mjs            every package
 *   node scripts/build-plugins.mjs pomodoro   only these
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import * as vueRuntime from 'vue';
import * as vueI18n from 'vue-i18n';
import * as vueRouter from 'vue-router';
import { build } from 'vite';

const ROOT = resolve(import.meta.dirname, '..');
const PACKAGES = join(ROOT, 'plugins');
const OUT = join(ROOT, 'public', 'plugins');
const API_VERSION = Number(/export const API_VERSION = (\d+)/.exec(readFileSync(join(ROOT, 'src/plugin-host/context.ts'), 'utf8'))?.[1]);
const read = (file) => readFileSync(file, 'utf8');

/** The value exports of a TypeScript module (types left out): `export { a, b as c } from`, `export * as x from`, `export const x`. */
function valueExports(file) {
  const source = read(file);
  const names = new Set();
  for (const [, list] of source.matchAll(/^export \{([^}]+)\} from/gm)) {
    for (const part of list.split(',').map((p) => p.trim())) {
      if (part && !part.startsWith('type ')) {
        names.add(part.split(/\s+as\s+/).pop());
      }
    }
  }
  for (const [, name] of source.matchAll(/^export \* as (\w+) from/gm)) {
    names.add(name);
  }
  for (const [, name] of source.matchAll(/^export (?:const|function|class) (\w+)/gm)) {
    names.add(name);
  }
  return [...names];
}

const namesOf = (module) => Object.keys(module).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k) && k !== 'default');
const SHIMS = {
  vue: { from: 'vue', names: namesOf(vueRuntime) },
  'vue-i18n': { from: 'i18n', names: namesOf(vueI18n) },
  'vue-router': { from: 'router', names: namesOf(vueRouter) },
  '@/shared/ui': { from: 'ui', names: valueExports(join(ROOT, 'src/shared/ui/index.ts')) },
  '@/plugin-api': { from: 'api', names: valueExports(join(ROOT, 'src/plugin-api.ts')) },
};

/** Resolves the app's modules to what it hands installed plugins at run time. */
const appRuntime = {
  name: 'ovaro-app-runtime',
  enforce: 'pre',
  resolveId(id) {
    if (SHIMS[id]) {
      return `\0ovaro:${id}`;
    }
    if (id.startsWith('@/')) {
      this.error(`${id}: an installable plugin uses only vue, vue-i18n, vue-router, @/plugin-api and @/shared/ui from the app`);
    }
    return null;
  },
  load(id) {
    const shim = id.startsWith('\0ovaro:') && SHIMS[id.slice('\0ovaro:'.length)];
    if (!shim) {
      return null;
    }
    return [
      `const m = globalThis.Ovaro.${shim.from};`,
      'export default m;',
      shim.names.length ? `export const { ${shim.names.join(', ')} } = m;` : '',
    ].join('\n');
  },
};

/** The package's manifest.json: what the app shows before it runs any of the code. */
function manifestOf(pkg) {
  const o = pkg.ovaro ?? {};
  if (!o.id || !o.name) {
    throw new Error(`${pkg.name}: package.json needs ovaro.id and ovaro.name`);
  }
  return {
    id: o.id,
    name: o.name,
    description: o.description ?? pkg.description ?? '',
    version: pkg.version,
    apiVersion: o.apiVersion ?? API_VERSION,
    author: o.author ?? pkg.author ?? '',
    permissions: o.permissions ?? [],
    ...(o.icon ? { icon: o.icon } : {}),
    main: 'plugin.js',
  };
}

const only = process.argv.slice(2);
const folders = readdirSync(PACKAGES, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join(PACKAGES, e.name, 'package.json')))
  .map((e) => e.name)
  .filter((name) => !only.length || only.includes(name));

const catalog = [];
for (const folder of folders) {
  const dir = join(PACKAGES, folder);
  const pkg = JSON.parse(read(join(dir, 'package.json')));
  const manifest = manifestOf(pkg);
  const outDir = join(OUT, manifest.id);
  await build({
    configFile: false,
    root: dir,
    logLevel: 'warn',
    plugins: [appRuntime, vue()],
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      lib: { entry: join(dir, 'src/index.ts'), formats: ['es'], fileName: () => 'plugin.js' },
      outDir,
      emptyOutDir: true,
      copyPublicDir: false,
      // one file: styles of Vue components stay inline (use Ov* components and Tailwind classes instead)
      cssCodeSplit: false,
      // one module: a dynamic import() of the plugin's own code is inlined – installed code runs from a blob, which has
      // no folder to load more files from
      rolldownOptions: { output: { codeSplitting: false } },
    },
  });
  const extra = readdirSync(outDir).filter((file) => file !== 'plugin.js');
  if (extra.length) {
    throw new Error(`${manifest.id}: the build made more than plugin.js (${extra.join(', ')}) – an installed plugin is one module`);
  }
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  catalog.push({
    id: manifest.id,
    name: manifest.name,
    description: manifest.description,
    author: manifest.author,
    version: manifest.version,
    ...(manifest.icon ? { icon: manifest.icon } : {}),
    url: `${manifest.id}/`,
  });
  console.log(`plugin ${manifest.id} ${manifest.version} → public/plugins/${manifest.id}/`);
}

if (!only.length) {
  // folders of packages that are gone
  for (const entry of existsSync(OUT) ? readdirSync(OUT, { withFileTypes: true }) : []) {
    if (entry.isDirectory() && !catalog.some((c) => c.id === entry.name)) {
      rmSync(join(OUT, entry.name), { recursive: true, force: true });
    }
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);
}
