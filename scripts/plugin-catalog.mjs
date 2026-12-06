#!/usr/bin/env node
/**
 * The plugin portal's data (`npm run portal:build` runs it first): the installable plugins of
 * `public/plugins/catalog.json` (built from the packages in `plugins/` by `scripts/build-plugins.mjs`, which runs
 * first) with their icon, group, rights, README and picture. The built-in plugins come with Ovaro and are not listed.
 * Writes `portal/public/catalog.json` and copies the pictures to `portal/public/pictures/` (both generated).
 *
 *   node scripts/plugin-catalog.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const OUT = 'portal/public';

const read = (file) => readFileSync(file, 'utf8');
const field = (source, name) => new RegExp(`\\b${name}: '([^']+)'`).exec(source)?.[1];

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

// every installable plugin: its url (a plugin folder) is relative to the catalog, which sits next to the plugin folders
// (plugins/ on GitHub Pages and in the app); its manifest.json says which rights it asks for, its source which group
// of the app's Plugins page it belongs to
const plugins = JSON.parse(read('public/plugins/catalog.json')).map((entry) => {
  const manifest = join('public/plugins', entry.url, 'manifest.json');
  const index = join('plugins', entry.id, 'src', 'index.ts');
  return {
    id: entry.id,
    name: entry.name,
    description: entry.description,
    version: entry.version,
    author: entry.author,
    icon: entry.icon,
    group: (existsSync(index) && field(read(index), 'package')) || 'more',
    permissions: existsSync(manifest) ? (JSON.parse(read(manifest)).permissions ?? []) : undefined,
    url: `plugins/${entry.url}`,
    // a package of this repository has its README (and picture) in plugins/<id>/
    ...(({ text, picture }) => ({ readme: text, picture }))(readme(join('plugins', entry.id))),
  };
});

writeFileSync(
  join(OUT, 'catalog.json'),
  `${JSON.stringify({ plugins: plugins.sort((a, b) => a.name.localeCompare(b.name)) }, null, 2)}
`,
);
console.log(`plugin catalog: ${plugins.length} plugins → ${OUT}/catalog.json`);
