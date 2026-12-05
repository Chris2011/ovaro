// Raises the versions for a change (CONTRIBUTING.md › Releases): `npm run bump -- <name>=<level> …`
//   name   `app`, or the id of a built-in plugin (src/plugins/builtin/<id>/)
//   level  major | minor | patch – new features minor, fixes and translations patch
// e.g. `npm run bump -- tab-player=minor fretboard=patch` (the app follows with the highest level given).
//
// Versions add up until they are released: the base is the newest released version (tag v<x.y.z>, fetched from
// origin), the new version the higher of the current one and base + level – so several changes before a push make
// one version. Nothing is committed: the script only edits package.json, package-lock.json, the plugin manifests and
// the changelogs. Once a version is released (its tag exists), the next run writes the release date into its
// headings – of the app and of every plugin that changed in it – and opens the next version.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const LEVELS = ['patch', 'minor', 'major'];
const PLUGINS = 'src/plugins/builtin';

const parse = (v) => v.split('.').map(Number);
const compare = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};
const max = (a, b) => (compare(a, b) >= 0 ? a : b);
function raise(version, level) {
  const [major, minor, patch] = parse(version);
  return { major: `${major + 1}.0.0`, minor: `${major}.${minor + 1}.0`, patch: `${major}.${minor}.${patch + 1}` }[level];
}

/** A git command's output; null when it fails (e.g. a file that is not in a tag). */
const git = (...args) => {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
};
// Windows checkouts may have CRLF line ends (core.autocrlf): read as LF, git writes them back as it likes.
const CRLF = String.fromCharCode(13, 10);
const LF = String.fromCharCode(10);
const read = (path) => readFileSync(path, 'utf8').replaceAll(CRLF, LF);
const write = (path, text) => writeFileSync(path, text);

