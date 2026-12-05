# Plugin `languages`

![The settings with the language choice](../../../../docs/screenshots/settings.png)

**For users:** Ovaro speaks English and German. Pick your language at the top right (desktop) or in the
settings; on the first start Ovaro follows your browser.

## How it works

Ovaro is **English first**: the core and every plugin ship English texts (`en.json`). Translations live
next to them – `src/shared/i18n/de.json` for the core, `src/plugins/builtin/<id>/i18n/de.json` for each plugin –
and each part registers its own (`ctx.i18n.registerMessages('de', de)` in a plugin). vue-i18n merges them
per locale; nobody keeps a list of plugins.

This core plugin only chooses the language:

- offers the languages in `LANGUAGES` (English, German),
- adds a language dropdown to the header from desktop width (`ctx.ui.registerHeaderItem`) and to the
  settings for every width (`ctx.ui.registerSettingsSection`), both using the command `languages.set`,
- remembers the choice in plugin storage and follows the browser language on first start,
- switched off, Ovaro is English again (the stored choice stays).

Texts without a translation fall back to English. When English texts change, update the `de.json` next
to them: `test/unit/translations.test.ts` finds every `i18n/en.json` and reports missing and extra keys.
A new language: add it to `LANGUAGES`, add `<locale>.json` next to each `en.json` and register it.
