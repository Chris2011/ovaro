# Credits and legal notice

## Credits

- [Vue](https://vuejs.org) (MIT), [Vue Router](https://router.vuejs.org) (MIT), [Pinia](https://pinia.vuejs.org) (MIT), [vue-i18n](https://vue-i18n.intlify.dev) (MIT), [VueUse](https://vueuse.org) (MIT), [Vite](https://vitejs.dev) (MIT)
- [Tailwind CSS](https://tailwindcss.com) (MIT) and [daisyUI](https://daisyui.com) (MIT) – styling and UI building blocks
- [node-postgres](https://node-postgres.com) (MIT) – the Ovaro server's PostgreSQL client; [PostgreSQL](https://www.postgresql.org) (PostgreSQL License) – the database
- [jose](https://github.com/panva/jose) (MIT) – checks the sign-in tokens of Google and other OpenID Connect providers
- [Dexie](https://dexie.org) (Apache-2.0) – reads the browser database of Ovaro before 0.4.0, for the upload to the server
- [Lucide](https://lucide.dev) icons via lucide-vue-next (ISC; partly from Feather, MIT) – every icon in Ovaro
- [Fredoka](https://fonts.google.com/specimen/Fredoka) from [Fontsource](https://fontsource.org) (SIL Open Font License 1.1) – headings and the wordmark
- [Tauri](https://tauri.app) (MIT OR Apache-2.0) – the desktop app, with the Rust crates base64, getrandom and sha2
- [Swagger UI](https://swagger.io/tools/swagger-ui/) (Apache-2.0) – the remote API's documentation at `/api/docs`, dev server only
- Architecture from Tonwerk (same author, Apache-2.0): plugin host, command registry with undo, command bar, help, tours, AI assistant and remote API
- Architecture ideas from [SoundCraft](https://github.com/storytold/soundcraft) (MIT OR Apache-2.0): everything is a command with an id and JSON parameters, undo for everything, errors are values
- The Ovaro logo and Ovi, the guide, are original designs made for Ovaro.

## Online services

Ovaro keeps your work on the Ovaro server you or your team run (ADR-010) – the browser talks only to it. Beyond that,
these go to the network, and only when you use them:

- **Sign-in** goes to the provider the server sets up (Google, or another OpenID Connect provider): it tells Ovaro
  your name and verified e-mail address, nothing else.

- **AI assistant** talks to the model server you set up – usually on your own computer (Ollama, LM Studio, LiteLLM),
  or any OpenAI-compatible address you enter.
- **AI assistant › Find models** searches [Hugging Face](https://huggingface.co) (public model list, no login) and
  sends the search words there; downloads go from Hugging Face to your own model server.
- **[Connectors](connectors.md)** talk to the services you connect, with the token you enter.
- **Miro boards** loads the board you linked from miro.com when you open its tab.

## Legal notice

Ovaro is an independent project, built from scratch. It offers the features people expect from a modern
work-management tool – tasks, projects, lists, boards, timelines, goals, portfolios, rules, forms and reports.

- Ovaro is **not affiliated with, endorsed by, sponsored by or otherwise connected to** the makers of any other
  work-management, project-management or note-taking product.
- **Feature names are generic.** Words such as task, project, section, board, timeline, Gantt chart, inbox, goal,
  portfolio, workload, rule, form and template describe common ideas of the field; Ovaro uses them in their ordinary
  meaning, not as anyone's brand.
- The project contains **no source code, binaries, logos, icons, screenshots, illustrations, colours or texts** of
  other products. Ovaro's name, logo, colours, icons, wording and its guide Ovi are its own.
- Ovaro's feature set is **inspired by Asana**. Asana is a trademark of Asana, Inc.; Ovaro is not affiliated with,
  endorsed by or sponsored by Asana, Inc. The name appears only in the README's notice, in this legal notice, in the
  feature research (`docs/research/`) and in the name of the importer that reads Asana's data.
- Importers name the product whose export file they read (for example "Trello import") only to say which file they
  understand, and connectors the service they talk to (for example "Trello", "Redmine" or "Miro boards"). Those names
  are trademarks of their respective owners.
- File formats are read with Ovaro's own code. Users import only data they are allowed to use.
- Similarities in the general user interface (a sidebar, a task list, columns of cards) follow common conventions of
  the field, not copied material.

If you are a rights holder and see a problem, please open an issue and it will be addressed promptly.
