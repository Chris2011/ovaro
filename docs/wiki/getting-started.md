# Getting started

## Try it

The **[demo](https://chris2011.github.io/ovaro/demo/)** shows Ovaro with a made-up team, right in your browser – no
install, no account. It runs without a server: changes are gone after a reload. It leaves out what needs a server, a
model or a key (sign-in, the AI, the connectors) and installing plugins.

## Run it

Ovaro runs on a server you run yourself, with a PostgreSQL database. Docker is enough:

```bash
git clone https://github.com/Chris2011/ovaro.git
cd ovaro
cp .env.example .env       # set OVARO_PUBLIC_URL, POSTGRES_PASSWORD, OVARO_SECRET and a sign-in
docker compose up -d --build
```

Then open <http://localhost:8787>. On a server, Coolify deploys the same `compose.yaml`; the released image is
`ghcr.io/chris2011/ovaro`. Every setting, the Google sign-in step by step and backups:
[Server and accounts](server.md). To work on Ovaro itself: [CONTRIBUTING](../../CONTRIBUTING.md#setup).

## Sign in

Ovaro opens with its sign-in page: **Sign in with Google**, or the sign-in of your company when the server has one.
Ovaro keeps no passwords. Who may sign in is up to whoever runs the server: the addresses it allows, and everyone
invited to a workspace. Your first workspace is empty; **Create** (top left) makes your first project.

**Sign out** is in the profile menu (top right).

## As an app

In Chrome or Edge choose **Install Ovaro** (in the address bar), on an iPad or iPhone **Add to Home Screen**: Ovaro gets
its own icon and window. A new version asks before it loads. 

### The desktop app

An app for Windows, macOS and Linux is at every [release](https://github.com/Chris2011/ovaro/releases). On its first
start it asks for the address of your Ovaro server; after that it opens Ovaro right away, always in the version of the
server. Signing in goes through your browser. **Server › Change server …** in its menu opens another one. The installers
are not signed: Windows shows a warning first (**More info › Run anyway**), macOS asks in **System Settings › Privacy &
Security**.

## Simple and pro mode

**Simple mode** (the default) shows what most people need and explains every word that is not plain. **Pro mode**
(Settings) adds every field and option. Light or dark, and English or German, are in the settings too.

![Settings](../screenshots/settings.png)

## Your data

Your workspaces, settings and plugin data live on your Ovaro server, in its database – nothing stays in the browser.
So you see the same work on every device, and so does everyone you invite
([Server and accounts](server.md#inviting-people)). Changes go to the server at once; the top bar shows
**Saving …**, or **Offline** while the server cannot be reached. Changes made then wait in the open window and go out
when it is back.

Besides your server, only what you turn on goes online:

- the [AI assistant](ai.md) talks to the model server you choose, and its model search asks a public model list,
- [connectors](connectors.md) talk to the services you connect,
- [installed plugins](plugins.md) load from the address you give.

Backups are database backups ([Server and accounts](server.md#backups)). A single workspace can also be saved as a
file: **More › Import & export › Export everything** ([Import and export](import-export.md)). Workspaces an older
Ovaro kept in this browser can be uploaded to the server once
([Import and export](import-export.md#data-from-before-040)).
