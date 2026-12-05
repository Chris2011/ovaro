#!/usr/bin/env node
/**
 * The plugin portal's data (`npm run portal:build` runs it first): every built-in plugin – its manifest (id, version,
 * package), its English name and description, its README and its picture – and the installable plugins of
 * `public/plugins/catalog.json` (built from the packages in `plugins/` by `scripts/build-plugins.mjs`, which runs
 * first). Writes `portal/public/catalog.json` and copies the pictures to `portal/public/pictures/` (both generated).
 *
 *   node scripts/plugin-catalog.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const BUILTIN = 'src/plugins/builtin';
const OUT = 'portal/public';
/** Plugins that only ship in development builds. */
const DEV_ONLY = new Set(['example']);

const read = (file) => readFileSync(file, 'utf8');
const field = (source, name) => new RegExp(`\\b${name}: '([^']+)'`).exec(source)?.[1];
/** A dotted i18n key (`goals.name`) in an en.json. */
const message = (messages, key) => key?.split('.').reduce((node, part) => node?.[part], messages);

rmSync(join(OUT, 'pictures'), { recursive: true, force: true });
mkdirSync(join(OUT, 'pictures'), { recursive: true });

/** The README without its first picture, and that picture (the portal shows it above the text). */
function readme(folder) {
  const file = join(folder, 'README.md');
  if (!existsSync(file)) {
    return { text: '', picture: undefined };
  }
  const source = read(file);
  const shot = /^!\[[^\]]*\]\(([^)]+\.png)\)\s*$/m.exec(source);
  let picture;
  if (shot) {
    const from = join(folder, shot[1]);
    if (existsSync(from)) {
      picture = `pictures/${basename(from)}`;
      copyFileSync(from, join(OUT, picture));
    }
  }
  // the title is the portal's heading already; relative links lead nowhere outside the repository
  const text = source
    .replace(shot?.[0] ?? '\u0000', '')
    .replace(/^# .*\n/, '')
    .replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, '$1')
    .trim();
  return { text, picture };
}

const plugins = readdirSync(BUILTIN, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !DEV_ONLY.has(entry.name))
  .map(({ name: folderName }) => {
    const folder = join(BUILTIN, folderName);
    const source = read(join(folder, 'index.ts'));
    const manifest = source.slice(source.indexOf('manifest:'));
    const id = field(manifest, 'id');
    const enFile = join(folder, 'i18n', 'en.json');
    const en = existsSync(enFile) ? JSON.parse(read(enFile)) : {};
    const { text, picture } = readme(folder);
    return {
      id,
      name: message(en, field(manifest, 'name')) ?? id,
      description: message(en, field(manifest, 'description')) ?? '',
      version: field(manifest, 'version') ?? '',
      package: field(manifest, 'package') ?? 'shared',
      source: 'builtin',
      readme: text,
      picture,
    };
  })
  .filter((plugin) => plugin.id)
  .sort((a, b) => a.name.localeCompare(b.name));

// the installable ones: their url (a plugin folder) is relative to the catalog, which the app serves under plugins/;
// their manifest.json says which rights they ask for
const installable = JSON.parse(read('public/plugins/catalog.json')).map((entry) => ({
  permissions: existsSync(join('public/plugins', entry.url, 'manifest.json'))
    ? (JSON.parse(read(join('public/plugins', entry.url, 'manifest.json'))).permissions ?? [])
    : undefined,
  id: entry.id,
  name: entry.name,
  description: entry.description,
  version: entry.version,
  author: entry.author,
  package: 'community',
  source: 'catalog',
  url: `plugins/${entry.url}`,
  // a package of this repository has its README (and picture) in plugins/<id>/
  ...(({ text, picture }) => ({ readme: text, picture }))(readme(join('plugins', entry.id))),
}));

writeFileSync(join(OUT, 'catalog.json'), `${JSON.stringify({ plugins: [...plugins, ...installable] }, null, 2)}\n`);
console.log(`plugin catalog: ${plugins.length} built-in, ${installable.length} installable → ${OUT}/catalog.json`);
