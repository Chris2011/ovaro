# Writing a plugin for Ovaro

Almost everything in Ovaro is a plugin: the views, Home, the AI assistant, Ovi. You can write your own – a
page, a project tab, a block in the task pane, a command for the command bar and the AI, a reaction to what happens
in the workspace. This guide shows how.

There are two kinds of plugins:

|            | Built-in plugin                                          | Installable plugin (this folder)                            |
| ---------- | -------------------------------------------------------- | ----------------------------------------------------------- |
| Where      | `src/plugins/builtin/<id>/`                              | `plugins/<id>/` here – or any folder on the web             |
| What       | what every team needs from the first day (ADR-009)       | everything else: more views, goals, connectors …            |
| Ships      | with Ovaro, switched on and off under **More › Plugins** | installed by each user from **More › Plugins › Available**  |
| Built      | with the app                                             | on its own (`npm run plugins:build`), released on its own   |
| Start from | `src/plugins/builtin/example/` and CONTRIBUTING.md       | `plugins/confetti/` (small) or `plugins/goals/` (a big one) |

Both use the same API. The rest of this guide is about installable plugins; for a built-in one see
[CONTRIBUTING.md › Writing a plugin](../CONTRIBUTING.md#writing-a-plugin).

## Quick start

```bash
cp -r plugins/confetti plugins/my-plugin      # then rename it in package.json (below)
npm run plugins:build                         # builds every package into public/plugins/<id>/
npm run dev                                   # builds them too, then starts Ovaro
```

Open Ovaro, **More › Plugins › Available**: your plugin is in the list. Click **Install**, look at what Ovaro shows
about it, and install it. After a change, run `npm run plugins:build` again, uninstall it and install it again.

## The package

```
plugins/my-plugin/
├─ package.json       name, version and the `ovaro` field – the one place for id, name and rights
├─ README.md          what it does, for users (the plugin portal shows it; a first picture becomes its picture)
├─ CHANGELOG.md       its versions (see Releasing)
└─ src/
   ├─ index.ts        the plugin: manifest and activate(ctx)
   ├─ i18n/en.json    its texts (English first) – and de.json next to it
   └─ *.vue, *.ts     its components and code
```

`package.json`:

```json
{
  "name": "@ovaro-plugins/my-plugin",
  "version": "1.0.0",
  "private": true,
  "description": "What it does, in one sentence.",
  "license": "Apache-2.0",
  "type": "module",
  "ovaro": {
    "id": "my-plugin",
    "name": "My plugin",
    "author": "You",
    "apiVersion": 1,
    "permissions": [],
    "icon": "plugin"
  }
}
```

| Field                       | Meaning                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| `ovaro.id`                  | lowercase, unique: `my-plugin` or `acme.my-plugin`; also the prefix of its i18n keys and commands |
| `ovaro.name`, `description` | shown before installing and in the catalog (English)                                              |
| `ovaro.apiVersion`          | the plugin API it was written for (`API_VERSION`, now 1)                                          |
| `ovaro.permissions`         | what it needs: `network`, `storage`, `clipboard`, `audio-input`, `midi` – shown to the user       |
| `ovaro.icon`                | its icon: a name of the app's icons (`src/shared/ui/icons.ts`, e.g. `target`); else a plugin icon |
| `version`                   | its version; a release tag is `<id>-v<version>`                                                   |

`npm run plugins:build` writes `public/plugins/<id>/manifest.json` (from these fields) and `plugin.js` (your code as one
ES module), and lists every package in `public/plugins/catalog.json`.

## The plugin

```ts
import type { Plugin } from '@/plugin-api';
import pkg from '../package.json';
import de from './i18n/de.json';
import en from './i18n/en.json';
import MyPage from './MyPage.vue';

const plugin: Plugin = {
  // id, version and apiVersion come from package.json, so they always match its manifest.json
  manifest: {
    id: pkg.ovaro.id,
    name: 'my-plugin.name',
    description: 'my-plugin.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.ui.registerRoute({ path: '/my-plugin', component: MyPage, props: { ctx } });
    ctx.ui.registerNavItem({ id: 'page', hub: 'more', label: 'my-plugin.name', icon: 'plugin', to: '/my-plugin' });
  },
};

export default plugin;
```

`activate(ctx)` runs when the plugin is switched on. Everything it registers through `ctx` goes away by itself when it
is switched off; an optional `deactivate()` cleans up anything else (timers, listeners of your own).

### What `ctx` offers

| Part                       | What for                                                                                                                                                                                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ctx.ui`                   | `registerRoute` (a page under `/<id>`), `registerNavItem` (sidebar of a hub), `registerProjectView` (a project tab), `registerTaskSection` (task pane), `registerCreateItem` (Create menu), `registerProjectMenuItem`, `registerSettingsSection`, `registerCornerItem`, `toast`, `navigate`, `openTask` |
| `ctx.commands`             | `register` your commands, `execute` any command (`task.create`, `task.update` …), `list` them                                                                                                                                                                                                           |
| `ctx.workspace`            | `get()` the open workspace (read-only, reactive), `on(event => …)` for what happens (task created, completed, moved …)                                                                                                                                                                                  |
| `ctx.services`             | services of the app and other plugins: `workspace` (change data inside your command), `home` (Home widgets), `formats` (import and export), `ai` (the user's model)                                                                                                                                     |
| `ctx.i18n`                 | `registerMessages`, `t`, `locale`                                                                                                                                                                                                                                                                       |
| `ctx.storage`              | `get`, `set`, `delete`, `keys` – the plugin's own data, per account on the Ovaro server                                                                                                                                                                                                                 |
| `ctx.help`, `ctx.glossary` | FAQ entries, how-to guides, glossary terms                                                                                                                                                                                                                                                              |

The full types are in [`src/plugin-api.ts`](../src/plugin-api.ts) and
[`src/plugin-host/context.ts`](../src/plugin-host/context.ts).

### Change data only through commands

Every change to the workspace is an undoable command with a JSON-schema `params` and an English `description` – the
command bar, the AI assistant and the remote API use them:

```ts
ctx.commands.register({
  id: 'my-plugin.addToday',
  title: 'my-plugin.addToday',
  description: 'Creates a task due today in My tasks and returns its id.',
  params: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  run: async (p: { name: string }) => {
    const r = await ctx.commands.execute<string>('task.create', {
      name: p.name,
      assigneeId: ctx.workspace.get().meId,
      dueOn: new Date().toISOString().slice(0, 10),
    });
    return r.ok ? r.value : undefined;
  },
});
```

Data of your own in the workspace document: an `undoable: true` command whose `run` calls
`ctx.services.get('workspace').mutate((ws) => …)`. Data only for the signed-in account, not in the workspace: `ctx.storage`.

## What a plugin may import

- `vue` – the app's own Vue, so your components and the app share reactivity,
- `vue-i18n` and `vue-router` – the app's own, so `useI18n()` and `useRoute()` work in your components,
- `@/plugin-api` – types and helpers (`AppError`, `newId`, `dates`, `queries`, the task widgets …),
- `@/shared/ui` – the `Ov*` components (`OvButton`, `OvIcon`, `OvInput`, `OvDialog` …): use them, so your plugin looks
  and behaves like Ovaro (light and dark, keyboard, screen readers),
- npm packages – they are bundled into `plugin.js` (name their licence in a `THIRD-PARTY-NOTICES.md`).

The build turns the first five into what the app hands installed plugins (`globalThis.Ovaro`); any other `@/…` import
fails the build. Use Tailwind classes and `Ov*` components instead of `<style>` blocks.

## Rights and what the user sees

Before installing, Ovaro reads `manifest.json` – none of your code runs yet – and shows its name, version, author,
where it comes from and the rights in `permissions`. Only after the user clicks **Install** it loads `plugin.js` and
checks that your plugin's own `manifest` has the same id and version and asks for no right beyond `permissions`;
otherwise nothing is installed. Declare honestly what you need: the rights are shown, not enforced – a plugin runs with
the app's rights, and the dialog says so.

## Rules

- Texts through i18n, English first, German next to it; keys below your id (`my-plugin.…`).
- No network beyond the Ovaro server unless the user turned on what needs it – and then declare `network`.
- Your own brand: no names, logos or texts of other products.
- Accessible: real buttons and inputs (the `Ov*` ones), labels, everything by keyboard.

## Releasing

In this repository: raise `version` in `package.json`, add its section to `CHANGELOG.md` with a date
(`## [1.1.0] – 2027-01-15`), push to `main`. After the checks the workflow **Plugin release** makes the release
`<id>-v<version>` with `<id>-<version>.zip` (`manifest.json` and `plugin.js`). The workflow **Pages** puts every
package, built from `main`, on GitHub Pages under `plugins/<id>/`, and the [plugin portal](https://chris2011.github.io/ovaro/)
shows it with that address to copy.

Elsewhere: put the built folder (`manifest.json`, `plugin.js`) on any https address that allows other sites to read
it (CORS: `Access-Control-Allow-Origin`). Users install it from that address – or from a link to their Ovaro,
`<their Ovaro>/plugins?install=<address>`, which fills it in for them.

## Without a build step

A single ES module works too – it reads the app's Vue and UI library from `globalThis.Ovaro` (`{ vue, i18n, router,
ui, api, apiVersion }`) and exports the plugin as default. Ovaro installs it from its address or as a `.js` file, but it cannot
say anything about itself before it runs, so the user gets a warning instead of its name and rights. Prefer a package.