/** The headings of a changelog, newest first: version, what follows the dash ("Unreleased" or a date …), the line. */
const headings = (text) => [...text.matchAll(/^## \[([^\]]+)\] – (.+)$/gm)].map((m) => ({ version: m[1], rest: m[2], line: m[0] }));
const unreleased = (heading) => /unreleased/i.test(heading.rest);
/** Inserts a section before the first version heading. */
const insertSection = (text, line) => text.replace(/^## \[/m, `${line}\n\n## [`);
/** GitHub's anchor of a heading "## [1.2.0] – <rest>". */
const anchor = (version, rest) =>
  `#${version.replaceAll('.', '')}--${rest
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replaceAll(' ', '-')}`;

const plugins = () => readdirSync(PLUGINS).filter((f) => f !== 'planned' && existsSync(`${PLUGINS}/${f}/CHANGELOG.md`));

/** Changes the rows of the plugin table ("| Plugin | …" up to the next blank line): `edit(cells, kind)` per line. */
function editPluginTable(text, edit) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith('| Plugin '));
  if (start < 0) {
    return text;
  }
  for (let i = start; i < lines.length && lines[i].startsWith('|'); i++) {
    const cells = lines[i]
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    const kind = i === start ? 'header' : i === start + 1 ? 'rule' : 'row';
    lines[i] = `| ${edit(cells, kind).join(' | ')} |`;
  }
  return lines.join('\n');
}

// --- arguments ---------------------------------------------------------------------------------------------------
const wanted = new Map();
for (const arg of process.argv.slice(2)) {
  const [name, level = 'patch'] = arg.split('=');
  if (!LEVELS.includes(level) || (name !== 'app' && !existsSync(`${PLUGINS}/${name}/CHANGELOG.md`))) {
    console.error(`Unknown "${arg}": use app=<level> or <plugin id>=<level>, level major | minor | patch.`);
    process.exit(1);
  }
  wanted.set(name, level);
}
if (!wanted.size) {
  console.error('Usage: npm run bump -- <app|plugin id>=<major|minor|patch> …');
  process.exit(1);
}
const appLevel = wanted.get('app') ?? [...wanted.values()].sort((a, b) => LEVELS.indexOf(b) - LEVELS.indexOf(a))[0];

// --- released versions -------------------------------------------------------------------------------------------
git('fetch', '--tags', '--quiet');
const released = git('tag', '--list', 'v*')
  .split('\n')
  .filter((t) => /^v\d+\.\d+\.\d+$/.test(t))
  .map((t) => t.slice(1));
const base = released.reduce((a, b) => (a ? max(a, b) : b), '');
const dateOf = (version) => git('log', '-1', '--format=%cs', `v${version}`) || new Date().toISOString().slice(0, 10);

const pkg = JSON.parse(read('package.json'));
const current = pkg.version;
let changelog = read('CHANGELOG.md');

// The current version is out: date its headings (the app's and those of the plugins that changed in it).
const top = headings(changelog)[0];
if (top && top.version === current && unreleased(top) && released.includes(current)) {
  const date = dateOf(current);
  // its row in the version table, however its columns are padded: the date goes in
  const row = new RegExp(String.raw`\[${current.replaceAll('.', String.raw`\.`)}\]\(#[^)]*\)(\s*)\|\s*–\s*\|`);
  changelog = changelog.replace(top.line, `## [${current}] – ${date}`).replace(row, `[${current}](${anchor(current, date)})$1| ${date} |`);
  // the plugins that were part of that release: their changelog was there at its tag
  for (const folder of plugins().filter((f) => git('cat-file', '-e', `v${current}:${PLUGINS}/${f}/CHANGELOG.md`) !== null)) {
    const path = `${PLUGINS}/${folder}/CHANGELOG.md`;
    const text = read(path);
    const newest = headings(text)[0];
    if (newest && unreleased(newest)) {
      write(path, text.replace(newest.line, `## [${newest.version}] – ${date} · Ovaro ${current}`));
    }
  }
}

// --- the app -----------------------------------------------------------------------------------------------------
const next = base ? max(current, raise(base, appLevel)) : current;
const opened = headings(changelog)[0];
if (opened && unreleased(opened)) {
  // still open: it becomes the new number (or stays)
  changelog = changelog
    .replace(opened.line, `## [${next}] – Unreleased`)
    .replace(`[${opened.version}](${anchor(opened.version, opened.rest)})`, `[${next}](${anchor(next, 'Unreleased')})`);
  changelog = editPluginTable(changelog, (cells, kind) => (kind === 'header' ? [...cells.slice(0, -1), next] : cells));
} else {
  // the last one is out: a new section, a row in the version table, a column in the plugin table
  changelog = insertSection(changelog, `## [${next}] – Unreleased`);
  changelog = changelog.replace(/(\| Version[^\n]*\n\|[-| ]+\|\n)/, `$1| [${next}](${anchor(next, 'Unreleased')}) | – | … |\n`);
  changelog = editPluginTable(changelog, (cells, kind) => [
    ...cells,
    { header: next, rule: '---', row: (cells.at(-1) ?? '').replaceAll('*', '') }[kind],
  ]);
}
if (next !== current) {
  pkg.version = next;
  write('package.json', `${JSON.stringify(pkg, null, 2)}\n`);
  const lock = JSON.parse(read('package-lock.json'));
  lock.version = next;
  if (lock.packages?.['']) {
    lock.packages[''].version = next;
  }
  write('package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
}

// --- the plugins -------------------------------------------------------------------------------------------------
for (const [folder, level] of wanted) {
  if (folder === 'app') {
    continue;
  }
  const index = `${PLUGINS}/${folder}/index.ts`;
  const path = `${PLUGINS}/${folder}/CHANGELOG.md`;
  const source = read(index);
  let text = read(path);
  const now = /version: '([^']+)'/.exec(source)[1];
  const [newest, previous] = headings(text);
  let version;
  if (newest && unreleased(newest)) {
    // still open: raise it from the last released version
    version = previous ? max(now, raise(previous.version, level)) : now;
    text = text.replace(newest.line, `## [${version}] – Unreleased`);
  } else {
    version = raise(now, level);
    text = insertSection(text, `## [${version}] – Unreleased`);
  }
  write(index, source.replace(`version: '${now}'`, `version: '${version}'`));
  write(path, text);
  // its cell in the newest column of the plugin table: the new version, bold
  changelog = editPluginTable(changelog, (cells, kind) =>
    kind === 'row' && cells[0].includes(`(\`${folder}\``) ? [...cells.slice(0, -1), `**${version}**`] : cells,
  );
  console.log(`${folder}: ${now} → ${version}`);
}

write('CHANGELOG.md', changelog);
console.log(`app: ${current} → ${next}${base ? ` (released: ${base})` : ' (nothing released yet)'}`);
