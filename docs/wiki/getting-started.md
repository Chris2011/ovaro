# Getting started

## Try it

The **[demo](https://chris2011.github.io/ovaro/demo/)** shows Ovaro with a made-up team, right in your browser – no
install. Changes stay in that browser. It leaves out what needs a server, a model or a key (the AI, team sync, the
connectors) and installing plugins.

## Install it

The [latest release](https://github.com/Chris2011/ovaro/releases/latest) has the desktop app for Windows, macOS and
Linux, the web build (`ovaro_<version>_web.zip`, for any web server) and the Docker images. Ovaro starts with an empty
workspace; **Create** (top left) makes your first project.

## Run it on your computer

You need [Node.js](https://nodejs.org/) (version 20.19 or newer):

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>. `npm run build` makes the production build in `dist/`, `npm run preview` serves it.

## With Docker

No Node.js needed – Docker (or Rancher/Podman Desktop) is enough:

```bash
docker compose up --build
```

Then open <http://localhost:5173> – with the remote control for AI agents
([Remote control](remote-api.md)). Or take a released image:

| Command                                                               | What you get                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------ |
| `docker run --rm -p 127.0.0.1:5173:5173 ghcr.io/chris2011/ovaro`      | the app with the remote control on <http://localhost:5173>   |
| `docker run --rm -p 127.0.0.1:8080:80 ghcr.io/chris2011/ovaro:static` | the production build behind nginx on <http://localhost:8080> |
| `OVARO_PORT=5174 docker compose up`                                   | another port, e.g. while `npm run dev` already uses 5173     |

An AI model on this computer is reached from the container as `http://host.docker.internal:11434` (Ollama).

## As an app

In Chrome or Edge choose **Install Ovaro** (in the address bar), on an iPad or iPhone **Add to Home Screen**: Ovaro gets
its own icon and window and keeps working without a network. A new version asks before it loads.

## Desktop app

Installers for Windows (MSI, NSIS), macOS (universal .dmg) and Linux (.deb, .rpm, AppImage) come with every
[release](https://github.com/Chris2011/ovaro/releases). To build one yourself (needs [Rust](https://rustup.rs/) and
the [Tauri prerequisites](https://tauri.app/start/prerequisites/)):

```bash
npm run desktop          # a window with the dev server
npm run desktop:build    # the installers of your system in src-tauri/target/release/bundle/
```

## Simple and pro mode

**Simple mode** (the default) shows what most people need and explains every word that is not plain. **Pro mode**
(Settings) adds every field and option. Light or dark, and English or German, are in the settings too.

![Settings](../screenshots/settings.png)

## Your data

Everything stays in this browser on your device: workspaces, settings and plugin data (IndexedDB). Ovaro needs no
account and sends nothing to a server. Several workspaces live side by side; the people of a workspace are local
profiles until you turn on [team sync](team-sync.md).

Only what you turn on goes online:

- the [AI assistant](ai.md) talks to the model server you choose, and its model search asks a public model list,
- [team sync](team-sync.md) talks to your own sync server,
- [connectors](connectors.md) talk to the services you connect (tokens stay in this browser),
- [installed plugins](plugins.md) load from the address you give.

Make a backup now and then: **More › Import & export › Export everything** ([Import and export](import-export.md)).
