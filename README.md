<p align="center">
  <img src="src/shell/logo.svg" alt="Ovaro logo: a round check mark in blue and violet" width="128" height="128">
</p>

<h1 align="center">Ovaro</h1>

<p align="center"><i>Work management, done better.</i></p>

<p align="center">
  <b>Plan, track and finish work – right in your browser.</b><br>
  Tasks, projects, goals and portfolios for you and your team, with a command bar, a friendly guide and an AI that
  runs on your own computer.
</p>

<p align="center">
  <a href="https://github.com/Chris2011/ovaro/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Chris2011/ovaro/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3.5-42b883">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178c6">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff">
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-4-38bdf8">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-17-4169e1">
  <img alt="Self-hosted" src="https://img.shields.io/badge/data-your%20own%20server-5b5bd6">
  <a href="https://chris2011.github.io/ovaro/demo/"><img alt="Demo" src="https://img.shields.io/badge/Demo-try_it-5b5bd6"></a>
  <a href="https://chris2011.github.io/ovaro/"><img alt="Plugin portal" src="https://img.shields.io/badge/Plugin_portal-GitHub_Pages-8957e5"></a>
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/License-Apache%202.0-blue"></a>
</p>

![Ovaro – a project in the List view](docs/screenshots/hero.png)

> **Inspired by Asana – not affiliated with it.** Ovaro is an independent project written from scratch. Its feature
> set follows Asana's, but it contains no Asana code, logos, icons, screenshots, colours or texts. See
> [Legal notice](docs/wiki/credits-and-legal.md#legal-notice).

Ovaro is a work-management app: from a personal to-do list to company goals in one fast place. It runs on your own
server, keeps your data there, explains itself and is driven from the keyboard. A **simple mode** shows what most
people need; the **pro mode** adds every field and option.

> **Status:** early development (version 0.4.0). **[Try the demo](https://chris2011.github.io/ovaro/demo/)** – a
> made-up team, right in your browser.

## Highlights

- **Projects your way** – List, Board, Calendar, Overview, Messages, Files and Note built in; Timeline, Gantt
  (dependencies, critical path, baselines), Workflow and Dashboard as plugins. [Features](docs/wiki/features.md)
- **Everything around the work** – My tasks, Inbox, rules and templates built in; portfolios, goals with a strategy
  map, reporting, workload, time tracking, forms, pages and tables as plugins. [Features](docs/wiki/features.md)
- **Driven from the keyboard** – the command bar (<kbd>Ctrl</kbd>+<kbd>K</kbd>) finds and runs everything; undo works
  for every change. [Keyboard and command bar](docs/wiki/keyboard.md)
- **AI that runs on your machine** – Ollama, LM Studio or LiteLLM; the assistant changes things only after you say
  yes. And **Ovi**, a guide who helps and never takes over. [Ovi and the AI assistant](docs/wiki/ai.md)
- **Your data on your server** – one Docker image with PostgreSQL, on your own machine or with Coolify. Sign in with
  Google or your company's sign-in and open your work on any device. [Server and accounts](docs/wiki/server.md)
- **Work together** – invite people by their e-mail address; changes show up live for everyone, with roles for
  admins, members and guests. Every task has a number (`#123`), and `#` links tasks in descriptions and comments.
  [Features](docs/wiki/features.md)
- **Connectors** – GitHub, GitLab, Bitbucket, Jira and Redmine issues and Trello cards as tasks, two-way; Asana sync; Miro boards as a project tab.
  [Connectors](docs/wiki/connectors.md)
- **Remote control and webhooks** – REST API, Swagger UI and an MCP server for programs and AI agents such as Claude
  Code; webhooks call your automation when something happens. [Remote control](docs/wiki/remote-api.md) ·
  [Webhooks](docs/wiki/connectors.md#webhooks)
- **Plugins** – a lean core, and the rest when you need it: browse the [**plugin portal**](https://chris2011.github.io/ovaro/),
  copy a plugin's address and install it in Ovaro. [Plugins](docs/wiki/plugins.md)

<p align="center">
  <img src="docs/screenshots/board.png" alt="The Board view" width="49%">
  <img src="docs/screenshots/gantt.png" alt="The Gantt view" width="49%">
  <img src="docs/screenshots/goals.png" alt="Goals as a strategy map" width="49%">
  <img src="docs/screenshots/dark.png" alt="Dark mode" width="49%">
</p>

## Quick start

Try the [demo](https://chris2011.github.io/ovaro/demo/) first – it runs in your browser, without a server. For your
own work, run Ovaro with [Docker](https://docs.docker.com/get-docker/):

```bash
git clone https://github.com/Chris2011/ovaro.git
cd ovaro
cp .env.example .env       # set OVARO_PUBLIC_URL, POSTGRES_PASSWORD, OVARO_SECRET and a sign-in
docker compose up -d --build
```

Then open <http://localhost:8787>. On a server, Coolify deploys the same `compose.yaml`; the released image is
`ghcr.io/chris2011/ovaro`. Every setting, the Google sign-in step by step, inviting people and backups:
[Server and accounts](docs/wiki/server.md). To work on Ovaro itself: [Contributing](CONTRIBUTING.md).

## Documentation

The details live in the [wiki](docs/wiki/README.md), and every plugin has its own page:

|                                                            |                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------ |
| [Getting started](docs/wiki/getting-started.md)            | try it, run it, sign in, simple and pro mode, your data            |
| [Features](docs/wiki/features.md)                          | tasks, projects and their views, workflow, strategy, knowledge     |
| [Keyboard and command bar](docs/wiki/keyboard.md)          | every shortcut and the command bar's prefixes                      |
| [Ovi and the AI assistant](docs/wiki/ai.md)                | the guide, your own AI model, AI helpers and teammates             |
| [Import and export](docs/wiki/import-export.md)            | backup, CSV, JSON, Trello, calendar, data from before 0.4.0        |
| [Server and accounts](docs/wiki/server.md)                 | Docker, Coolify, sign-in, inviting people, roles, backups          |
| [Connectors](docs/wiki/connectors.md)                      | GitHub, GitLab, Bitbucket, Jira, Redmine, Trello, Miro, Asana sync |
| [Remote control](docs/wiki/remote-api.md)                  | REST API, Swagger UI and MCP                                       |
| [Plugins](docs/wiki/plugins.md)                            | switch on and off, install more                                    |
| [Writing a plugin](plugins/README.md)                      | your own page, project tab, command or reaction – step by step     |
| [Plugin portal](https://chris2011.github.io/ovaro/)        | the plugins to install, each with a picture and its address        |
| [Demo](https://chris2011.github.io/ovaro/demo/)            | Ovaro with a made-up team, right in your browser                   |
| [Contributing](CONTRIBUTING.md)                            | setup, structure, rules, checks, releases                          |
| [Credits and legal notice](docs/wiki/credits-and-legal.md) | third-party code and assets, trademarks                            |

Changes are listed in the [CHANGELOG](CHANGELOG.md); the plan is in [MASTERPLAN.md](MASTERPLAN.md).

## Licence

Ovaro is licensed under the **Apache License 2.0** – see [LICENSE](LICENSE) and [NOTICE](NOTICE). The Fredoka font
keeps its own licence (SIL Open Font License 1.1), as listed in [NOTICE](NOTICE) and under
[Credits](docs/wiki/credits-and-legal.md#credits).
